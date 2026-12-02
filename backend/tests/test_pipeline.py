import hashlib
import io
import re
import sqlite3
from pathlib import Path
from typing import Any

import numpy as np
from pptx import Presentation
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from backend.config import settings
from backend.database import init_db
from backend.main import app
from backend.services.evaluator_service import (
    EvaluatorService,
    HREvaluationLLM,
    Stage1Similarity,
    Stage2Classification,
    Stage3RubricOutput,
    evaluator_service,
)
from backend.services.llm_client import LLMClient, llm_client
from backend.services.question_service import (
    BatchHRQuestionsLLM,
    BatchInterviewMCQItem,
    BatchInterviewMCQResponse,
    DistractorDiagnosticItem,
    GeneratedMCQQuestionLLM,
    GeneratedQuestionLLM,
    HRQuestionItemLLM,
    MCQOptionItem,
    QuestionService,
    QuickstartStudyGuideLLM,
    TopicSuggestionsLLM,
    question_service,
)
from backend.services.rag_service import (
    BatchTopicResponse,
    ChunkTopicItem,
    ConceptExtractionResponse,
    ExtractedConceptItem,
    RAGService,
    rag_service,
)


SAMPLE_TEXT = """
Backpropagation computes the gradient of the loss function with respect to each weight in a neural
network by applying the multivariable chain rule backward from the output layer to earlier layers.
During the forward pass, intermediate pre-activations and activations are cached in memory so that
local partial derivatives can be multiplied efficiently during the backward pass without redundant
recomputation. Deep networks using saturating activations like sigmoid can suffer from vanishing
gradients, whereas ReLU helps preserve gradient flow across active neurons.

Gradient descent minimizes the objective function by iteratively updating parameters in the opposite
direction of the gradient, scaled by the learning rate hyperparameter eta. If the learning rate is
too small, training converges very slowly; if the learning rate is too large, updates overshoot the
valley of the loss landscape and diverge. Mini-batch stochastic gradient descent estimates gradients
from small batches of examples, balancing computational efficiency and gradient variance.
""".strip()


def _deterministic_embed(texts: list[str], task_type: str | None = None, batch_size: int = 64) -> np.ndarray:
    """Fast deterministic 384-dim bag-of-tokens embedding for offline unit/integration tests."""
    del task_type, batch_size
    if not texts:
        return np.empty((0, settings.EMBEDDING_DIM), dtype=np.float32)

    mat = np.zeros((len(texts), settings.EMBEDDING_DIM), dtype=np.float32)
    for row_idx, text in enumerate(texts):
        tokens = re.findall(r"[a-z0-9]+", text.lower())
        if not tokens:
            mat[row_idx, 0] = 1.0
            continue
        for tok in tokens:
            digest = hashlib.sha256(tok.encode("utf-8")).digest()
            bucket = int.from_bytes(digest[:2], "big") % settings.EMBEDDING_DIM
            sign = 1.0 if digest[2] % 2 == 0 else -1.0
            mat[row_idx, bucket] += sign
    return LLMClient._l2_normalize(mat)


