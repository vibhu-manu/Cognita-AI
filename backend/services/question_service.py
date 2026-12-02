from concurrent.futures import ThreadPoolExecutor
import json
import random
import secrets
from typing import Any, Literal

from pydantic import BaseModel, Field

from backend.config import settings
from backend.database import db_session
from backend.services.llm_client import llm_client
from backend.services.rag_service import rag_service

QuestionFormat = Literal[
    "mixed",
    "diverse",
    "mcq",
    "descriptive",
    "scenario",
    "fill_blank",
    "code_output",
]
InterviewRoundType = Literal["aptitude", "technical", "hr"]

APTITUDE_TOPICS = [
    "Quantitative Aptitude",
    "Logical Reasoning",
    "Verbal Ability",
    "Data Interpretation",
    "Probability",
    "Permutations & Combinations",
    "Time & Work",
    "Number Series",
    "Profit, Loss & Interest",
    "Clocks, Calendars & Puzzles",
]

TECHNICAL_SUBJECTS = [
    "DSA",
    "OS",
    "Java",
    "ML",
    "AI",
    "CN",
    "SQL",
    "DBMS",
    "System Design",
    "Python & OOP",
]

HR_CORE_THEMES = [
    "Self Introduction (Tell Me About Yourself)",
    "Strengths & Growth Areas",
    "Team Conflict Resolution",
    "Why Should We Hire You",
    "Overcoming Failure or Setback",
    "Leadership & Ownership Under Pressure",
    "Career Goals & Motivation",
    "Adapting to Ambiguity",
]

CODE_CAPABLE_KEYWORDS = {
    "dsa",
    "data structure",
    "algorithm",
    "tree",
    "graph",
    "dynamic programming",
    "array",
    "linked list",
    "stack",
    "queue",
    "hash",
    "java",
    "python",
    "c++",
    "javascript",
    "sql",
    "dbms",
    "database",
    "query",
    "os",
    "operating system",
    "concurrency",
    "thread",
    "deadlock",
    "compiler",
    "code",
    "programming",
    "oop",
    "machine learning",
    "neural",
    "pytorch",
    "numpy",
}


class GeneratedQuestionLLM(BaseModel):
    question_text: str
    reference_answer: str
    key_concepts: list[str] = Field(min_length=1)
    why_this_question: str
    max_marks: int = Field(default=5, ge=1, le=10)
    marking_rationale: str = Field(
        default="Weighted across accuracy, completeness, and clarity."
    )


class MCQOptionItem(BaseModel):
    label: Literal["A", "B", "C", "D"]
    text: str


class DistractorDiagnosticItem(BaseModel):
    option: Literal["A", "B", "C", "D"]
    misconception: str
    socratic_hint: str


class GeneratedMCQQuestionLLM(BaseModel):
    question_text: str
    options: list[MCQOptionItem] = Field(min_length=4, max_length=4)
    correct_option: Literal["A", "B", "C", "D"]
    reference_answer: str
    key_concepts: list[str] = Field(min_length=1)
    why_this_question: str
    distractors: list[DistractorDiagnosticItem] = Field(min_length=3, max_length=4)
    max_marks: int = Field(default=2, ge=1, le=2)
    marking_rationale: str = Field(
        default="2 marks for accurate conceptual discrimination."
    )


class BatchInterviewMCQItem(BaseModel):
    slot_index: int
    topic: str
    difficulty: Literal["easy", "medium", "hard"]
    question_style: Literal["mcq", "code_output", "scenario", "fill_blank"] = "mcq"
    question_text: str
    option_a: str
    option_b: str
    option_c: str
    option_d: str
    correct_option: Literal["A", "B", "C", "D"]
    explanation: str
    misconception_if_wrong: str
    socratic_hint: str


class BatchInterviewMCQResponse(BaseModel):
    items: list[BatchInterviewMCQItem] = Field(min_length=1)


class HRQuestionItemLLM(BaseModel):
    topic: str
    question_text: str
    star_guide: str = Field(description="Key STAR elements an ideal answer should cover")
    coaching_tip: str = Field(description="1-sentence delivery & confidence tip")


class BatchHRQuestionsLLM(BaseModel):
    items: list[HRQuestionItemLLM] = Field(min_length=1)


class QuickstartStudyGuideLLM(BaseModel):
    title: str
    detected_topics: list[str] = Field(min_length=1)
    study_guide_markdown: str


class TopicSuggestionsLLM(BaseModel):
    subject: str
    suggested_topics: list[str] = Field(min_length=6, max_length=12)


