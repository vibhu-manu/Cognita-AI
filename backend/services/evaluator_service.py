from concurrent.futures import ThreadPoolExecutor
import json
import threading
from typing import Any, Literal

import numpy as np
from pydantic import BaseModel, Field

from backend.config import settings
from backend.database import db_session
from backend.services.llm_client import llm_client
from backend.services.rag_service import rag_service


ErrorCategory = Literal[
    "correct",
    "partial_understanding",
    "conceptual_misconception",
    "factual_error",
    "vague_or_off_topic",
]

BloomLevel = Literal["remember", "understand", "apply", "analyze", "evaluate"]
VALID_BLOOM_LEVELS = {"remember", "understand", "apply", "analyze", "evaluate"}


class Stage1Similarity(BaseModel):
    answer_to_reference_sim: float = Field(ge=0.0, le=1.0)
    answer_to_source_sim: float = Field(ge=0.0, le=1.0)


class Stage2Classification(BaseModel):
    error_category: ErrorCategory
    detected_bloom_level: BloomLevel
    missing_concepts: list[str] = Field(default_factory=list)
    misconception_summary: str | None = None
    confidence: float = Field(ge=0.0, le=1.0)


class Stage3RubricOutput(BaseModel):
    conceptual_accuracy: float = Field(ge=0.0, le=100.0)
    completeness: float = Field(ge=0.0, le=100.0)
    reasoning_clarity: float = Field(ge=0.0, le=100.0)
    socratic_hint: str
    targeted_explanation: str
    study_recommendation: str


class HREvaluationLLM(BaseModel):
    confidence_score: float = Field(ge=0.0, le=100.0)
    communication_clarity: float = Field(ge=0.0, le=100.0)
    star_structure_score: float = Field(ge=0.0, le=100.0)
    motivational_feedback: str
    strengths: list[str] = Field(default_factory=list)
    actionable_tips: list[str] = Field(default_factory=list)
    polished_model_answer: str