def _fake_generate_structured(
    prompt: str,
    response_schema: type[Any],
    model: str | None = None,
    system_instruction: str | None = None,
    temperature: float = 0.2,
    max_tokens: int | None = None,
    prefer_slot: int | None = None,
) -> Any:
    """Deterministic structured LLM stub dispatching on Pydantic response_schema."""
    del model, system_instruction, temperature, max_tokens, prefer_slot

    if response_schema is BatchTopicResponse:
        indices = [int(m) for m in re.findall(r"\[chunk_index=(\d+)\]", prompt)]
        topics = ["Backpropagation", "Gradient Descent"]
        return BatchTopicResponse(
            items=[
                ChunkTopicItem(chunk_index=idx, topic=topics[idx % len(topics)])
                for idx in indices
            ]
        )

    if response_schema is Stage2Classification:
        if "Student Answer:\n" in prompt:
            student_part = prompt.split("Student Answer:\n")[-1].lower()
        elif "Student:" in prompt:
            student_part = prompt.split("Student:")[-1].splitlines()[0].lower()
        else:
            student_part = prompt.lower()
        if "overshooting never happens" in student_part or "forward from the input" in student_part:
            return Stage2Classification(
                error_category="conceptual_misconception",
                detected_bloom_level="understand",
                missing_concepts=["chain rule", "overshooting"],
                misconception_summary="Believes large learning rates never overshoot and backprop runs forward.",
                confidence=0.93,
            )
        if "not sure" in student_part or len(student_part.split()) < 10:
            return Stage2Classification(
                error_category="partial_understanding",
                detected_bloom_level="remember",
                missing_concepts=["chain rule", "cached activations"],
                misconception_summary=None,
                confidence=0.86,
            )
        return Stage2Classification(
            error_category="correct",
            detected_bloom_level="apply",
            missing_concepts=[],
            misconception_summary=None,
            confidence=0.96,
        )

    if response_schema is Stage3RubricOutput:
        if "conceptual_misconception" in prompt:
            return Stage3RubricOutput(
                conceptual_accuracy=25.0,
                completeness=35.0,
                reasoning_clarity=30.0,
                socratic_hint="What happens to parameter updates if the step size exceeds the width of the loss valley?",
                targeted_explanation="Course notes state that an overly large learning rate causes updates to overshoot and diverge [Chunk #1].",
                study_recommendation="Learning rate step-size dynamics and backward chain rule",
            )
        if "partial_understanding" in prompt:
            return Stage3RubricOutput(
                conceptual_accuracy=65.0,
                completeness=50.0,
                reasoning_clarity=65.0,
                socratic_hint="How does the network reuse intermediate values from the forward pass?",
                targeted_explanation="Backpropagation caches activations during the forward pass and applies the chain rule backward [Chunk #1].",
                study_recommendation="Multivariable chain rule in backpropagation",
            )
        return Stage3RubricOutput(
            conceptual_accuracy=94.0,
            completeness=91.0,
            reasoning_clarity=94.0,
            socratic_hint="How would momentum modify this update trajectory in narrow ravines?",
            targeted_explanation="Your explanation accurately captures chain-rule gradient propagation and step-size updates [Chunk #1].",
            study_recommendation="Mini-batch variance and momentum",
        )

    if response_schema is GeneratedQuestionLLM:
        misconception_line = ""
        for line in prompt.splitlines():
            if line.startswith("Target student misconception to address:"):
                misconception_line = line.split(":", 1)[1].strip()
                break
        why = (
            f"Targets detected misconception: {misconception_line}"
            if misconception_line
            else "Selected based on current topic mastery and diagnostic coverage."
        )
        return GeneratedQuestionLLM(
            question_text="Explain how the chain rule and learning rate govern neural network weight updates.",
            reference_answer=(
                "Backpropagation applies the multivariable chain rule backward from the loss using cached "
                "activations, while gradient descent updates weights opposite the gradient scaled by the learning rate."
            ),
            key_concepts=["chain rule", "cached activations", "learning rate"],
            why_this_question=why,
        )

    if response_schema is ConceptExtractionResponse:
        pages = [
            int(p)
            for p in re.findall(r"page_or_slide=(\d+)", prompt)
        ]
        unique_pages = sorted(set(pages))
        return ConceptExtractionResponse(
            concepts=[
                ExtractedConceptItem(
                    name="Backpropagation",
                    summary="Computes neural network weight gradients backward using the multivariable chain rule.",
                    key_terms=["chain rule", "cached activations", "backward pass"],
                    difficulty="Intermediate",
                    source_pages=unique_pages[:1],
                ),
                ExtractedConceptItem(
                    name="Gradient Descent",
                    summary="Iteratively updates parameters opposite the loss gradient scaled by learning rate eta.",
                    key_terms=["learning rate", "overshooting", "mini-batch SGD"],
                    difficulty="Foundational",
                    source_pages=unique_pages[-1:] if unique_pages else [],
                ),
            ]
        )

    if response_schema is GeneratedMCQQuestionLLM:
        misconception_line = ""
        for line in prompt.splitlines():
            if line.startswith("Target student misconception to address:"):
                misconception_line = line.split(":", 1)[1].strip()
                break
        why = (
            f"Targets detected misconception: {misconception_line}"
            if misconception_line
            else "Diagnostic MCQ calibrated to verify core conceptual boundaries."
        )
        return GeneratedMCQQuestionLLM(
            question_text="What occurs during gradient descent if the learning rate eta is set excessively high?",
            options=[
                MCQOptionItem(
                    label="A",
                    text="Parameter updates overshoot the loss valley and may oscillate or diverge.",
                ),
                MCQOptionItem(
                    label="B",
                    text="Training is guaranteed to converge monotonically to the global minimum faster.",
                ),
                MCQOptionItem(
                    label="C",
                    text="Gradients vanish identically to zero in the output layer.",
                ),
                MCQOptionItem(
                    label="D",
                    text="Backpropagation reverses direction and propagates from input to output.",
                ),
            ],
            correct_option="A",
            reference_answer=(
                "An excessively high learning rate causes steps to overshoot the narrow valley of the loss "
                "surface and diverge [Chunk #1]."
            ),
            key_concepts=["learning rate", "overshooting", "divergence"],
            why_this_question=why,
            distractors=[
                DistractorDiagnosticItem(
                    option="B",
                    misconception="Assumes larger step sizes always speed up convergence without overshooting.",
                    socratic_hint="What happens when a step jumps across a narrow valley onto a higher slope?",
                ),
                DistractorDiagnosticItem(
                    option="C",
                    misconception="Confuses step-size divergence with saturating activation vanishing gradients.",
                    socratic_hint="Does eta change the activation derivative itself or the update step length?",
                ),
                DistractorDiagnosticItem(
                    option="D",
                    misconception="Confuses forward activation pass with backward error propagation.",
                    socratic_hint="Which direction must partial derivatives flow from the scalar loss?",
                ),
            ],
        )

    if response_schema is QuickstartStudyGuideLLM:
        return QuickstartStudyGuideLLM(
            title="Binary Trees, Dijkstra's Algorithm & Asymptotic Complexity",
            detected_topics=["Binary Search Trees", "Dijkstra's Shortest Path", "Big-O Complexity"],
            study_guide_markdown=(
                "## Binary Search Trees\n"
                "A Binary Search Tree maintains the invariant that every left-subtree key is strictly smaller "
                "and every right-subtree key is strictly larger than the parent node, enabling O(log n) lookup "
                "when balanced, though skewed insertions degrade height to O(n).\n\n"
                "## Dijkstra's Shortest Path\n"
                "Dijkstra's greedy algorithm extracts the minimum-tentative-distance vertex from a min-heap "
                "and relaxes outgoing non-negative edges. A classic misconception is applying Dijkstra to graphs "
                "with negative edge weights, where greedy finality fails.\n\n"
                "## Big-O Complexity\n"
                "Big-O characterizes asymptotic upper-bound growth rates as input size n approaches infinity, "
                "abstracting away hardware constants and lower-order terms."
            ),
        )

    if response_schema is BatchInterviewMCQResponse:
        slot_matches = re.findall(
            r"slot_index=(\d+):\s*topic='([^']+)',\s*difficulty='(easy|medium|hard)'(?:,\s*style='([^']+)')?",
            prompt,
        )
        seed_match = re.search(r"VariationSeed:([^\s|]+)", prompt)
        seed_tag = seed_match.group(1) if seed_match else "seed"
        if not slot_matches:
            slot_matches = [("0", "Quantitative Aptitude", "medium", "mcq")]
        items = [
            BatchInterviewMCQItem(
                slot_index=int(s_idx),
                topic=s_topic,
                difficulty=s_diff,  # type: ignore[arg-type]
                question_style=(s_style or "mcq"),  # type: ignore[arg-type]
                question_text=(
                    f"[{seed_tag}-#{s_idx}] In {s_topic} ({s_diff}), which statement holds under standard constraints?"
                ),
                option_a=f"Accurate {s_topic} principle for slot {s_idx}",
                option_b=f"Linear-time assumption ignoring edge cases in {s_topic}",
                option_c=f"Inverted boundary condition in {s_topic}",
                option_d=f"Unbounded constant factor fallacy in {s_topic}",
                correct_option="A",
                explanation=f"The accurate {s_topic} principle satisfies the formal invariant.",
                misconception_if_wrong=f"Confuses {s_topic} boundary constraints under {s_diff} conditions.",
                socratic_hint=f"Check the base invariant of {s_topic} before simplifying.",
            )
            for s_idx, s_topic, s_diff, s_style in slot_matches
        ]
        return BatchInterviewMCQResponse(items=items)

    if response_schema is TopicSuggestionsLLM:
        subj_match = re.search(r"Subject:\s*(.+)", prompt)
        subj = subj_match.group(1).strip() if subj_match else "Cloud Computing"
        return TopicSuggestionsLLM(
            subject=subj,
            suggested_topics=[
                f"{subj} Architecture",
                "Virtualization & Containers",
                "Distributed Consensus (Raft)",
                "Auto-Scaling & Load Balancing",
                "Serverless Execution Models",
                "Object & Block Storage",
                "Zero-Trust IAM Security",
                "Multi-Region Fault Tolerance",
                "Observability & Tracing",
            ],
        )

    if response_schema is BatchHRQuestionsLLM:
        themes = [line[2:].strip() for line in prompt.splitlines() if line.startswith("- ")]
        if not themes:
            themes = ["Self Introduction (Tell Me About Yourself)"]
        return BatchHRQuestionsLLM(
            items=[
                HRQuestionItemLLM(
                    topic=th,
                    question_text=f"Could you share a specific example illustrating {th}?",
                    star_guide="Situation context, clear Task ownership, concrete Actions taken, measurable Result.",
                    coaching_tip="Maintain a steady 125-150 WPM pace and quantify your impact.",
                )
                for th in themes
            ]
        )

    if response_schema is HREvaluationLLM:
        return HREvaluationLLM(
            confidence_score=88.0,
            communication_clarity=85.0,
            star_structure_score=91.0,
            motivational_feedback=(
                "Great poise and ownership! Your narrative flowed naturally and highlighted measurable impact."
            ),
            strengths=[
                "Clear Situation-to-Action transition",
                "Quantified team outcome clearly",
            ],
            actionable_tips=[
                "Pause briefly before stating the final Result metric for emphasis",
            ],
            polished_model_answer=(
                "During our capstone sprint (Situation), latency spiked 40% before demo day (Task). "
                "I profiled the SQL queries, added a composite index, and batched writes (Action), "
                "cutting p95 latency by 62% and shipping on schedule (Result)."
            ),
        )

    raise AssertionError(f"Unhandled schema in test stub: {response_schema}")