class QuestionService:
    """Handles student profiles, resets, AI topic suggestions, diverse Exam/Internals questions, and Interview Prep."""

    def create_student(self, name: str) -> dict[str, Any]:
        clean_name = name.strip()
        if not clean_name:
            raise ValueError("Student name cannot be empty.")
        with db_session() as conn:
            cursor = conn.execute(
                "INSERT INTO students (name) VALUES (?)",
                (clean_name,),
            )
            student_id = int(cursor.lastrowid)
            row = conn.execute(
                "SELECT id, name, created_at FROM students WHERE id = ?",
                (student_id,),
            ).fetchone()
        return {
            "id": row["id"],
            "name": row["name"],
            "created_at": row["created_at"],
        }

    def list_students(self) -> list[dict[str, Any]]:
        with db_session() as conn:
            rows = conn.execute(
                "SELECT id, name, created_at FROM students ORDER BY id DESC"
            ).fetchall()
        return [
            {"id": r["id"], "name": r["name"], "created_at": r["created_at"]}
            for r in rows
        ]

    def reset_student_progress(self, student_id: int) -> dict[str, Any]:
        """Delete all attempts and mastery_state rows for student_id while keeping account & documents intact."""
        with db_session() as conn:
            student = conn.execute(
                "SELECT id FROM students WHERE id = ?",
                (student_id,),
            ).fetchone()
            if student is None:
                raise LookupError(f"Student {student_id} not found.")

            conn.execute("DELETE FROM attempts WHERE student_id = ?", (student_id,))
            conn.execute("DELETE FROM mastery_state WHERE student_id = ?", (student_id,))

        return {"status": "reset", "student_id": student_id}

    @staticmethod
    def shuffle_mcq_options(
        options: list[dict[str, str]],
        correct_option: str,
        distractor_map: dict[str, dict[str, str]],
        rng: random.Random | None = None,
    ) -> tuple[list[dict[str, str]], str, dict[str, dict[str, str]]]:
        """Programmatically shuffle 4 MCQ options via random.shuffle and remap correct_option & distractor_map."""
        labels = ["A", "B", "C", "D"]
        clean_correct = (correct_option or "A").strip().upper()
        if clean_correct not in labels:
            clean_correct = "A"

        opt_by_label = {str(o.get("label", "")).strip().upper(): str(o.get("text", "")).strip() for o in options}
        entries = [
            {
                "old_label": lbl,
                "text": opt_by_label.get(lbl) or f"Option {lbl}",
                "is_correct": lbl == clean_correct,
                "diag": distractor_map.get(lbl),
            }
            for lbl in labels
        ]

        shuffler = rng if rng is not None else random
        shuffler.shuffle(entries)

        shuffled_options: list[dict[str, str]] = []
        new_correct = "A"
        remapped_distractors: dict[str, dict[str, str]] = {}

        for new_lbl, entry in zip(labels, entries):
            shuffled_options.append({"label": new_lbl, "text": entry["text"]})
            if entry["is_correct"]:
                new_correct = new_lbl
            elif entry["diag"]:
                remapped_distractors[new_lbl] = entry["diag"]

        return shuffled_options, new_correct, remapped_distractors

    def suggest_topics(self, subject_input: str) -> dict[str, Any]:
        """Generate 8-10 high-yield clickable sub-topics for any broad academic or technical subject."""
        clean_subject = (subject_input or "").strip()
        if len(clean_subject) < 2:
            raise ValueError("Please enter a subject name (at least 2 characters).")

        prompt = (
            f"Subject: {clean_subject}\n"
            "Return 9 specific, high-yield university exam & interview sub-topics (2-5 words each, "
            "crisp titles without numbering) in suggested_topics."
        )
        res = llm_client.generate_structured(
            prompt=prompt,
            response_schema=TopicSuggestionsLLM,
            model=settings.FAST_MODEL,
            system_instruction="Academic syllabus architect.",
            temperature=0.35,
        )

        seen: set[str] = set()
        topics: list[str] = []
        for raw in res.suggested_topics:
            cleaned = raw.strip().lstrip("0123456789.-) ").strip()
            if cleaned and cleaned.lower() not in seen:
                seen.add(cleaned.lower())
                topics.append(cleaned)

        return {
            "subject": res.subject.strip() or clean_subject,
            "topics": topics[:10],
        }

    @staticmethod
    def _is_code_capable_topic(topic: str) -> bool:
        low = (topic or "").lower()
        return any(kw in low for kw in CODE_CAPABLE_KEYWORDS)

    @staticmethod
    def _get_recent_question_stems(limit: int = 24) -> list[str]:
        with db_session() as conn:
            rows = conn.execute(
                "SELECT question_text FROM questions ORDER BY id DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [r["question_text"][:95] for r in rows if r["question_text"]]

    def get_student_profile(self, student_id: int) -> dict[str, Any]:
        with db_session() as conn:
            student = conn.execute(
                "SELECT id, name, created_at FROM students WHERE id = ?",
                (student_id,),
            ).fetchone()
            if student is None:
                raise LookupError(f"Student {student_id} not found.")

            mastery_rows = conn.execute(
                """
                SELECT topic, mastery_score, attempts_count, common_misconceptions_json, updated_at
                FROM mastery_state
                WHERE student_id = ?
                ORDER BY mastery_score ASC, topic ASC
                """,
                (student_id,),
            ).fetchall()

            totals_row = conn.execute(
                """
                SELECT COALESCE(SUM(marks_awarded), 0.0) AS marks_earned,
                       COALESCE(SUM(max_marks), 0) AS total_possible_marks
                FROM attempts
                WHERE student_id = ?
                """,
                (student_id,),
            ).fetchone()

            attempt_rows = conn.execute(
                """
                SELECT a.id AS attempt_id, a.question_id, q.topic, q.question_text, q.question_type,
                       a.score, a.marks_awarded, a.max_marks, a.semantic_similarity,
                       a.error_type, a.bloom_level, a.created_at
                FROM attempts a
                JOIN questions q ON q.id = a.question_id
                WHERE a.student_id = ?
                ORDER BY a.id DESC
                LIMIT 30
                """,
                (student_id,),
            ).fetchall()

        topic_mastery: list[dict[str, Any]] = []
        knowledge_gaps: list[dict[str, Any]] = []
        recurring_misconceptions: list[dict[str, Any]] = []

        for row in mastery_rows:
            misconceptions: list[str] = json.loads(row["common_misconceptions_json"] or "[]")
            entry = {
                "topic": row["topic"],
                "mastery_score": round(float(row["mastery_score"]), 2),
                "attempts_count": int(row["attempts_count"]),
                "common_misconceptions": misconceptions,
                "updated_at": row["updated_at"],
            }
            topic_mastery.append(entry)
            if entry["mastery_score"] < 70.0:
                knowledge_gaps.append(
                    {
                        "topic": entry["topic"],
                        "mastery_score": entry["mastery_score"],
                        "common_misconceptions": misconceptions,
                    }
                )
            if misconceptions:
                recurring_misconceptions.append(
                    {
                        "topic": entry["topic"],
                        "misconceptions": misconceptions,
                    }
                )

        overall_readiness = (
            round(
                sum(t["mastery_score"] for t in topic_mastery) / len(topic_mastery),
                2,
            )
            if topic_mastery
            else 0.0
        )

        attempt_history = [
            {
                "attempt_id": r["attempt_id"],
                "question_id": r["question_id"],
                "topic": r["topic"],
                "question_type": r["question_type"] or "descriptive",
                "question_text": r["question_text"],
                "score": round(float(r["score"]), 2),
                "marks_awarded": round(float(r["marks_awarded"] or 0.0), 1),
                "max_marks": int(r["max_marks"] or 5),
                "semantic_similarity": r["semantic_similarity"],
                "error_type": r["error_type"],
                "bloom_level": r["bloom_level"],
                "created_at": r["created_at"],
            }
            for r in attempt_rows
        ]

        return {
            "student_id": student["id"],
            "name": student["name"],
            "created_at": student["created_at"],
            "overall_readiness_score": overall_readiness,
            "marks_earned": round(float(totals_row["marks_earned"] or 0.0), 1),
            "total_possible_marks": int(totals_row["total_possible_marks"] or 0),
            "topic_mastery": topic_mastery,
            "knowledge_gaps": knowledge_gaps,
            "recurring_misconceptions": recurring_misconceptions,
            "attempt_history": attempt_history,
        }

    @staticmethod
    def _determine_adaptive_tier(
        mastery_score: float | None,
        misconceptions: list[str],
    ) -> tuple[str, str, str]:
        if mastery_score is None:
            return (
                "understand",
                "easy",
                "No prior attempts — baseline comprehension check.",
            )
        if mastery_score < 50.0:
            misc_note = (
                f" Targets unresolved misconception: '{misconceptions[-1]}'."
                if misconceptions
                else ""
            )
            return (
                "understand",
                "easy",
                f"Mastery is {mastery_score:.1f}% (<50%); foundational 'understand' question.{misc_note}",
            )
        if mastery_score < 80.0:
            return (
                "apply",
                "medium",
                f"Mastery is {mastery_score:.1f}% (50-79%); scenario-based 'apply' question.",
            )
        return (
            "analyze",
            "hard",
            f"Mastery is {mastery_score:.1f}% (>=80%); edge-case 'analyze' question.",
        )

    @staticmethod
    def _normalize_marks(q_type: str, bloom_level: str, raw_marks: int) -> int:
        if q_type == "mcq":
            return 1 if bloom_level == "remember" and raw_marks <= 1 else min(2, max(1, int(raw_marks)))
        if bloom_level in {"remember", "understand"}:
            return min(4, max(3, int(raw_marks)))
        return min(10, max(5, int(raw_marks)))

    @staticmethod
    def compute_difficulty_split(total: int) -> dict[str, int]:
        """Compute exact 30% Easy, 50% Medium, 20% Hard split (e.g. 15 -> 5 Easy, 7 Medium, 3 Hard)."""
        easy = int(total * 0.30 + 0.5)
        hard = int(total * 0.20 + 0.5)
        medium = max(0, total - easy - hard)
        return {"easy": easy, "medium": medium, "hard": hard}

    def _get_doc_topics_and_chunks(
        self,
        doc_id: int,
        topic: str | None,
    ) -> tuple[list[str], dict[str, list[dict[str, Any]]], list[dict[str, Any]]]:
        with db_session() as conn:
            doc = conn.execute(
                "SELECT id, filename FROM documents WHERE id = ?",
                (doc_id,),
            ).fetchone()
            if doc is None:
                raise LookupError(f"Document {doc_id} not found.")

            rows = conn.execute(
                """
                SELECT c.id AS chunk_id, c.document_id, d.filename, c.chunk_index,
                       c.topic, c.page_num, c.text
                FROM chunks c
                JOIN documents d ON d.id = c.document_id
                WHERE c.document_id = ?
                ORDER BY c.chunk_index ASC
                """,
                (doc_id,),
            ).fetchall()

        if not rows:
            raise ValueError(f"Document {doc_id} has no indexed chunks.")

        all_doc_chunks: list[dict[str, Any]] = []
        chunks_by_topic: dict[str, list[dict[str, Any]]] = {}
        for r in rows:
            t = r["topic"]
            chunk_dict = {
                "chunk_id": r["chunk_id"],
                "document_id": r["document_id"],
                "filename": r["filename"],
                "chunk_index": r["chunk_index"],
                "topic": t,
                "page_num": r["page_num"],
                "text": r["text"],
            }
            all_doc_chunks.append(chunk_dict)
            chunks_by_topic.setdefault(t, []).append(chunk_dict)

        if topic:
            matching = [t for t in chunks_by_topic if t.strip().lower() == topic.strip().lower()]
            topics = matching if matching else [topic.strip()]
        else:
            topics = list(chunks_by_topic.keys())

        return topics, chunks_by_topic, all_doc_chunks

    def _select_question_type(
        self,
        question_format: QuestionFormat,
        idx: int,
        target_topic: str,
    ) -> str:
        if question_format in {"mcq", "descriptive", "scenario", "fill_blank", "code_output"}:
            if question_format == "code_output" and not self._is_code_capable_topic(target_topic):
                return "scenario"
            return question_format

        code_type = "code_output" if self._is_code_capable_topic(target_topic) else "mcq"

        if question_format == "diverse":
            cycle = ["mcq", "scenario", "fill_blank", code_type, "descriptive"]
            return cycle[idx % len(cycle)]

        # Default "mixed": preserves idx 0 -> mcq, idx 1 -> descriptive, then rotates rich formats
        mixed_cycle = ["mcq", "descriptive", "scenario", "fill_blank", code_type, "mcq"]
        return mixed_cycle[idx % len(mixed_cycle)]

    def _generate_single_question_spec(self, spec: dict[str, Any]) -> dict[str, Any]:
        """Run a concise structured LLM call for one exam/internals question (with shuffled MCQ options)."""
        q_type = spec["q_type"]
        target_topic = spec["target_topic"]
        bloom_level = spec["bloom_level"]
        difficulty = spec["difficulty"]
        personalization_note = spec["personalization_note"]
        misconception_context = spec["misconception_context"]
        chunks_context = spec["chunks_context"]
        source_chunk_ids = spec["source_chunk_ids"]
        idx = spec["idx"]
        seed = spec["seed"]
        avoid_clause = spec["avoid_clause"]

        if q_type == "mcq":
            marks_guide = "1 if recall, 2 if application"
            mcq_prompt = (
                f"Seed:{seed}-Q{idx + 1} | Topic:{target_topic} | Bloom:{bloom_level} | Diff:{difficulty}\n"
                f"Context:{personalization_note}\n{misconception_context}{avoid_clause}"
                f"Chunks:\n{chunks_context}\n\n"
                f"Create 1 fresh MCQ (4 options A-D without letter prefix in text, correct_option, "
                f"3 wrong distractors with misconception & socratic_hint, max_marks [{marks_guide}], "
                "marking_rationale, reference_answer citing [Chunk #ID])."
            )

            llm_mcq = llm_client.generate_structured(
                prompt=mcq_prompt,
                response_schema=GeneratedMCQQuestionLLM,
                model=settings.FAST_MODEL,
                system_instruction="Misconception-aware exam designer.",
                temperature=0.45,
                prefer_slot=idx,
            )

            label_order = ["A", "B", "C", "D"]
            opt_by_label = {o.label: o.text.strip() for o in llm_mcq.options}
            raw_options = [
                {"label": lbl, "text": opt_by_label.get(lbl, f"Option {lbl}")}
                for lbl in label_order
            ]
            raw_distractor_map: dict[str, dict[str, str]] = {}
            for d in llm_mcq.distractors:
                if d.option != llm_mcq.correct_option:
                    raw_distractor_map[d.option] = {
                        "misconception": d.misconception.strip(),
                        "socratic_hint": d.socratic_hint.strip(),
                    }

            shuffled_options, new_correct, remapped_distractors = self.shuffle_mcq_options(
                options=raw_options,
                correct_option=llm_mcq.correct_option,
                distractor_map=raw_distractor_map,
            )

            max_marks = self._normalize_marks("mcq", bloom_level, llm_mcq.max_marks)
            rationale = (llm_mcq.marking_rationale or "").strip() or (
                f"{max_marks} {'mark' if max_marks == 1 else 'marks'} for accurate conceptual selection."
            )

            return {
                "question_type": "mcq",
                "topic": target_topic,
                "difficulty": difficulty,
                "bloom_level": bloom_level,
                "question_text": llm_mcq.question_text,
                "options": shuffled_options,
                "correct_option": new_correct,
                "distractor_map": remapped_distractors,
                "max_marks": max_marks,
                "marking_rationale": rationale,
                "reference_answer": llm_mcq.reference_answer,
                "key_concepts": llm_mcq.key_concepts,
                "why_this_question": llm_mcq.why_this_question,
                "source_chunk_ids": source_chunk_ids,
            }

        marks_range = "3-4" if bloom_level in {"remember", "understand"} else "5-10"
        style_instructions = {
            "descriptive": (
                "Create 1 fresh Short Descriptive university exam question testing core mechanisms"
            ),
            "scenario": (
                "Create 1 realistic applied Scenario / Case Study question (2-3 sentence real-world or "
                "engineering scenario followed by a diagnostic question)"
            ),
            "fill_blank": (
                "Create 1 rigorous Fill-in-the-Blank conceptual statement containing '________' for a "
                "critical term, condition, or formula, plus a 1-sentence justification prompt"
            ),
            "code_output": (
                "Create 1 concise Code / Output Prediction or Algorithmic Trace question including a short "
                "4-8 line code/SQL/pseudocode snippet in fenced markdown and asking for exact output or complexity"
            ),
        }
        format_directive = style_instructions.get(q_type, style_instructions["descriptive"])

        desc_prompt = (
            f"Seed:{seed}-Q{idx + 1} | Type:{q_type} | Topic:{target_topic} | Bloom:{bloom_level} | Diff:{difficulty}\n"
            f"Context:{personalization_note}\n{misconception_context}{avoid_clause}"
            f"Chunks:\n{chunks_context}\n\n"
            f"{format_directive}, concise reference_answer, 2-5 key_concepts, "
            f"why_this_question, max_marks ({marks_range}), and 1-sentence marking_rationale."
        )

        llm_out = llm_client.generate_structured(
            prompt=desc_prompt,
            response_schema=GeneratedQuestionLLM,
            model=settings.FAST_MODEL,
            system_instruction="University exam question designer.",
            temperature=0.4,
            prefer_slot=idx,
        )

        max_marks = self._normalize_marks(q_type, bloom_level, llm_out.max_marks)
        rationale = (llm_out.marking_rationale or "").strip() or (
            f"{max_marks} marks weighted across conceptual accuracy, completeness, and clarity."
        )

        return {
            "question_type": q_type,
            "topic": target_topic,
            "difficulty": difficulty,
            "bloom_level": bloom_level,
            "question_text": llm_out.question_text,
            "options": [],
            "correct_option": None,
            "distractor_map": {},
            "max_marks": max_marks,
            "marking_rationale": rationale,
            "reference_answer": llm_out.reference_answer,
            "key_concepts": llm_out.key_concepts,
            "why_this_question": llm_out.why_this_question,
            "source_chunk_ids": source_chunk_ids,
        }

    def generate_questions(
        self,
        student_id: int,
        doc_id: int,
        topic: str | None = None,
        num_questions: int = 4,
        mode: Literal["diagnostic", "adaptive"] = "adaptive",
        difficulty_preference: Literal["auto", "easy", "medium", "hard"] = "auto",
        question_format: QuestionFormat = "mixed",
    ) -> list[dict[str, Any]]:
        """Generate 1 to 15 grounded exam/internals questions across diverse question types."""
        num_questions = min(15, max(1, int(num_questions)))
        doc_topics, chunks_by_topic, all_doc_chunks = self._get_doc_topics_and_chunks(doc_id, topic)

        with db_session() as conn:
            conn.execute(
                "INSERT OR IGNORE INTO students (id, name) VALUES (?, ?)",
                (student_id, f"Student {student_id}"),
            )
            mastery_rows = conn.execute(
                """
                SELECT topic, mastery_score, common_misconceptions_json
                FROM mastery_state
                WHERE student_id = ?
                """,
                (student_id,),
            ).fetchall()

        mastery_by_topic: dict[str, tuple[float, list[str]]] = {
            r["topic"].strip().lower(): (
                float(r["mastery_score"]),
                json.loads(r["common_misconceptions_json"] or "[]"),
            )
            for r in mastery_rows
        }

        if mode == "diagnostic":
            selected_topics = [doc_topics[i % len(doc_topics)] for i in range(num_questions)]
        else:
            ranked = sorted(
                doc_topics,
                key=lambda t: mastery_by_topic.get(t.strip().lower(), (-1.0, []))[0],
            )
            selected_topics = [ranked[i % len(ranked)] for i in range(num_questions)]

        recent_stems = self._get_recent_question_stems(limit=10)
        avoid_clause = (
            "Do NOT repeat these recent questions: " + " | ".join(recent_stems[:6]) + "\n"
            if recent_stems
            else ""
        )
        seed = secrets.token_hex(3)
        excerpt_limit = 340 if num_questions > 5 else 650
        specs: list[dict[str, Any]] = []

        for idx, target_topic in enumerate(selected_topics):
            key = target_topic.strip().lower()
            mastery_info = mastery_by_topic.get(key)
            mastery_score = mastery_info[0] if mastery_info else None
            misconceptions = mastery_info[1] if mastery_info else []

            if difficulty_preference in {"easy", "medium", "hard"}:
                difficulty = difficulty_preference
                bloom_map = {"easy": "understand", "medium": "apply", "hard": "analyze"}
                bloom_level = bloom_map[difficulty_preference]
                personalization_note = (
                    f"Tailored to '{difficulty}' difficulty at '{bloom_level}' level."
                )
            elif mode == "diagnostic":
                diag_cycle = ["remember", "understand", "apply"]
                bloom_level = diag_cycle[idx % (2 if num_questions <= 3 else 3)]
                difficulty = "easy" if bloom_level in {"remember", "understand"} else "medium"
                personalization_note = (
                    f"Diagnostic mode: sampling '{target_topic}' at '{bloom_level}' level."
                )
            else:
                bloom_level, difficulty, personalization_note = self._determine_adaptive_tier(
                    mastery_score, misconceptions
                )

            q_type = self._select_question_type(question_format, idx, target_topic)

            query_hint = (
                f"{target_topic}: {misconceptions[-1]}"
                if misconceptions and mode == "adaptive"
                else target_topic
            )
            retrieved = rag_service.retrieve(query=query_hint, top_k=2, topic=target_topic)
            if not retrieved:
                retrieved = [
                    c
                    for c in rag_service.retrieve(query=query_hint, top_k=4)
                    if int(c["document_id"]) == doc_id
                ][:2]
            if not retrieved:
                retrieved = (chunks_by_topic.get(target_topic) or all_doc_chunks)[:2]

            source_chunk_ids = [int(c["chunk_id"]) for c in retrieved]
            chunks_context = "\n\n".join(
                f"[Chunk #{c['chunk_id']}] (p.{c.get('page_num')}):\n{c['text'][:excerpt_limit]}"
                for c in retrieved
            )

            misconception_context = (
                f"Target student misconception to address: {misconceptions[-1]}\n"
                if misconceptions and mode == "adaptive" and (mastery_score or 0.0) < 50.0
                else ""
            )

            specs.append(
                {
                    "idx": idx,
                    "seed": seed,
                    "avoid_clause": avoid_clause,
                    "mode": mode,
                    "q_type": q_type,
                    "target_topic": target_topic,
                    "bloom_level": bloom_level,
                    "difficulty": difficulty,
                    "personalization_note": personalization_note,
                    "misconception_context": misconception_context,
                    "chunks_context": chunks_context,
                    "source_chunk_ids": source_chunk_ids,
                }
            )

        if len(specs) > 2:
            with ThreadPoolExecutor(max_workers=2) as pool:
                drafts = list(pool.map(self._generate_single_question_spec, specs))
        else:
            drafts = [self._generate_single_question_spec(s) for s in specs]

        generated_results: list[dict[str, Any]] = []
        with db_session() as conn:
            for draft in drafts:
                q_cursor = conn.execute(
                    """
                    INSERT INTO questions (
                        topic, difficulty, bloom_level, question_type, question_text,
                        options_json, correct_option, distractor_map_json,
                        max_marks, marking_rationale,
                        reference_answer, rubric_json, source_chunk_ids
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        draft["topic"],
                        draft["difficulty"],
                        draft["bloom_level"],
                        draft["question_type"],
                        draft["question_text"],
                        json.dumps(draft["options"]),
                        draft["correct_option"],
                        json.dumps(draft["distractor_map"]),
                        draft["max_marks"],
                        draft["marking_rationale"],
                        draft["reference_answer"],
                        json.dumps(draft["key_concepts"]),
                        json.dumps(draft["source_chunk_ids"]),
                    ),
                )
                question_id = int(q_cursor.lastrowid)

                generated_results.append(
                    {
                        "question_id": question_id,
                        "question_type": draft["question_type"],
                        "topic": draft["topic"],
                        "bloom_level": draft["bloom_level"],
                        "difficulty": draft["difficulty"],
                        "max_marks": draft["max_marks"],
                        "marking_rationale": draft["marking_rationale"],
                        "question_text": draft["question_text"],
                        "options": draft["options"],
                        "reference_answer": draft["reference_answer"],
                        "key_concepts": draft["key_concepts"],
                        "why_this_question": draft["why_this_question"],
                        "source_chunk_ids": draft["source_chunk_ids"],
                    }
                )

        return generated_results

    def _run_interview_mcq_batch(
        self,
        batch_idx: int,
        slot_specs: list[dict[str, Any]],
        round_label: str,
        round_type: str,
        seed: str,
        recent_stems: list[str],
    ) -> list[dict[str, Any]]:
        """Generate a compact batch of 5-6 interview MCQs and programmatically shuffle options A-D."""
        slots_desc = "\n".join(
            f"- slot_index={s['slot_index']}: topic='{s['topic']}', difficulty='{s['difficulty']}', style='{s['style']}'"
            for s in slot_specs
        )
        avoid_str = (
            f"Do NOT repeat stems like: {' | '.join(recent_stems[:10])}\n"
            if recent_stems
            else ""
        )
        style_rule = (
            "- Match each slot's style ('mcq'=conceptual MCQ, 'code_output'=short code/SQL snippet output prediction MCQ, "
            "'scenario'=applied engineering scenario MCQ, 'fill_blank'=statement with ________ blank MCQ).\n"
            if round_type == "technical"
            else "- Match each slot's style ('mcq' or 'scenario' or 'fill_blank') with 4 options A-D.\n"
        )
        prompt = (
            f"VariationSeed:{seed}-B{batch_idx} | Round:{round_label}\n"
            f"{avoid_str}"
            f"Generate EXACTLY {len(slot_specs)} distinct, rigorous interview MCQs matching each slot:\n"
            f"{slots_desc}\n"
            "Rules:\n"
            f"{style_rule}"
            "- Keep options concise and realistic (no 'A)' prefix inside option_a..d).\n"
            "- Verify arithmetic/logic carefully so correct_option is exact.\n"
            "- Keep explanation, misconception_if_wrong, and socratic_hint crisp (<=15 words each)."
        )

        res = llm_client.generate_structured(
            prompt=prompt,
            response_schema=BatchInterviewMCQResponse,
            model=settings.FAST_MODEL,
            system_instruction="Senior technical & aptitude interview setter.",
            temperature=0.5,
            prefer_slot=batch_idx,
        )

        by_slot = {item.slot_index: item for item in res.items}
        ordered_items: list[dict[str, Any]] = []

        for pos, spec in enumerate(slot_specs):
            item = by_slot.get(spec["slot_index"])
            if item is None and pos < len(res.items):
                item = res.items[pos]

            if item is None:
                fill_res = llm_client.generate_structured(
                    prompt=(
                        f"Seed:{seed}-fill-{spec['slot_index']} | Generate 1 {spec['difficulty']} "
                        f"interview MCQ on {spec['topic']} (slot_index={spec['slot_index']})."
                    ),
                    response_schema=BatchInterviewMCQResponse,
                    model=settings.FAST_MODEL,
                    temperature=0.5,
                    prefer_slot=batch_idx + 1,
                )
                item = fill_res.items[0]

            diff = spec["difficulty"]
            bloom_map = {"easy": "understand", "medium": "apply", "hard": "analyze"}
            bloom = bloom_map[diff]
            max_marks = 1 if diff == "easy" else 2
            raw_options = [
                {"label": "A", "text": item.option_a.strip()},
                {"label": "B", "text": item.option_b.strip()},
                {"label": "C", "text": item.option_c.strip()},
                {"label": "D", "text": item.option_d.strip()},
            ]
            raw_distractors = {
                lbl: {
                    "misconception": item.misconception_if_wrong.strip(),
                    "socratic_hint": item.socratic_hint.strip(),
                }
                for lbl in ["A", "B", "C", "D"]
                if lbl != item.correct_option
            }

            shuffled_options, new_correct, remapped_distractors = self.shuffle_mcq_options(
                options=raw_options,
                correct_option=item.correct_option,
                distractor_map=raw_distractors,
            )

            ordered_items.append(
                {
                    "slot_index": spec["slot_index"],
                    "question_type": "mcq",
                    "question_subtype": spec["style"],
                    "topic": spec["topic"],
                    "difficulty": diff,
                    "bloom_level": bloom,
                    "question_text": item.question_text.strip(),
                    "options": shuffled_options,
                    "correct_option": new_correct,
                    "distractor_map": remapped_distractors,
                    "max_marks": max_marks,
                    "marking_rationale": (
                        f"{max_marks} {'mark' if max_marks == 1 else 'marks'} ({diff.capitalize()} {round_label} problem)."
                    ),
                    "reference_answer": item.explanation.strip(),
                    "key_concepts": [spec["topic"]],
                    "why_this_question": (
                        f"High-frequency {round_label} {diff} question testing {spec['topic']}."
                    ),
                    "source_chunk_ids": [],
                }
            )

        return ordered_items

    def generate_interview_round(
        self,
        student_id: int,
        round_type: InterviewRoundType,
        num_questions: int = 15,
        subjects: list[str] | None = None,
    ) -> dict[str, Any]:
        """Generate fresh non-repeating Aptitude (30/50/20), Technical (diverse styles), or HR interview rounds."""
        with db_session() as conn:
            conn.execute(
                "INSERT OR IGNORE INTO students (id, name) VALUES (?, ?)",
                (student_id, f"Student {student_id}"),
            )

        recent_stems = self._get_recent_question_stems(limit=24)
        seed = secrets.token_hex(4)
        rng = random.Random(seed)

        # ------------------------------------------------------------------
        # HR & Behavioral Round (Voice OR Typed Confidence Coach)
        # ------------------------------------------------------------------
        if round_type == "hr":
            count = min(10, max(3, int(num_questions or 6)))
            chosen_themes = (
                [s.strip() for s in subjects if s.strip()]
                if subjects
                else list(HR_CORE_THEMES)
            )
            rng.shuffle(chosen_themes)
            target_themes = [chosen_themes[i % len(chosen_themes)] for i in range(count)]

            avoid_str = (
                f"Avoid exact phrasing of: {' | '.join(recent_stems[:8])}\n"
                if recent_stems
                else ""
            )
            hr_prompt = (
                f"Seed:{seed}\n{avoid_str}"
                f"Generate {count} realistic HR & behavioral interview questions covering these themes:\n"
                + "\n".join(f"- {t}" for t in target_themes)
                + "\nFor each item provide topic, natural interviewer question_text, concise star_guide "
                "(what Situation-Task-Action-Result points make a strong answer), and 1-sentence coaching_tip."
            )

            hr_llm = llm_client.generate_structured(
                prompt=hr_prompt,
                response_schema=BatchHRQuestionsLLM,
                model=settings.FAST_MODEL,
                system_instruction="Executive behavioral interview coach.",
                temperature=0.5,
            )

            saved_hr: list[dict[str, Any]] = []
            with db_session() as conn:
                for idx, item in enumerate(hr_llm.items[:count]):
                    theme = item.topic.strip() or target_themes[idx % len(target_themes)]
                    q_cur = conn.execute(
                        """
                        INSERT INTO questions (
                            topic, difficulty, bloom_level, question_type, question_text,
                            options_json, correct_option, distractor_map_json,
                            max_marks, marking_rationale,
                            reference_answer, rubric_json, source_chunk_ids
                        )
                        VALUES (?, 'medium', 'evaluate', 'hr', ?, '[]', NULL, '{}', 10, ?, ?, ?, '[]')
                        """,
                        (
                            theme,
                            item.question_text.strip(),
                            "10 marks across Confidence, Communication Clarity, and STAR Structure.",
                            item.star_guide.strip(),
                            json.dumps(["Confidence", "Clarity", "STAR Structure"]),
                        ),
                    )
                    qid = int(q_cur.lastrowid)
                    saved_hr.append(
                        {
                            "question_id": qid,
                            "question_type": "hr",
                            "question_subtype": "hr",
                            "topic": theme,
                            "bloom_level": "evaluate",
                            "difficulty": "medium",
                            "max_marks": 10,
                            "marking_rationale": "10 marks across Confidence, Clarity, and STAR Structure.",
                            "question_text": item.question_text.strip(),
                            "options": [],
                            "reference_answer": item.star_guide.strip(),
                            "key_concepts": ["Situation", "Task", "Action", "Result"],
                            "why_this_question": item.coaching_tip.strip(),
                            "source_chunk_ids": [],
                        }
                    )

            return {
                "round_type": "hr",
                "num_questions": len(saved_hr),
                "difficulty_breakdown": {"easy": 0, "medium": len(saved_hr), "hard": 0},
                "subjects": target_themes,
                "questions": saved_hr,
            }

        # ------------------------------------------------------------------
        # Aptitude (min 15, strict 30/50/20) & Technical (min 15, diverse styles)
        # ------------------------------------------------------------------
        count = min(30, max(15, int(num_questions or 15)))
        split = self.compute_difficulty_split(count)

        if round_type == "aptitude":
            pool_topics = (
                [s.strip() for s in subjects if s.strip()]
                if subjects
                else list(APTITUDE_TOPICS[:8])
            )
            round_label = "Aptitude & Reasoning"
            style_cycle = ["mcq", "mcq", "scenario", "mcq", "fill_blank"]
        else:
            pool_topics = (
                [s.strip() for s in subjects if s.strip()]
                if subjects
                else list(TECHNICAL_SUBJECTS[:8])
            )
            round_label = "Technical Interview"
            style_cycle = ["mcq", "code_output", "scenario", "fill_blank", "mcq"]

        if not pool_topics:
            pool_topics = list(APTITUDE_TOPICS[:8] if round_type == "aptitude" else TECHNICAL_SUBJECTS[:8])

        diff_sequence = (
            ["easy"] * split["easy"]
            + ["medium"] * split["medium"]
            + ["hard"] * split["hard"]
        )
        rotated_topics = list(pool_topics)
        rng.shuffle(rotated_topics)

        slot_specs = []
        for i in range(count):
            t_name = rotated_topics[i % len(rotated_topics)]
            raw_style = style_cycle[i % len(style_cycle)]
            if raw_style == "code_output" and not self._is_code_capable_topic(t_name):
                raw_style = "scenario"
            slot_specs.append(
                {
                    "slot_index": i,
                    "topic": t_name,
                    "difficulty": diff_sequence[i],
                    "style": raw_style,
                }
            )

        batch_size = 5 if count <= 15 else 6
        batches: list[list[dict[str, Any]]] = [
            slot_specs[start : start + batch_size]
            for start in range(0, len(slot_specs), batch_size)
        ]

        with ThreadPoolExecutor(max_workers=min(3, len(batches))) as executor:
            futures = [
                executor.submit(
                    self._run_interview_mcq_batch,
                    b_idx,
                    b_specs,
                    round_label,
                    round_type,
                    seed,
                    recent_stems,
                )
                for b_idx, b_specs in enumerate(batches)
            ]
            draft_batches = [f.result() for f in futures]

        flat_drafts = [item for sub in draft_batches for item in sub]
        flat_drafts.sort(key=lambda x: x["slot_index"])

        saved_questions: list[dict[str, Any]] = []
        with db_session() as conn:
            for draft in flat_drafts:
                q_cur = conn.execute(
                    """
                    INSERT INTO questions (
                        topic, difficulty, bloom_level, question_type, question_text,
                        options_json, correct_option, distractor_map_json,
                        max_marks, marking_rationale,
                        reference_answer, rubric_json, source_chunk_ids
                    )
                    VALUES (?, ?, ?, 'mcq', ?, ?, ?, ?, ?, ?, ?, ?, '[]')
                    """,
                    (
                        draft["topic"],
                        draft["difficulty"],
                        draft["bloom_level"],
                        draft["question_text"],
                        json.dumps(draft["options"]),
                        draft["correct_option"],
                        json.dumps(draft["distractor_map"]),
                        draft["max_marks"],
                        draft["marking_rationale"],
                        draft["reference_answer"],
                        json.dumps(draft["key_concepts"]),
                    ),
                )
                qid = int(q_cur.lastrowid)
                saved_questions.append(
                    {
                        "question_id": qid,
                        "question_type": "mcq",
                        "question_subtype": draft.get("question_subtype", "mcq"),
                        "topic": draft["topic"],
                        "bloom_level": draft["bloom_level"],
                        "difficulty": draft["difficulty"],
                        "max_marks": draft["max_marks"],
                        "marking_rationale": draft["marking_rationale"],
                        "question_text": draft["question_text"],
                        "options": draft["options"],
                        "reference_answer": draft["reference_answer"],
                        "key_concepts": draft["key_concepts"],
                        "why_this_question": draft["why_this_question"],
                        "source_chunk_ids": [],
                    }
                )

        return {
            "round_type": round_type,
            "num_questions": len(saved_questions),
            "difficulty_breakdown": split,
            "subjects": pool_topics,
            "questions": saved_questions,
        }

    def quickstart_topic(
        self,
        student_id: int,
        topic_input: str,
        num_questions: int = 4,
        difficulty_preference: Literal["auto", "easy", "medium", "hard"] = "auto",
        question_format: QuestionFormat = "mixed",
        focus_note: str | None = None,
    ) -> dict[str, Any]:
        """Fast study-guide synthesis + indexing + question generation using FAST_MODEL."""
        cleaned_input = (topic_input or "").strip()
        if not cleaned_input:
            raise ValueError("Please enter at least one topic to study.")

        num_questions = min(15, max(1, int(num_questions)))
        focus_clause = f" Focus:{focus_note.strip()}." if focus_note and focus_note.strip() else ""
        guide_prompt = (
            f"Topic(s): {cleaned_input}.{focus_clause}\n"
            "1. List 1-5 normalized academic sub-topics in detected_topics.\n"
            "2. Write a concise ~480-word Markdown study guide (study_guide_markdown) with '##' headings, "
            "key mechanisms/formulas, and common misconceptions."
        )

        guide_llm = llm_client.generate_structured(
            prompt=guide_prompt,
            response_schema=QuickstartStudyGuideLLM,
            model=settings.FAST_MODEL,
            system_instruction="University curriculum author.",
            temperature=0.25,
        )

        clean_title = guide_llm.title.strip() or cleaned_input
        ingest_res = rag_service.ingest_document(
            filename=clean_title,
            content_type="text/markdown",
            raw_text=guide_llm.study_guide_markdown,
        )
        doc_id = int(ingest_res["document_id"])

        docs = rag_service.list_documents()
        doc_summary = next(
            (d for d in docs if d["id"] == doc_id),
            {
                "id": doc_id,
                "filename": clean_title,
                "content_type": "text/markdown",
                "chunk_count": ingest_res["chunk_count"],
                "topics": ingest_res["topics"],
                "concepts": ingest_res.get("concepts", []),
                "created_at": "just now",
            },
        )

        with db_session() as conn:
            has_prior_mastery = (
                conn.execute(
                    "SELECT 1 FROM mastery_state WHERE student_id = ? LIMIT 1",
                    (student_id,),
                ).fetchone()
                is not None
            )

        selected_mode: Literal["diagnostic", "adaptive"] = (
            "adaptive" if has_prior_mastery else "diagnostic"
        )
        questions = self.generate_questions(
            student_id=student_id,
            doc_id=doc_id,
            topic=None,
            num_questions=num_questions,
            mode=selected_mode,
            difficulty_preference=difficulty_preference,
            question_format=question_format,
        )

        detected = [t.strip() for t in guide_llm.detected_topics if t.strip()]
        if not detected:
            detected = ingest_res["topics"]

        return {
            "document": doc_summary,
            "detected_topics": detected,
            "questions": questions,
        }


question_service = QuestionService()