class EvaluatorService:
    """Supports MCQ, Descriptive/Scenario/Fill-Blank/Code-Output, HR (Voice or Text), and Batch Evaluation."""

    def __init__(self) -> None:
        self._db_write_lock = threading.Lock()
        self._llm_semaphore = threading.Semaphore(2)

    @staticmethod
    def _cosine_sim(vec_a: np.ndarray, vec_b: np.ndarray) -> float:
        sim = float(np.dot(vec_a, vec_b))
        return round(float(np.clip(sim, 0.0, 1.0)), 6)

    def _run_stage1_similarity(
        self,
        student_answer: str,
        reference_answer: str,
        question_text: str,
        topic: str,
    ) -> tuple[Stage1Similarity, list[dict[str, Any]]]:
        chunks = rag_service.retrieve(
            query=f"{topic}: {question_text}",
            top_k=2,
            topic=topic,
        )
        if not chunks:
            chunks = rag_service.retrieve(
                query=f"{topic}: {question_text}",
                top_k=2,
            )

        texts_to_embed = [student_answer, reference_answer] + [c["text"] for c in chunks]
        vectors = llm_client.embed_texts(texts_to_embed)
        student_vec = vectors[0]
        ref_vec = vectors[1]

        answer_to_reference_sim = self._cosine_sim(student_vec, ref_vec)

        if chunks:
            chunk_vecs = vectors[2:]
            source_sims = [self._cosine_sim(student_vec, cv) for cv in chunk_vecs]
            answer_to_source_sim = round(max(source_sims), 6)
        else:
            answer_to_source_sim = 0.0

        return (
            Stage1Similarity(
                answer_to_reference_sim=answer_to_reference_sim,
                answer_to_source_sim=answer_to_source_sim,
            ),
            chunks,
        )

    def _run_stage2_classification(
        self,
        question_text: str,
        topic: str,
        reference_answer: str,
        student_answer: str,
        bloom_level: str | None,
        question_type: str = "descriptive",
        prefer_slot: int | None = None,
    ) -> Stage2Classification:
        prompt = (
            f"Topic:{topic} | Format:{question_type} | TargetBloom:{bloom_level or 'unspecified'}\n"
            f"Q:{question_text}\nRef:{reference_answer}\nStudent:{student_answer}\n"
            "Classify error_category, detected_bloom_level, missing_concepts, misconception_summary, confidence."
        )
        return llm_client.generate_structured(
            prompt=prompt,
            response_schema=Stage2Classification,
            model=settings.FAST_MODEL,
            system_instruction="Educational error & Bloom classifier.",
            temperature=0.1,
            prefer_slot=prefer_slot,
        )

    def _run_stage3_rubric(
        self,
        question_text: str,
        topic: str,
        reference_answer: str,
        student_answer: str,
        stage1: Stage1Similarity,
        stage2: Stage2Classification,
        chunks: list[dict[str, Any]],
        question_type: str = "descriptive",
        prefer_slot: int | None = None,
    ) -> Stage3RubricOutput:
        if chunks:
            rag_context = "\n\n".join(
                f"[Chunk #{c['chunk_id']}] (p.{c['page_num']}):\n{c['text'][:500]}"
                for c in chunks
            )
        else:
            rag_context = "No retrieved source chunks."

        prompt = (
            f"Topic:{topic} | Format:{question_type}\nQ:{question_text}\nRef:{reference_answer}\nStudent:{student_answer}\n"
            f"SimRef:{stage1.answer_to_reference_sim} | Stage2:{stage2.error_category}\n"
            f"Chunks:\n{rag_context}\n\n"
            "Score 0-100 on conceptual_accuracy, completeness, reasoning_clarity; "
            "write non-spoiler socratic_hint, targeted_explanation citing [Chunk #ID], and study_recommendation."
        )
        return llm_client.generate_structured(
            prompt=prompt,
            response_schema=Stage3RubricOutput,
            model=settings.EVAL_MODEL,
            system_instruction="Socratic rubric grader citing [Chunk #ID].",
            temperature=0.2,
            prefer_slot=prefer_slot,
        )

    def _persist_attempt_and_mastery(
        self,
        student_id: int,
        resolved_question_id: int | None,
        topic: str,
        effective_bloom: str,
        question_text: str,
        reference_answer: str,
        recorded_answer_text: str,
        final_score: float,
        marks_awarded: float,
        max_marks: int,
        stage1: Stage1Similarity,
        stage2: Stage2Classification,
        feedback_payload: dict[str, Any],
        chunks: list[dict[str, Any]],
        q_type_default: str = "descriptive",
    ) -> tuple[int, int, float, float]:
        with self._db_write_lock:
            with db_session() as conn:
                conn.execute(
                    "INSERT OR IGNORE INTO students (id, name) VALUES (?, ?)",
                    (student_id, f"Student {student_id}"),
                )

                if resolved_question_id is None:
                    q_cursor = conn.execute(
                        """
                        INSERT INTO questions (
                            topic, difficulty, bloom_level, question_type, question_text,
                            max_marks, marking_rationale,
                            reference_answer, rubric_json, source_chunk_ids
                        )
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            topic,
                            "medium",
                            effective_bloom,
                            q_type_default,
                            question_text,
                            max_marks,
                            "Marks distributed across accuracy, completeness, and clarity.",
                            reference_answer,
                            json.dumps(["conceptual_accuracy", "completeness", "reasoning_clarity"]),
                            json.dumps([c["chunk_id"] for c in chunks]),
                        ),
                    )
                    resolved_question_id = int(q_cursor.lastrowid)

                a_cursor = conn.execute(
                    """
                    INSERT INTO attempts (
                        student_id, question_id, answer_text, score,
                        marks_awarded, max_marks,
                        semantic_similarity, error_type, bloom_level, feedback_json
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        student_id,
                        resolved_question_id,
                        recorded_answer_text,
                        final_score,
                        marks_awarded,
                        max_marks,
                        stage1.answer_to_reference_sim,
                        stage2.error_category,
                        stage2.detected_bloom_level,
                        json.dumps(feedback_payload),
                    ),
                )
                attempt_id = int(a_cursor.lastrowid)

                mastery_row = conn.execute(
                    """
                    SELECT mastery_score, attempts_count, common_misconceptions_json
                    FROM mastery_state
                    WHERE student_id = ? AND topic = ?
                    """,
                    (student_id, topic),
                ).fetchone()

                misconception = (stage2.misconception_summary or "").strip()

                if mastery_row is None:
                    mastery_before = 0.0
                    mastery_after = final_score
                    attempts_count = 1
                    misconceptions = [misconception] if misconception else []
                    conn.execute(
                        """
                        INSERT INTO mastery_state (
                            student_id, topic, mastery_score, attempts_count, common_misconceptions_json
                        )
                        VALUES (?, ?, ?, ?, ?)
                        """,
                        (
                            student_id,
                            topic,
                            mastery_after,
                            attempts_count,
                            json.dumps(misconceptions),
                        ),
                    )
                else:
                    mastery_before = float(mastery_row["mastery_score"])
                    mastery_after = round(0.6 * mastery_before + 0.4 * final_score, 2)
                    attempts_count = int(mastery_row["attempts_count"]) + 1
                    existing_misconceptions: list[str] = json.loads(
                        mastery_row["common_misconceptions_json"] or "[]"
                    )
                    if misconception and misconception not in existing_misconceptions:
                        existing_misconceptions.append(misconception)
                    conn.execute(
                        """
                        UPDATE mastery_state
                        SET mastery_score = ?,
                            attempts_count = ?,
                            common_misconceptions_json = ?,
                            updated_at = datetime('now')
                        WHERE student_id = ? AND topic = ?
                        """,
                        (
                            mastery_after,
                            attempts_count,
                            json.dumps(existing_misconceptions),
                            student_id,
                            topic,
                        ),
                    )

        return attempt_id, resolved_question_id, mastery_before, mastery_after

    def evaluate(
        self,
        student_id: int,
        student_answer: str | None = None,
        selected_option: str | None = None,
        question_id: int | None = None,
        question_text: str | None = None,
        topic: str | None = None,
        reference_answer: str | None = None,
        bloom_level: str | None = None,
        question_type_override: str | None = None,
        prefer_slot: int | None = None,
    ) -> dict[str, Any]:
        """Evaluate an MCQ choice or open-ended response (descriptive, scenario, fill_blank, code_output)."""
        question_type = question_type_override or "descriptive"
        options: list[dict[str, str]] = []
        correct_option: str | None = None
        distractor_map: dict[str, Any] = {}
        key_concepts: list[str] = []
        max_marks: int | None = None
        marking_rationale: str = ""

        if question_id is not None:
            with db_session() as conn:
                q_row = conn.execute(
                    """
                    SELECT question_text, topic, reference_answer, bloom_level,
                           question_type, options_json, correct_option, distractor_map_json,
                           max_marks, marking_rationale, rubric_json
                    FROM questions
                    WHERE id = ?
                    """,
                    (question_id,),
                ).fetchone()
            if q_row is None:
                raise LookupError(f"Question {question_id} not found.")
            question_text = question_text or q_row["question_text"]
            topic = topic or q_row["topic"]
            reference_answer = reference_answer or q_row["reference_answer"]
            bloom_level = bloom_level or q_row["bloom_level"]
            question_type = q_row["question_type"] or question_type
            options = json.loads(q_row["options_json"] or "[]")
            correct_option = q_row["correct_option"]
            distractor_map = json.loads(q_row["distractor_map_json"] or "{}")
            max_marks = int(q_row["max_marks"] or (2 if question_type == "mcq" else 5))
            marking_rationale = q_row["marking_rationale"] or ""
            try:
                key_concepts = json.loads(q_row["rubric_json"] or "[]")
            except Exception:
                key_concepts = []

        if not question_text or not topic or not reference_answer:
            raise ValueError(
                "Provide question_id or all of question_text, topic, and reference_answer."
            )

        if max_marks is None:
            max_marks = 2 if question_type == "mcq" else 5

        if question_type == "mcq":
            choice = (selected_option or student_answer or "").strip().upper()
            if choice not in {"A", "B", "C", "D"}:
                raise ValueError(
                    "selected_option must be one of 'A', 'B', 'C', or 'D' for MCQ questions."
                )

            chosen_text = next(
                (o["text"] for o in options if o.get("label") == choice),
                f"Option {choice}",
            )
            correct_text = next(
                (o["text"] for o in options if o.get("label") == correct_option),
                "",
            )

            stage1, chunks = self._run_stage1_similarity(
                student_answer=chosen_text,
                reference_answer=f"{correct_text}. {reference_answer}".strip(),
                question_text=question_text,
                topic=topic,
            )

            valid_bloom: BloomLevel = (
                bloom_level if bloom_level in VALID_BLOOM_LEVELS else "understand"  # type: ignore[assignment]
            )
            citation_tag = f" [Chunk #{chunks[0]['chunk_id']}]" if chunks else ""
            grounded_explanation = (
                reference_answer
                if "[Chunk #" in reference_answer
                else f"{reference_answer}{citation_tag}"
            )

            is_correct = choice == correct_option
            if is_correct:
                stage2 = Stage2Classification(
                    error_category="correct",
                    detected_bloom_level=valid_bloom,
                    missing_concepts=[],
                    misconception_summary=None,
                    confidence=0.99,
                )
                stage3 = Stage3RubricOutput(
                    conceptual_accuracy=100.0,
                    completeness=100.0,
                    reasoning_clarity=100.0,
                    socratic_hint=(
                        f"Spot on! Why would the competing options fail under edge conditions in {topic}?"
                    ),
                    targeted_explanation=grounded_explanation,
                    study_recommendation=f"Advance to deeper problems in {topic}",
                )
                rubric_avg = 100.0
                final_score = 100.0
                marks_awarded = float(max_marks)
            else:
                raw_diag = distractor_map.get(choice, {})
                if isinstance(raw_diag, dict):
                    misconception_msg = (
                        raw_diag.get("misconception")
                        or f"Chose option {choice} ({chosen_text}) instead of {correct_option} ({correct_text})."
                    )
                    hint_msg = (
                        raw_diag.get("socratic_hint")
                        or f"Re-examine {topic}: what fundamental rule makes option {correct_option} hold over {choice}?"
                    )
                else:
                    misconception_msg = str(raw_diag)
                    hint_msg = f"Consider why option {choice} conflicts with {topic}."

                stage2 = Stage2Classification(
                    error_category="conceptual_misconception",
                    detected_bloom_level=valid_bloom,
                    missing_concepts=key_concepts[:3],
                    misconception_summary=misconception_msg,
                    confidence=0.95,
                )
                stage3 = Stage3RubricOutput(
                    conceptual_accuracy=0.0,
                    completeness=20.0,
                    reasoning_clarity=25.0,
                    socratic_hint=hint_msg,
                    targeted_explanation=grounded_explanation,
                    study_recommendation=topic,
                )
                rubric_avg = 15.0
                final_score = round(
                    0.25 * (stage1.answer_to_reference_sim * 100.0) + 0.75 * rubric_avg,
                    2,
                )
                marks_awarded = 0.0

            rag_citations = [
                {
                    "chunk_id": c["chunk_id"],
                    "document_id": c["document_id"],
                    "filename": c["filename"],
                    "page_num": c["page_num"],
                    "topic": c["topic"],
                    "score": c["score"],
                    "text": c["text"],
                }
                for c in chunks
            ]

            feedback_payload = {
                "question_type": "mcq",
                "is_correct": is_correct,
                "selected_option": choice,
                "correct_option": correct_option,
                "final_score": final_score,
                "marks_awarded": marks_awarded,
                "max_marks": max_marks,
                "rubric_avg": rubric_avg,
                "stage1_similarity": stage1.model_dump(),
                "stage2_classification": stage2.model_dump(),
                "stage3_evaluation": stage3.model_dump(),
                "rag_citations": rag_citations,
            }

            attempt_id, resolved_qid, mastery_before, mastery_after = (
                self._persist_attempt_and_mastery(
                    student_id=student_id,
                    resolved_question_id=question_id,
                    topic=topic,
                    effective_bloom=valid_bloom,
                    question_text=question_text,
                    reference_answer=reference_answer,
                    recorded_answer_text=f"[{choice}] {chosen_text}",
                    final_score=final_score,
                    marks_awarded=marks_awarded,
                    max_marks=max_marks,
                    stage1=stage1,
                    stage2=stage2,
                    feedback_payload=feedback_payload,
                    chunks=chunks,
                    q_type_default="mcq",
                )
            )

            return {
                "attempt_id": attempt_id,
                "student_id": student_id,
                "question_id": resolved_qid,
                "question_type": "mcq",
                "question_text": question_text,
                "options": options,
                "reference_answer": reference_answer,
                "student_answer": chosen_text,
                "is_correct": is_correct,
                "selected_option": choice,
                "correct_option": correct_option,
                "topic": topic,
                "final_score": final_score,
                "marks_awarded": marks_awarded,
                "max_marks": max_marks,
                "marking_rationale": marking_rationale,
                "rubric_avg": rubric_avg,
                "stage1_similarity": stage1.model_dump(),
                "stage2_classification": stage2.model_dump(),
                "stage3_evaluation": stage3.model_dump(),
                "mastery_before": mastery_before,
                "mastery_after": mastery_after,
                "rag_citations": rag_citations,
            }

        clean_answer = (student_answer or "").strip()
        if not clean_answer:
            raise ValueError("student_answer cannot be empty for open-ended questions.")

        stage1, chunks = self._run_stage1_similarity(
            student_answer=clean_answer,
            reference_answer=reference_answer,
            question_text=question_text,
            topic=topic,
        )
        with self._llm_semaphore:
            stage2 = self._run_stage2_classification(
                question_text=question_text,
                topic=topic,
                reference_answer=reference_answer,
                student_answer=clean_answer,
                bloom_level=bloom_level,
                question_type=question_type,
                prefer_slot=prefer_slot,
            )
            stage3 = self._run_stage3_rubric(
                question_text=question_text,
                topic=topic,
                reference_answer=reference_answer,
                student_answer=clean_answer,
                stage1=stage1,
                stage2=stage2,
                chunks=chunks,
                question_type=question_type,
                prefer_slot=(prefer_slot + 1) if prefer_slot is not None else None,
            )

        rubric_avg = round(
            (stage3.conceptual_accuracy + stage3.completeness + stage3.reasoning_clarity) / 3.0,
            2,
        )
        final_score = round(
            0.25 * (stage1.answer_to_reference_sim * 100.0) + 0.75 * rubric_avg,
            2,
        )
        marks_awarded = min(
            float(max_marks),
            max(0.0, round(((final_score / 100.0) * max_marks) * 2.0) / 2.0),
        )

        effective_bloom = bloom_level or stage2.detected_bloom_level
        rag_citations = [
            {
                "chunk_id": c["chunk_id"],
                "document_id": c["document_id"],
                "filename": c["filename"],
                "page_num": c["page_num"],
                "topic": c["topic"],
                "score": c["score"],
                "text": c["text"],
            }
            for c in chunks
        ]

        feedback_payload = {
            "question_type": question_type,
            "final_score": final_score,
            "marks_awarded": marks_awarded,
            "max_marks": max_marks,
            "rubric_avg": rubric_avg,
            "stage1_similarity": stage1.model_dump(),
            "stage2_classification": stage2.model_dump(),
            "stage3_evaluation": stage3.model_dump(),
            "rag_citations": rag_citations,
        }

        attempt_id, resolved_qid, mastery_before, mastery_after = (
            self._persist_attempt_and_mastery(
                student_id=student_id,
                resolved_question_id=question_id,
                topic=topic,
                effective_bloom=effective_bloom,
                question_text=question_text,
                reference_answer=reference_answer,
                recorded_answer_text=clean_answer,
                final_score=final_score,
                marks_awarded=marks_awarded,
                max_marks=max_marks,
                stage1=stage1,
                stage2=stage2,
                feedback_payload=feedback_payload,
                chunks=chunks,
                q_type_default=question_type,
            )
        )

        return {
            "attempt_id": attempt_id,
            "student_id": student_id,
            "question_id": resolved_qid,
            "question_type": question_type,
            "question_text": question_text,
            "reference_answer": reference_answer,
            "student_answer": clean_answer,
            "is_correct": final_score >= 70.0,
            "topic": topic,
            "final_score": final_score,
            "marks_awarded": marks_awarded,
            "max_marks": max_marks,
            "marking_rationale": marking_rationale,
            "rubric_avg": rubric_avg,
            "stage1_similarity": stage1.model_dump(),
            "stage2_classification": stage2.model_dump(),
            "stage3_evaluation": stage3.model_dump(),
            "mastery_before": mastery_before,
            "mastery_after": mastery_after,
            "rag_citations": rag_citations,
        }

    def evaluate_hr_answer(
        self,
        student_id: int,
        transcript: str,
        question_id: int | None = None,
        question_text: str | None = None,
        topic: str = "HR & Behavioral Interview",
        input_mode: Literal["voice", "text"] = "voice",
        wpm: float = 0.0,
        filler_count: int = 0,
        duration_seconds: float = 0.0,
        prefer_slot: int | None = None,
    ) -> dict[str, Any]:
        """Evaluate spoken OR typed HR response via EVAL_MODEL + MiniLM without penalizing text-only users."""
        clean_transcript = (transcript or "").strip()
        if not clean_transcript:
            raise ValueError("Please speak or type your answer before submitting.")

        reference_guide = (
            "Structure response clearly using STAR (Situation, Task, Action, Result) with concrete "
            "ownership, measurable impact, and poised, authentic reflection."
        )
        max_marks = 10

        if question_id is not None:
            with db_session() as conn:
                q_row = conn.execute(
                    "SELECT question_text, topic, reference_answer, max_marks FROM questions WHERE id = ?",
                    (question_id,),
                ).fetchone()
            if q_row is not None:
                question_text = question_text or q_row["question_text"]
                topic = q_row["topic"] or topic
                reference_guide = q_row["reference_answer"] or reference_guide
                max_marks = int(q_row["max_marks"] or 10)

        if not question_text:
            raise ValueError("question_text or valid question_id is required.")

        vectors = llm_client.embed_texts([clean_transcript, reference_guide])
        semantic_alignment = self._cosine_sim(vectors[0], vectors[1])
        word_count = len(clean_transcript.split())

        normalized_mode: Literal["voice", "text"] = "text" if input_mode == "text" else "voice"

        if normalized_mode == "text":
            effective_wpm: float | None = None
            delivery_context = (
                f"Input Mode: Written Text Response ({word_count} words, Semantic Alignment={semantic_alignment:.2f}).\n"
                "IMPORTANT: The candidate typed this response instead of using a microphone. Evaluate "
                "confidence_score, communication_clarity, tone, ownership ('I' vs vague 'we'), and "
                "star_structure_score purely from the written text—do NOT penalize or mention missing audio, "
                "0 WPM, or speaking speed."
            )
            delivery_metrics: dict[str, Any] = {
                "input_mode": "text",
                "word_count": word_count,
                "wpm": None,
                "filler_count": filler_count,
                "duration_seconds": None,
                "semantic_alignment": semantic_alignment,
            }
        else:
            computed_wpm = round(wpm, 1)
            if computed_wpm <= 0 and duration_seconds > 2:
                computed_wpm = round((word_count / duration_seconds) * 60.0, 1)
            effective_wpm = computed_wpm
            delivery_context = (
                f"Input Mode: Spoken Voice Response ({word_count} words).\n"
                f"Voice Delivery Metrics: Speaking Pace={effective_wpm} WPM (ideal 115-155 WPM), "
                f"Filler Words={filler_count}, Duration={round(duration_seconds, 1)}s, "
                f"Semantic Alignment={semantic_alignment:.2f}."
            )
            delivery_metrics = {
                "input_mode": "voice",
                "word_count": word_count,
                "wpm": effective_wpm,
                "filler_count": filler_count,
                "duration_seconds": round(duration_seconds, 1),
                "semantic_alignment": semantic_alignment,
            }

        prompt = (
            f"HR Question ({topic}): {question_text}\n"
            f"Ideal STAR Focus: {reference_guide}\n"
            f"Candidate Response: {clean_transcript}\n"
            f"{delivery_context}\n\n"
            "Evaluate the candidate empathetically as an executive interview coach:\n"
            "- confidence_score (0-100): executive poise, ownership, conviction, and tone\n"
            "- communication_clarity (0-100): conciseness, articulation, logical flow\n"
            "- star_structure_score (0-100): Situation, Task, Action, Result completeness & measurable outcome\n"
            "- motivational_feedback: warm, encouraging 2-3 sentence coaching note praising a specific strength "
            "and giving 1 concrete tip\n"
            "- strengths: 2-3 short bullet highlights\n"
            "- actionable_tips: 2-3 practical improvements\n"
            "- polished_model_answer: a natural, first-person elevated version of their exact story (4-6 sentences)"
        )

        with self._llm_semaphore:
            hr_eval = llm_client.generate_structured(
                prompt=prompt,
                response_schema=HREvaluationLLM,
                model=settings.EVAL_MODEL,
                system_instruction="Warm, encouraging executive HR interview & communication coach.",
                temperature=0.3,
                prefer_slot=prefer_slot,
            )

        overall_score = round(
            (
                hr_eval.confidence_score
                + hr_eval.communication_clarity
                + hr_eval.star_structure_score
            )
            / 3.0,
            2,
        )
        marks_awarded = min(
            float(max_marks),
            max(0.0, round(((overall_score / 100.0) * max_marks) * 2.0) / 2.0),
        )

        error_cat: ErrorCategory = (
            "correct"
            if overall_score >= 75.0
            else "partial_understanding"
            if overall_score >= 45.0
            else "vague_or_off_topic"
        )
        stage1 = Stage1Similarity(
            answer_to_reference_sim=semantic_alignment,
            answer_to_source_sim=semantic_alignment,
        )
        stage2 = Stage2Classification(
            error_category=error_cat,
            detected_bloom_level="evaluate",
            missing_concepts=(
                hr_eval.actionable_tips[:2] if overall_score < 75.0 else []
            ),
            misconception_summary=None,
            confidence=0.94,
        )

        feedback_payload = {
            "question_type": "hr",
            "input_mode": normalized_mode,
            "overall_score": overall_score,
            "marks_awarded": marks_awarded,
            "max_marks": max_marks,
            "confidence_score": hr_eval.confidence_score,
            "communication_clarity": hr_eval.communication_clarity,
            "star_structure_score": hr_eval.star_structure_score,
            "motivational_feedback": hr_eval.motivational_feedback,
            "strengths": hr_eval.strengths,
            "actionable_tips": hr_eval.actionable_tips,
            "polished_model_answer": hr_eval.polished_model_answer,
            "delivery_metrics": delivery_metrics,
        }

        attempt_id, resolved_qid, mastery_before, mastery_after = (
            self._persist_attempt_and_mastery(
                student_id=student_id,
                resolved_question_id=question_id,
                topic=topic,
                effective_bloom="evaluate",
                question_text=question_text,
                reference_answer=reference_guide,
                recorded_answer_text=clean_transcript,
                final_score=overall_score,
                marks_awarded=marks_awarded,
                max_marks=max_marks,
                stage1=stage1,
                stage2=stage2,
                feedback_payload=feedback_payload,
                chunks=[],
                q_type_default="hr",
            )
        )

        return {
            "attempt_id": attempt_id,
            "student_id": student_id,
            "question_id": resolved_qid,
            "question_type": "hr",
            "input_mode": normalized_mode,
            "question_text": question_text,
            "reference_answer": reference_guide,
            "student_answer": clean_transcript,
            "is_correct": overall_score >= 70.0,
            "topic": topic,
            "final_score": overall_score,
            "marks_awarded": marks_awarded,
            "max_marks": max_marks,
            "confidence_score": round(hr_eval.confidence_score, 1),
            "communication_clarity": round(hr_eval.communication_clarity, 1),
            "star_structure_score": round(hr_eval.star_structure_score, 1),
            "motivational_feedback": hr_eval.motivational_feedback,
            "strengths": hr_eval.strengths,
            "actionable_tips": hr_eval.actionable_tips,
            "polished_model_answer": hr_eval.polished_model_answer,
            "delivery_metrics": delivery_metrics,
            "mastery_before": mastery_before,
            "mastery_after": mastery_after,
            "rag_citations": [],
        }

    def _build_unanswered_result(
        self,
        student_id: int,
        sub: dict[str, Any],
    ) -> dict[str, Any]:
        """Return a structured 0-mark review card for a skipped question without crashing batch submission."""
        qid = sub.get("question_id")
        q_type = sub.get("question_type") or "descriptive"
        q_text = sub.get("question_text") or ""
        topic = sub.get("topic") or "General"
        ref_ans = sub.get("reference_answer") or ""
        options: list[dict[str, str]] = []
        correct_opt: str | None = None
        max_marks = 2 if q_type == "mcq" else (10 if q_type == "hr" else 5)

        if qid is not None:
            with db_session() as conn:
                q_row = conn.execute(
                    """
                    SELECT question_text, topic, reference_answer, question_type,
                           options_json, correct_option, max_marks
                    FROM questions
                    WHERE id = ?
                    """,
                    (qid,),
                ).fetchone()
            if q_row is not None:
                q_text = q_text or q_row["question_text"]
                topic = q_row["topic"] or topic
                ref_ans = q_row["reference_answer"] or ref_ans
                q_type = q_row["question_type"] or q_type
                options = json.loads(q_row["options_json"] or "[]")
                correct_opt = q_row["correct_option"]
                max_marks = int(q_row["max_marks"] or max_marks)

        return {
            "attempt_id": None,
            "student_id": student_id,
            "question_id": qid,
            "question_type": q_type,
            "question_text": q_text,
            "options": options,
            "reference_answer": ref_ans,
            "student_answer": "",
            "selected_option": None,
            "correct_option": correct_opt,
            "is_correct": False,
            "unanswered": True,
            "topic": topic,
            "final_score": 0.0,
            "marks_awarded": 0.0,
            "max_marks": max_marks,
            "rubric_avg": 0.0,
            "stage1_similarity": {"answer_to_reference_sim": 0.0, "answer_to_source_sim": 0.0},
            "stage2_classification": {
                "error_category": "vague_or_off_topic",
                "detected_bloom_level": "understand",
                "missing_concepts": [topic],
                "misconception_summary": "Question was left unanswered during submission.",
                "confidence": 1.0,
            },
            "stage3_evaluation": {
                "conceptual_accuracy": 0.0,
                "completeness": 0.0,
                "reasoning_clarity": 0.0,
                "socratic_hint": f"Review the core mechanism of {topic} and try formulating a concise response.",
                "targeted_explanation": ref_ans,
                "study_recommendation": topic,
            },
            "motivational_feedback": "Skipped during this round—review the STAR guide and try answering next time!",
            "polished_model_answer": ref_ans if q_type == "hr" else None,
            "mastery_before": None,
            "mastery_after": None,
            "rag_citations": [],
        }

    def evaluate_batch(
        self,
        student_id: int,
        submissions: list[dict[str, Any]],
    ) -> dict[str, Any]:
        """Evaluate an entire test (MCQ, Descriptive, Scenario, Fill-Blank, Code-Output, HR) at once."""
        if not submissions:
            raise ValueError("submissions cannot be empty.")

        def _eval_one(indexed_sub: tuple[int, dict[str, Any]]) -> tuple[int, dict[str, Any]]:
            idx, sub = indexed_sub
            qid = sub.get("question_id")
            q_type = (sub.get("question_type") or "").strip().lower()

            # Resolve question_type from DB if question_id is supplied
            if qid is not None and not q_type:
                with db_session() as conn:
                    row = conn.execute(
                        "SELECT question_type FROM questions WHERE id = ?",
                        (qid,),
                    ).fetchone()
                if row is not None:
                    q_type = (row["question_type"] or "descriptive").strip().lower()

            selected_opt = (sub.get("selected_option") or "").strip().upper()
            text_ans = (
                sub.get("transcript")
                if q_type == "hr" or sub.get("transcript") is not None
                else sub.get("student_answer")
            )
            clean_text = (text_ans or "").strip()

            if q_type == "mcq":
                if selected_opt not in {"A", "B", "C", "D"}:
                    return idx, self._build_unanswered_result(student_id, {**sub, "question_type": "mcq"})
                res = self.evaluate(
                    student_id=student_id,
                    question_id=qid,
                    selected_option=selected_opt,
                    question_text=sub.get("question_text"),
                    topic=sub.get("topic"),
                    reference_answer=sub.get("reference_answer"),
                    bloom_level=sub.get("bloom_level"),
                    question_type_override="mcq",
                    prefer_slot=idx,
                )
                return idx, res

            if q_type == "hr":
                if not clean_text:
                    return idx, self._build_unanswered_result(student_id, {**sub, "question_type": "hr"})
                res = self.evaluate_hr_answer(
                    student_id=student_id,
                    question_id=qid,
                    question_text=sub.get("question_text"),
                    topic=sub.get("topic") or "HR & Behavioral Interview",
                    transcript=clean_text,
                    input_mode=sub.get("input_mode") or "voice",
                    wpm=float(sub.get("wpm") or 0.0),
                    filler_count=int(sub.get("filler_count") or 0),
                    duration_seconds=float(sub.get("duration_seconds") or 0.0),
                    prefer_slot=idx,
                )
                return idx, res

            # Descriptive / Scenario / Fill-in-the-Blank / Code-Output
            if not clean_text:
                return idx, self._build_unanswered_result(
                    student_id, {**sub, "question_type": q_type or "descriptive"}
                )

            res = self.evaluate(
                student_id=student_id,
                question_id=qid,
                student_answer=clean_text,
                question_text=sub.get("question_text"),
                topic=sub.get("topic"),
                reference_answer=sub.get("reference_answer"),
                bloom_level=sub.get("bloom_level"),
                question_type_override=q_type or None,
                prefer_slot=idx,
            )
            return idx, res

        indexed_inputs = list(enumerate(submissions))
        if len(indexed_inputs) > 1:
            with ThreadPoolExecutor(max_workers=min(4, len(indexed_inputs))) as pool:
                indexed_outputs = list(pool.map(_eval_one, indexed_inputs))
        else:
            indexed_outputs = [_eval_one(indexed_inputs[0])]

        indexed_outputs.sort(key=lambda pair: pair[0])
        results = [r for _, r in indexed_outputs]

        total_marks_awarded = round(sum(float(r.get("marks_awarded") or 0.0) for r in results), 1)
        total_max_marks = int(sum(int(r.get("max_marks") or 0) for r in results))
        overall_percentage = (
            round((total_marks_awarded / total_max_marks) * 100.0, 1)
            if total_max_marks > 0
            else 0.0
        )
        correct_count = sum(1 for r in results if r.get("is_correct"))
        answered_count = sum(1 for r in results if not r.get("unanswered"))

        # Aggregate earliest mastery_before -> latest mastery_after per topic
        topic_shifts_map: dict[str, dict[str, Any]] = {}
        weak_topics_set: list[str] = []
        for r in results:
            t = r.get("topic") or "General"
            mb = r.get("mastery_before")
            ma = r.get("mastery_after")
            if mb is not None and ma is not None:
                if t not in topic_shifts_map:
                    topic_shifts_map[t] = {"topic": t, "before": mb, "after": ma}
                else:
                    topic_shifts_map[t]["after"] = ma
            if float(r.get("final_score") or 0.0) < 70.0 and t not in weak_topics_set:
                weak_topics_set.append(t)

        mastery_shifts = [
            {
                "topic": v["topic"],
                "before": round(float(v["before"]), 1),
                "after": round(float(v["after"]), 1),
                "delta": round(float(v["after"]) - float(v["before"]), 1),
            }
            for v in topic_shifts_map.values()
        ]

        return {
            "student_id": student_id,
            "summary": {
                "total_marks_awarded": total_marks_awarded,
                "total_max_marks": total_max_marks,
                "overall_percentage": overall_percentage,
                "correct_count": correct_count,
                "answered_count": answered_count,
                "total_count": len(results),
                "mastery_shifts": mastery_shifts,
                "weak_topics": weak_topics_set,
            },
            "results": results,
        }


evaluator_service = EvaluatorService()