@pytest.fixture()
def isolated_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(settings, "DATABASE_PATH", tmp_path / "test_app.db")
    monkeypatch.setattr(settings, "FAISS_INDEX_PATH", tmp_path / "test_faiss.index")
    monkeypatch.setattr(settings, "CHUNK_SIZE_WORDS", 65)
    monkeypatch.setattr(settings, "CHUNK_OVERLAP_WORDS", 15)
    monkeypatch.setattr(settings, "SMTP_EMAIL", "")
    monkeypatch.setattr(settings, "SMTP_APP_PASSWORD", "")

    monkeypatch.setattr(llm_client, "embed_texts", _deterministic_embed)
    monkeypatch.setattr(llm_client, "generate_structured", _fake_generate_structured)

    rag_service._index = None
    init_db()
    rag_service.init_index()
    yield
    rag_service._index = None


# ---------------------------------------------------------------------------
# Unit Tests
# ---------------------------------------------------------------------------


def test_word_chunking_with_overlap():
    assert RAGService._split_words("   ", chunk_size=10, overlap=2) == []
    assert RAGService._split_words("one two three", chunk_size=10, overlap=2) == ["one two three"]

    words = " ".join(f"w{i}" for i in range(25))
    chunks = RAGService._split_words(words, chunk_size=10, overlap=3)
    assert len(chunks) == 4
    assert chunks[0].split()[0] == "w0"
    assert chunks[0].split()[-1] == "w9"
    # Step size is 10 - 3 = 7, so second chunk starts at w7
    assert chunks[1].split()[0] == "w7"
    assert chunks[-1].split()[-1] == "w24"


def test_l2_normalize_and_cosine_similarity_math():
    raw = np.array([[3.0, 4.0, 0.0], [0.0, 0.0, 0.0], [0.0, 5.0, 0.0]], dtype=np.float32)
    normed = LLMClient._l2_normalize(raw)

    assert np.isclose(np.linalg.norm(normed[0]), 1.0)
    assert np.allclose(normed[1], np.zeros(3, dtype=np.float32))
    assert EvaluatorService._cosine_sim(normed[0], normed[0]) == pytest.approx(1.0)
    assert EvaluatorService._cosine_sim(normed[0], normed[2]) == pytest.approx(0.8)

    opposite = np.array([-0.6, -0.8, 0.0], dtype=np.float32)
    # Clamped to [0.0, 1.0]
    assert EvaluatorService._cosine_sim(normed[0], opposite) == 0.0


def test_pydantic_schemas_validation():
    s1 = Stage1Similarity(answer_to_reference_sim=0.75, answer_to_source_sim=0.62)
    assert s1.answer_to_reference_sim == 0.75

    with pytest.raises(ValidationError):
        Stage1Similarity(answer_to_reference_sim=1.5, answer_to_source_sim=0.2)

    with pytest.raises(ValidationError):
        Stage2Classification(
            error_category="not_a_valid_category",  # type: ignore[arg-type]
            detected_bloom_level="understand",
            missing_concepts=[],
            confidence=0.8,
        )

    with pytest.raises(ValidationError):
        Stage3RubricOutput(
            conceptual_accuracy=120.0,
            completeness=80.0,
            reasoning_clarity=80.0,
            socratic_hint="Hint?",
            targeted_explanation="Explanation",
            study_recommendation="Topic",
        )


def test_adaptive_tier_selection():
    bloom, diff, note = QuestionService._determine_adaptive_tier(None, [])
    assert (bloom, diff) == ("understand", "easy")
    assert "No prior attempts" in note

    bloom, diff, note = QuestionService._determine_adaptive_tier(38.0, ["Confuses learning rate with momentum"])
    assert (bloom, diff) == ("understand", "easy")
    assert "Confuses learning rate with momentum" in note

    bloom, diff, _ = QuestionService._determine_adaptive_tier(64.0, [])
    assert (bloom, diff) == ("apply", "medium")

    bloom, diff, _ = QuestionService._determine_adaptive_tier(88.0, [])
    assert (bloom, diff) == ("analyze", "hard")


def test_mastery_ema_updates_and_misconception_dedup(isolated_env):
    student = question_service.create_student("Meera")
    sid = student["id"]

    # First attempt: misconception -> mastery_after equals final_score
    res1 = evaluator_service.evaluate(
        student_id=sid,
        topic="Gradient Descent",
        question_text="How does learning rate affect gradient descent?",
        reference_answer="Learning rate scales the negative gradient step; too high causes overshooting.",
        student_answer="Overshooting never happens and backprop runs forward from the input layer.",
    )
    assert res1["mastery_before"] == 0.0
    assert res1["mastery_after"] == res1["final_score"]
    assert res1["stage2_classification"]["error_category"] == "conceptual_misconception"

    # Second attempt with the exact same misconception -> EMA update + no duplicate misconception
    res2 = evaluator_service.evaluate(
        student_id=sid,
        topic="Gradient Descent",
        question_text="How does learning rate affect gradient descent?",
        reference_answer="Learning rate scales the negative gradient step; too high causes overshooting.",
        student_answer="Overshooting never happens and backprop runs forward from the input layer.",
    )
    expected_ema_2 = round(0.6 * res1["mastery_after"] + 0.4 * res2["final_score"], 2)
    assert res2["mastery_before"] == res1["mastery_after"]
    assert res2["mastery_after"] == expected_ema_2

    # Third attempt: strong accurate answer -> mastery rises via EMA
    res3 = evaluator_service.evaluate(
        student_id=sid,
        topic="Gradient Descent",
        question_text="How does learning rate affect gradient descent?",
        reference_answer="Learning rate scales the negative gradient step; too high causes overshooting.",
        student_answer=(
            "Gradient descent updates parameters opposite the gradient scaled by the learning rate; "
            "an overly high learning rate overshoots the minimum while a tiny one converges slowly."
        ),
    )
    expected_ema_3 = round(0.6 * res2["mastery_after"] + 0.4 * res3["final_score"], 2)
    assert res3["mastery_after"] == expected_ema_3
    assert res3["mastery_after"] > res2["mastery_after"]

    profile = question_service.get_student_profile(sid)
    gd_entry = next(t for t in profile["topic_mastery"] if t["topic"] == "Gradient Descent")
    assert gd_entry["attempts_count"] == 3
    assert len(gd_entry["common_misconceptions"]) == 1


# ---------------------------------------------------------------------------
# FastAPI Integration Tests
# ---------------------------------------------------------------------------


def test_full_api_pipeline_endpoints(isolated_env):
    with TestClient(app) as client:
        # 1. /health
        r_health = client.get("/health")
        assert r_health.status_code == 200
        assert r_health.json() == {"status": "ok"}

        # 2. /api/ingest
        r_ingest = client.post(
            "/api/ingest",
            data={"title": "neural_nets_notes.md", "raw_text": SAMPLE_TEXT},
        )
        assert r_ingest.status_code == 200, r_ingest.text
        ingest_data = r_ingest.json()
        doc_id = ingest_data["document_id"]
        assert ingest_data["chunk_count"] >= 2
        assert set(ingest_data["topics"]).issubset({"Backpropagation", "Gradient Descent"})

        # 3. /api/documents
        r_docs = client.get("/api/documents")
        assert r_docs.status_code == 200
        docs = r_docs.json()
        assert len(docs) == 1
        assert docs[0]["id"] == doc_id

        # 4. /api/retrieve
        r_ret = client.post(
            "/api/retrieve",
            json={"query": "multivariable chain rule cached activations", "top_k": 2},
        )
        assert r_ret.status_code == 200
        ret_results = r_ret.json()["results"]
        assert len(ret_results) == 2
        assert 0.0 <= ret_results[0]["score"] <= 1.0

        # 5. /api/students
        r_student = client.post("/api/students", json={"name": "Aarav"})
        assert r_student.status_code == 200
        student_id = r_student.json()["id"]

        # 6. /api/questions/generate (diagnostic, descriptive)
        r_q_diag = client.post(
            "/api/questions/generate",
            json={
                "student_id": student_id,
                "doc_id": doc_id,
                "num_questions": 2,
                "mode": "diagnostic",
                "question_format": "descriptive",
            },
        )
        assert r_q_diag.status_code == 200, r_q_diag.text
        diag_questions = r_q_diag.json()["questions"]
        assert len(diag_questions) == 2
        q1_id = diag_questions[0]["question_id"]
        assert diag_questions[0]["bloom_level"] in {"remember", "understand"}

        # 7. /api/evaluate (auto-loading question fields from question_id alone!)
        r_eval = client.post(
            "/api/evaluate",
            json={
                "student_id": student_id,
                "question_id": q1_id,
                "student_answer": "Overshooting never happens and backprop runs forward from the input.",
            },
        )
        assert r_eval.status_code == 200, r_eval.text
        eval_data = r_eval.json()
        sim_score = eval_data["stage1_similarity"]["answer_to_reference_sim"]
        rubric_avg = eval_data["rubric_avg"]
        assert eval_data["final_score"] == pytest.approx(
            round(0.25 * (sim_score * 100.0) + 0.75 * rubric_avg, 2)
        )
        assert len(eval_data["rag_citations"]) >= 1

        # 8. /api/questions/generate (adaptive -> targets weak topic & misconception)
        r_q_adapt = client.post(
            "/api/questions/generate",
            json={
                "student_id": student_id,
                "doc_id": doc_id,
                "topic": diag_questions[0]["topic"],
                "num_questions": 1,
                "mode": "adaptive",
            },
        )
        assert r_q_adapt.status_code == 200, r_q_adapt.text
        adapt_q = r_q_adapt.json()["questions"][0]
        assert adapt_q["bloom_level"] == "understand"
        assert "Targets detected misconception" in adapt_q["why_this_question"]

        # 9. /api/students/{id}/profile
        r_prof = client.get(f"/api/students/{student_id}/profile")
        assert r_prof.status_code == 200
        prof = r_prof.json()
        assert prof["student_id"] == student_id
        assert len(prof["attempt_history"]) == 1
        assert len(prof["knowledge_gaps"]) == 1
        assert len(prof["recurring_misconceptions"]) == 1


def test_api_error_handling(isolated_env):
    with TestClient(app) as client:
        assert client.post("/api/ingest", data={}).status_code == 400
        assert client.post("/api/ingest", json={"title": "Empty", "text": "   "}).status_code == 400
        r_json = client.post(
            "/api/ingest",
            json={"title": "Starter Lesson", "text": SAMPLE_TEXT},
        )
        assert r_json.status_code == 200, r_json.text
        assert r_json.json()["filename"] == "Starter Lesson"
        assert client.get("/api/students/99999/profile").status_code == 404
        assert (
            client.post(
                "/api/evaluate",
                json={"student_id": 1, "question_id": 99999, "student_answer": "Test"},
            ).status_code
            == 404
        )


def test_auth_signup_otp_login_and_me(isolated_env):
    with TestClient(app) as client:
        # 1. Signup creates unverified user + linked student + 6-digit demo OTP
        r_signup = client.post(
            "/api/auth/signup",
            json={
                "full_name": "Priya Nair",
                "email": "Priya.Nair@Example.edu",
                "password": "securepassword123",
            },
        )
        assert r_signup.status_code == 200, r_signup.text
        signup_data = r_signup.json()
        assert signup_data["requires_otp"] is True
        assert signup_data["email"] == "priya.nair@example.edu"
        first_otp = signup_data["demo_otp"]
        assert first_otp is not None and len(first_otp) == 6

        # 2. Login before OTP verification triggers fresh OTP requirement
        r_unverified_login = client.post(
            "/api/auth/login",
            json={"email": "priya.nair@example.edu", "password": "securepassword123"},
        )
        assert r_unverified_login.status_code == 200
        assert r_unverified_login.json()["requires_otp"] is True

        # 3. Resend OTP invalidates old code and issues new 6-digit code
        r_resend = client.post(
            "/api/auth/resend-otp",
            json={"email": "priya.nair@example.edu"},
        )
        assert r_resend.status_code == 200
        fresh_otp = r_resend.json()["demo_otp"]
        assert fresh_otp is not None and len(fresh_otp) == 6

        # Wrong OTP fails with 400
        r_bad_otp = client.post(
            "/api/auth/verify-otp",
            json={"email": "priya.nair@example.edu", "code": "000000" if fresh_otp != "000000" else "999999"},
        )
        assert r_bad_otp.status_code == 400

        # 4. Verify OTP marks user verified and returns token + user
        r_verify = client.post(
            "/api/auth/verify-otp",
            json={"email": "priya.nair@example.edu", "code": fresh_otp},
        )
        assert r_verify.status_code == 200, r_verify.text
        verify_data = r_verify.json()
        token = verify_data["token"]
        user = verify_data["user"]
        assert user["is_verified"] is True
        assert user["student_id"] >= 1

        # 5. Verified login succeeds immediately without OTP
        r_login = client.post(
            "/api/auth/login",
            json={"email": "priya.nair@example.edu", "password": "securepassword123"},
        )
        assert r_login.status_code == 200
        assert r_login.json()["requires_otp"] is False
        assert r_login.json()["token"]

        # Wrong password returns 401
        assert (
            client.post(
                "/api/auth/login",
                json={"email": "priya.nair@example.edu", "password": "wrongpassword"},
            ).status_code
            == 401
        )

        # 6. /api/auth/me restores session from Bearer token
        r_me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert r_me.status_code == 200, r_me.text
        assert r_me.json()["user"]["email"] == "priya.nair@example.edu"
        assert client.get("/api/auth/me").status_code == 401


def test_topic_quickstart_end_to_end(isolated_env):
    with TestClient(app) as client:
        r_student = client.post("/api/students", json={"name": "Rohan"})
        student_id = r_student.json()["id"]

        r_qs = client.post(
            "/api/topics/quickstart",
            json={
                "student_id": student_id,
                "topic_input": "Binary Trees, Dijkstra's Algorithm, Big-O",
                "num_questions": 3,
                "difficulty_preference": "auto",
            },
        )
        assert r_qs.status_code == 200, r_qs.text
        data = r_qs.json()
        assert data["document"]["id"] >= 1
        assert data["document"]["chunk_count"] >= 1
        assert len(data["detected_topics"]) == 3
        assert len(data["questions"]) == 3

        # Verify generated quickstart questions (mixed: Q1 is MCQ, Q2 is descriptive)
        q_first = data["questions"][0]
        assert q_first["question_type"] == "mcq"
        assert data["questions"][1]["question_type"] == "descriptive"
        assert len(data["document"]["concepts"]) >= 2

        correct_label = next(
            opt["label"] for opt in q_first["options"] if "overshoot" in opt["text"].lower()
        )
        r_eval = client.post(
            "/api/evaluate",
            json={
                "student_id": student_id,
                "question_id": q_first["question_id"],
                "selected_option": correct_label,
            },
        )
        assert r_eval.status_code == 200, r_eval.text
        assert r_eval.json()["is_correct"] is True
        assert r_eval.json()["final_score"] == 100.0


def test_pptx_ingestion_and_concept_extraction(isolated_env):
    prs = Presentation()
    slide_layout = prs.slide_layouts[1]  # Title and Content layout

    s1 = prs.slides.add_slide(slide_layout)
    s1.shapes.title.text = "Forward & Backward Propagation"
    s1.placeholders[1].text = "Cached activations allow efficient multivariable chain rule updates."
    s1.notes_slide.notes_text_frame.text = "Emphasize O(1) reuse of layer pre-activations."

    s2 = prs.slides.add_slide(slide_layout)
    s2.shapes.title.text = "Learning Rate & Step Size"
    s2.placeholders[1].text = "Too large eta overshoots valleys; mini-batch SGD balances variance."
    tbl_shape = s2.shapes.add_table(2, 2, 100, 100, 300, 100)
    tbl_shape.table.cell(0, 0).text = "Regime"
    tbl_shape.table.cell(0, 1).text = "Behavior"
    tbl_shape.table.cell(1, 0).text = "High Eta"
    tbl_shape.table.cell(1, 1).text = "Oscillation & Divergence"

    buf = io.BytesIO()
    prs.save(buf)
    pptx_bytes = buf.getvalue()

    with TestClient(app) as client:
        r_ing = client.post(
            "/api/ingest",
            files={
                "file": (
                    "deep_learning_deck.pptx",
                    pptx_bytes,
                    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
                )
            },
        )
        assert r_ing.status_code == 200, r_ing.text
        ing = r_ing.json()
        assert ing["chunk_count"] >= 2
        assert len(ing["concepts"]) >= 2
        assert ing["concepts"][0]["source_pages"] == [1]

        r_docs = client.get("/api/documents")
        assert r_docs.status_code == 200
        doc = r_docs.json()[0]
        assert doc["filename"] == "deep_learning_deck.pptx"
        assert len(doc["concepts"]) >= 2

        r_ret = client.post(
            "/api/retrieve",
            json={"query": "Oscillation Divergence speaker notes", "top_k": 2},
        )
        assert r_ret.status_code == 200
        pages = {c["page_num"] for c in r_ret.json()["results"]}
        assert pages.issubset({1, 2})


def test_mixed_mcq_generation_and_evaluation(isolated_env):
    with TestClient(app) as client:
        r_ing = client.post(
            "/api/ingest",
            json={"title": "Optimization Lesson", "text": SAMPLE_TEXT},
        )
        doc_id = r_ing.json()["document_id"]
        student_id = client.post("/api/students", json={"name": "Kabir"}).json()["id"]

        r_gen = client.post(
            "/api/questions/generate",
            json={
                "student_id": student_id,
                "doc_id": doc_id,
                "num_questions": 2,
                "mode": "diagnostic",
                "question_format": "mixed",
            },
        )
        assert r_gen.status_code == 200, r_gen.text
        qs = r_gen.json()["questions"]
        assert qs[0]["question_type"] == "mcq"
        assert len(qs[0]["options"]) == 4
        assert qs[1]["question_type"] == "descriptive"

        mcq_id = qs[0]["question_id"]
        correct_lbl = next(
            o["label"] for o in qs[0]["options"] if "overshoot" in o["text"].lower()
        )
        wrong_lbl = next(
            o["label"] for o in qs[0]["options"] if "guaranteed to converge" in o["text"].lower()
        )

        # Submit shuffled distractor -> maps to exact remapped distractor misconception
        r_wrong = client.post(
            "/api/evaluate",
            json={
                "student_id": student_id,
                "question_id": mcq_id,
                "selected_option": wrong_lbl,
            },
        )
        assert r_wrong.status_code == 200, r_wrong.text
        wrong_data = r_wrong.json()
        assert wrong_data["question_type"] == "mcq"
        assert wrong_data["is_correct"] is False
        assert wrong_data["marks_awarded"] == 0.0
        assert wrong_data["max_marks"] in {1, 2}
        assert wrong_data["correct_option"] == correct_lbl
        assert wrong_data["stage2_classification"]["error_category"] == "conceptual_misconception"
        assert "larger step sizes" in wrong_data["stage2_classification"]["misconception_summary"]

        # Submit shuffled correct option -> 100 score, full MCQ marks & mastery climbs
        r_right = client.post(
            "/api/evaluate",
            json={
                "student_id": student_id,
                "question_id": mcq_id,
                "selected_option": correct_lbl,
            },
        )
        assert r_right.status_code == 200, r_right.text
        right_data = r_right.json()
        assert right_data["is_correct"] is True
        assert right_data["final_score"] == 100.0
        assert right_data["marks_awarded"] == float(right_data["max_marks"])
        assert right_data["mastery_after"] > wrong_data["mastery_after"]

        # Evaluate descriptive question #2 -> half-mark precision check
        desc_q = qs[1]
        assert desc_q["max_marks"] in {3, 4}
        r_desc = client.post(
            "/api/evaluate",
            json={
                "student_id": student_id,
                "question_id": desc_q["question_id"],
                "student_answer": desc_q["reference_answer"],
            },
        )
        assert r_desc.status_code == 200, r_desc.text
        desc_eval = r_desc.json()
        expected_half_marks = (
            round(((desc_eval["final_score"] / 100.0) * desc_q["max_marks"]) * 2.0) / 2.0
        )
        assert desc_eval["marks_awarded"] == pytest.approx(expected_half_marks)

        # Verify profile aggregates marks_earned and total_possible_marks
        prof = client.get(f"/api/students/{student_id}/profile").json()
        assert prof["marks_earned"] == pytest.approx(
            round(right_data["marks_awarded"] + desc_eval["marks_awarded"], 1)
        )
        assert prof["total_possible_marks"] == (
            wrong_data["max_marks"] + right_data["max_marks"] + desc_q["max_marks"]
        )


def test_large_question_count_up_to_15(isolated_env):
    with TestClient(app) as client:
        doc_id = client.post(
            "/api/ingest",
            json={"title": "Full Syllabus", "text": SAMPLE_TEXT},
        ).json()["document_id"]
        student_id = client.post("/api/students", json={"name": "Ananya"}).json()["id"]

        r_gen = client.post(
            "/api/questions/generate",
            json={
                "student_id": student_id,
                "doc_id": doc_id,
                "num_questions": 12,
                "mode": "diagnostic",
                "question_format": "mixed",
            },
        )
        assert r_gen.status_code == 200, r_gen.text
        questions = r_gen.json()["questions"]
        assert len(questions) == 12
        for q in questions:
            assert q["marking_rationale"]
            if q["question_type"] == "mcq":
                assert q["max_marks"] in {1, 2}
            elif q["bloom_level"] in {"remember", "understand"}:
                assert 3 <= q["max_marks"] <= 4
            else:
                assert 5 <= q["max_marks"] <= 10


def test_safe_legacy_sqlite_migration(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    legacy_db = tmp_path / "legacy.db"
    conn = sqlite3.connect(str(legacy_db))
    conn.executescript(
        """
        CREATE TABLE documents (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            filename TEXT NOT NULL,
            content_type TEXT NOT NULL,
            chunk_count INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO documents (filename, content_type, chunk_count)
        VALUES ('old_notes.pdf', 'application/pdf', 3);

        CREATE TABLE questions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            topic TEXT NOT NULL,
            difficulty TEXT NOT NULL,
            bloom_level TEXT NOT NULL,
            question_text TEXT NOT NULL,
            reference_answer TEXT NOT NULL,
            rubric_json TEXT NOT NULL,
            source_chunk_ids TEXT NOT NULL DEFAULT '[]',
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO questions (topic, difficulty, bloom_level, question_text, reference_answer, rubric_json)
        VALUES ('Gradient Descent', 'easy', 'understand', 'Q?', 'Ref', '[]');

        CREATE TABLE attempts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id INTEGER NOT NULL,
            question_id INTEGER NOT NULL,
            answer_text TEXT NOT NULL,
            score REAL NOT NULL,
            semantic_similarity REAL,
            error_type TEXT,
            bloom_level TEXT,
            feedback_json TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO attempts (student_id, question_id, answer_text, score, feedback_json)
        VALUES (1, 1, 'Good answer', 72.0, '{}');
        """
    )
    conn.commit()
    conn.close()

    monkeypatch.setattr(settings, "DATABASE_PATH", legacy_db)
    init_db()

    check = sqlite3.connect(str(legacy_db))
    doc_cols = {r[1] for r in check.execute("PRAGMA table_info(documents)").fetchall()}
    q_cols = {r[1] for r in check.execute("PRAGMA table_info(questions)").fetchall()}
    att_cols = {r[1] for r in check.execute("PRAGMA table_info(attempts)").fetchall()}
    assert "concepts_json" in doc_cols
    assert {
        "question_type",
        "options_json",
        "correct_option",
        "distractor_map_json",
        "max_marks",
        "marking_rationale",
    }.issubset(q_cols)
    assert {"marks_awarded", "max_marks"}.issubset(att_cols)

    row = check.execute("SELECT filename, concepts_json FROM documents WHERE id = 1").fetchone()
    assert row == ("old_notes.pdf", "[]")

    att_row = check.execute("SELECT marks_awarded, max_marks FROM attempts WHERE id = 1").fetchone()
    # 72% of 5 marks -> 3.6 -> rounded to nearest 0.5 is 3.5
    assert att_row == (3.5, 5)
    check.close()


def test_interview_aptitude_technical_and_hr_coach_endpoints(isolated_env):
    with TestClient(app) as client:
        student_id = client.post("/api/students", json={"name": "Placement Candidate"}).json()["id"]

        # 1. Aptitude Round: minimum 15 questions, strict 30% Easy / 50% Medium / 20% Hard split
        r_apt1 = client.post(
            "/api/interview/generate",
            json={
                "student_id": student_id,
                "round_type": "aptitude",
                "num_questions": 15,
            },
        )
        assert r_apt1.status_code == 200, r_apt1.text
        apt1 = r_apt1.json()
        assert apt1["round_type"] == "aptitude"
        assert apt1["num_questions"] == 15
        assert len(apt1["questions"]) == 15
        assert apt1["difficulty_breakdown"] == {"easy": 5, "medium": 7, "hard": 3}

        counts = {"easy": 0, "medium": 0, "hard": 0}
        for q in apt1["questions"]:
            counts[q["difficulty"]] += 1
            assert q["question_type"] == "mcq"
            assert len(q["options"]) == 4
        assert counts == {"easy": 5, "medium": 7, "hard": 3}

        # Generating another Aptitude round produces fresh non-repeating stems via VariationSeed
        r_apt2 = client.post(
            "/api/interview/generate",
            json={
                "student_id": student_id,
                "round_type": "aptitude",
                "num_questions": 20,
            },
        )
        assert r_apt2.status_code == 200, r_apt2.text
        apt2 = r_apt2.json()
        assert apt2["num_questions"] == 20
        assert apt2["difficulty_breakdown"] == {"easy": 6, "medium": 10, "hard": 4}
        stems1 = {q["question_text"] for q in apt1["questions"]}
        stems2 = {q["question_text"] for q in apt2["questions"]}
        assert stems1.isdisjoint(stems2)

        # 2. Technical Round: 15 MCQs across DSA, OS, Java, ML, AI, CN, SQL, DBMS
        cs_domains = ["DSA", "OS", "Java", "ML", "AI", "CN", "SQL", "DBMS"]
        r_tech = client.post(
            "/api/interview/generate",
            json={
                "student_id": student_id,
                "round_type": "technical",
                "num_questions": 15,
                "subjects": cs_domains,
            },
        )
        assert r_tech.status_code == 200, r_tech.text
        tech = r_tech.json()
        assert tech["round_type"] == "technical"
        assert len(tech["questions"]) == 15
        returned_topics = {q["topic"] for q in tech["questions"]}
        assert returned_topics == set(cs_domains)

        # Evaluate one Technical MCQ via /api/evaluate (using its shuffled correct option)
        first_tech_q = tech["questions"][0]
        tech_correct_lbl = next(
            o["label"] for o in first_tech_q["options"] if "accurate" in o["text"].lower()
        )
        r_eval_tech = client.post(
            "/api/evaluate",
            json={
                "student_id": student_id,
                "question_id": first_tech_q["question_id"],
                "selected_option": tech_correct_lbl,
            },
        )
        assert r_eval_tech.status_code == 200, r_eval_tech.text
        assert r_eval_tech.json()["is_correct"] is True

        # 3. HR & Behavioral Round + Voice Confidence Coach Evaluation
        r_hr_gen = client.post(
            "/api/interview/generate",
            json={
                "student_id": student_id,
                "round_type": "hr",
                "num_questions": 5,
            },
        )
        assert r_hr_gen.status_code == 200, r_hr_gen.text
        hr_questions = r_hr_gen.json()["questions"]
        assert len(hr_questions) == 5
        hr_q = hr_questions[0]
        assert hr_q["question_type"] == "hr"
        assert hr_q["max_marks"] == 10

        r_hr_eval = client.post(
            "/api/interview/hr-evaluate",
            json={
                "student_id": student_id,
                "question_id": hr_q["question_id"],
                "transcript": (
                    "During our final-year backend project, API latency rose sharply under load. "
                    "I took ownership of profiling our SQL queries, added composite indexing, and "
                    "reduced response times by sixty percent ahead of release."
                ),
                "duration_seconds": 18.0,
                "filler_count": 1,
                "wpm": 122,
            },
        )
        assert r_hr_eval.status_code == 200, r_hr_eval.text
        hr_eval = r_hr_eval.json()
        assert hr_eval["question_type"] == "hr"
        assert hr_eval["confidence_score"] == 88.0
        assert hr_eval["communication_clarity"] == 85.0
        assert hr_eval["star_structure_score"] == 91.0
        assert hr_eval["max_marks"] == 10
        assert hr_eval["marks_awarded"] == 9.0
        assert "Great poise" in hr_eval["motivational_feedback"]
        assert "Situation" in hr_eval["polished_model_answer"]
        assert hr_eval["delivery_metrics"]["wpm"] == 122

        # Confirm HR & Technical marks persisted into Progress & Mastery profile
        prof = client.get(f"/api/students/{student_id}/profile").json()
        assert prof["marks_earned"] >= 10.0
        assert prof["total_possible_marks"] >= 11


def test_student_reset_progress_endpoint(isolated_env):
    with TestClient(app) as client:
        r_ing = client.post(
            "/api/ingest",
            json={"title": "Course Deck", "text": SAMPLE_TEXT},
        )
        doc_id = r_ing.json()["document_id"]
        student_id = client.post("/api/students", json={"name": "Reset Learner"}).json()["id"]

        qs = client.post(
            "/api/questions/generate",
            json={
                "student_id": student_id,
                "doc_id": doc_id,
                "num_questions": 2,
                "question_format": "mixed",
            },
        ).json()["questions"]

        correct_lbl = next(
            o["label"] for o in qs[0]["options"] if "overshoot" in o["text"].lower()
        )
        client.post(
            "/api/evaluate",
            json={
                "student_id": student_id,
                "question_id": qs[0]["question_id"],
                "selected_option": correct_lbl,
            },
        )

        before = client.get(f"/api/students/{student_id}/profile").json()
        assert before["marks_earned"] > 0
        assert len(before["topic_mastery"]) >= 1
        assert len(before["attempt_history"]) == 1

        # Reset progress -> attempts & mastery cleared to 0, student & uploaded docs stay intact
        r_reset = client.post(f"/api/students/{student_id}/reset")
        assert r_reset.status_code == 200, r_reset.text
        assert r_reset.json() == {"status": "reset", "student_id": student_id}

        after = client.get(f"/api/students/{student_id}/profile").json()
        assert after["overall_readiness_score"] == 0.0
        assert after["marks_earned"] == 0.0
        assert after["total_possible_marks"] == 0
        assert after["topic_mastery"] == []
        assert after["attempt_history"] == []

        docs = client.get("/api/documents").json()
        assert any(d["id"] == doc_id for d in docs)

        assert client.post("/api/students/999999/reset").status_code == 404


def test_mcq_option_shuffling_uniformity_and_distractor_alignment(isolated_env):
    import random as py_random

    rng = py_random.Random(42)
    base_options = [
        {"label": "A", "text": "Correct answer text"},
        {"label": "B", "text": "Wrong distractor B"},
        {"label": "C", "text": "Wrong distractor C"},
        {"label": "D", "text": "Wrong distractor D"},
    ]
    base_distractors = {
        "B": {"misconception": "Misconception B", "socratic_hint": "Hint B"},
        "C": {"misconception": "Misconception C", "socratic_hint": "Hint C"},
        "D": {"misconception": "Misconception D", "socratic_hint": "Hint D"},
    }

    seen_correct_letters: set[str] = set()
    for _ in range(40):
        shuffled_opts, new_correct, remapped_dist = QuestionService.shuffle_mcq_options(
            options=base_options,
            correct_option="A",
            distractor_map=base_distractors,
            rng=rng,
        )
        seen_correct_letters.add(new_correct)
        assert [o["label"] for o in shuffled_opts] == ["A", "B", "C", "D"]

        for opt in shuffled_opts:
            lbl = opt["label"]
            if opt["text"] == "Correct answer text":
                assert lbl == new_correct
                assert lbl not in remapped_dist
            elif opt["text"] == "Wrong distractor B":
                assert remapped_dist[lbl]["misconception"] == "Misconception B"
            elif opt["text"] == "Wrong distractor C":
                assert remapped_dist[lbl]["misconception"] == "Misconception C"
            elif opt["text"] == "Wrong distractor D":
                assert remapped_dist[lbl]["misconception"] == "Misconception D"

    # Across 40 shuffles, all 4 letters A, B, C, D must appear as correct_option
    assert seen_correct_letters == {"A", "B", "C", "D"}


def test_batch_evaluation_mixed_mcq_diverse_and_text_hr(isolated_env):
    with TestClient(app) as client:
        doc_id = client.post(
            "/api/ingest",
            json={"title": "Neural Networks & DSA", "text": SAMPLE_TEXT},
        ).json()["document_id"]
        student_id = client.post("/api/students", json={"name": "Batch Candidate"}).json()["id"]

        # Generate diverse exam questions (MCQ, scenario, fill_blank, code_output/descriptive)
        r_gen = client.post(
            "/api/questions/generate",
            json={
                "student_id": student_id,
                "doc_id": doc_id,
                "num_questions": 4,
                "mode": "diagnostic",
                "question_format": "diverse",
            },
        )
        assert r_gen.status_code == 200, r_gen.text
        exam_qs = r_gen.json()["questions"]
        q_types = [q["question_type"] for q in exam_qs]
        assert q_types[0] == "mcq"
        assert "scenario" in q_types
        assert "fill_blank" in q_types

        # Generate 1 HR prompt to include in text-mode batch evaluation
        hr_q = client.post(
            "/api/interview/generate",
            json={"student_id": student_id, "round_type": "hr", "num_questions": 3},
        ).json()["questions"][0]

        mcq_q = exam_qs[0]
        mcq_correct = next(
            o["label"] for o in mcq_q["options"] if "overshoot" in o["text"].lower()
        )
        scenario_q = exam_qs[1]

        r_batch = client.post(
            "/api/evaluate/batch",
            json={
                "student_id": student_id,
                "submissions": [
                    {
                        "question_id": mcq_q["question_id"],
                        "question_type": "mcq",
                        "selected_option": mcq_correct,
                    },
                    {
                        "question_id": scenario_q["question_id"],
                        "question_type": scenario_q["question_type"],
                        "student_answer": scenario_q["reference_answer"],
                    },
                    {
                        "question_id": hr_q["question_id"],
                        "question_type": "hr",
                        "input_mode": "text",
                        "transcript": (
                            "During our database sprint (Situation), query latency exceeded SLA (Task). "
                            "I redesigned the composite index and refactored N+1 queries (Action), "
                            "cutting p95 response time by 65% ahead of launch (Result)."
                        ),
                    },
                ],
            },
        )
        assert r_batch.status_code == 200, r_batch.text
        batch = r_batch.json()
        summary = batch["summary"]
        results = batch["results"]

        assert summary["total_count"] == 3
        assert summary["answered_count"] == 3
        assert summary["correct_count"] == 3
        assert summary["total_marks_awarded"] > 0
        assert summary["overall_percentage"] >= 80.0
        assert len(summary["mastery_shifts"]) >= 2

        assert results[0]["is_correct"] is True
        assert results[1]["question_type"] == scenario_q["question_type"]
        assert results[2]["question_type"] == "hr"
        assert results[2]["input_mode"] == "text"
        assert results[2]["delivery_metrics"]["wpm"] is None


def test_ai_topic_suggestions_endpoint(isolated_env):
    with TestClient(app) as client:
        r = client.post("/api/topics/suggest", json={"subject": "Cloud Computing"})
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["subject"] == "Cloud Computing"
        assert 6 <= len(data["topics"]) <= 10
        assert "Virtualization & Containers" in data["topics"]


