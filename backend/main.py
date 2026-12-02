from contextlib import asynccontextmanager
from typing import Any, Literal

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from backend.config import settings
from backend.database import init_db
from backend.services.auth_service import auth_service
from backend.services.evaluator_service import evaluator_service
from backend.services.question_service import QuestionFormat, question_service
from backend.services.rag_service import rag_service


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings.ensure_data_dirs()
    init_db()
    rag_service.init_index()
    yield


app = FastAPI(
    title="Cognita — Personalized Learning & Assessment API",
    version="1.4.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(_: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=500,
        content={"detail": f"Internal server error: {exc}"},
    )


# ---------------------------------------------------------------------------
# Authentication & Session Endpoints
# ---------------------------------------------------------------------------


class SignupRequest(BaseModel):
    full_name: str = Field(min_length=2)
    email: str = Field(min_length=3)
    password: str = Field(min_length=6)


class VerifyOtpRequest(BaseModel):
    email: str = Field(min_length=3)
    code: str = Field(min_length=6, max_length=6)


class ResendOtpRequest(BaseModel):
    email: str = Field(min_length=3)


class LoginRequest(BaseModel):
    email: str = Field(min_length=3)
    password: str = Field(min_length=1)


@app.post("/api/auth/signup")
def auth_signup(payload: SignupRequest) -> dict:
    try:
        return auth_service.signup(
            full_name=payload.full_name,
            email=payload.email,
            password=payload.password,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/auth/verify-otp")
def auth_verify_otp(payload: VerifyOtpRequest) -> dict:
    try:
        return auth_service.verify_otp(email=payload.email, code=payload.code)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/auth/resend-otp")
def auth_resend_otp(payload: ResendOtpRequest) -> dict:
    try:
        return auth_service.resend_otp(email=payload.email)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/auth/login")
def auth_login(payload: LoginRequest) -> dict:
    try:
        return auth_service.login(email=payload.email, password=payload.password)
    except PermissionError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/auth/me")
def auth_me(authorization: str | None = Header(default=None)) -> dict:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing Bearer authentication token.")
    token = authorization.split(" ", 1)[1].strip()
    try:
        user = auth_service.get_user_from_token(token)
        return {"user": user}
    except PermissionError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc


# ---------------------------------------------------------------------------
# RAG Knowledge Base Endpoints (PDF / PPTX / TXT / MD + Auto Concepts)
# ---------------------------------------------------------------------------


class RetrieveRequest(BaseModel):
    query: str = Field(min_length=1)
    top_k: int = Field(default=5, ge=1, le=50)
    topic: str | None = None


class RetrievedChunk(BaseModel):
    chunk_id: int
    document_id: int
    filename: str
    chunk_index: int
    page_num: int | None
    topic: str
    text: str
    score: float


class RetrieveResponse(BaseModel):
    query: str
    results: list[RetrievedChunk]


class ConceptSummary(BaseModel):
    name: str
    summary: str
    key_terms: list[str] = Field(default_factory=list)
    difficulty: str = "Foundational"
    source_pages: list[int] = Field(default_factory=list)


class IngestResponse(BaseModel):
    document_id: int
    filename: str
    chunk_count: int
    topics: list[str]
    concepts: list[ConceptSummary] = Field(default_factory=list)


class DocumentSummary(BaseModel):
    id: int
    filename: str
    content_type: str
    chunk_count: int
    topics: list[str]
    concepts: list[ConceptSummary] = Field(default_factory=list)
    created_at: str


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/ingest", response_model=IngestResponse)
async def ingest_document(request: Request) -> IngestResponse:
    """Accepts JSON ({title, text}) or multipart/form-data (.pdf, .pptx, .txt, .md, or raw_text)."""
    content_type_header = (request.headers.get("content-type") or "").lower()

    uploaded_file: Any = None
    raw_text: str | None = None
    title: str | None = None

    try:
        if "application/json" in content_type_header:
            body = await request.json()
            if not isinstance(body, dict):
                raise ValueError("JSON body must be an object with 'title' and 'text'.")
            title = body.get("title")
            raw_text = body.get("text") if body.get("text") is not None else body.get("raw_text")
        else:
            form = await request.form()
            maybe_file = form.get("file")
            if maybe_file is not None and hasattr(maybe_file, "read"):
                uploaded_file = maybe_file
            title_val = form.get("title")
            title = str(title_val) if title_val is not None else None
            text_val = form.get("text") if form.get("text") is not None else form.get("raw_text")
            raw_text = str(text_val) if text_val is not None else None
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=400, detail=f"Failed to parse ingest payload: {exc}"
        ) from exc

    if uploaded_file is None and (raw_text is None or not raw_text.strip()):
        raise HTTPException(
            status_code=400,
            detail="Provide either an uploaded file (.pdf, .pptx, .txt, .md) or non-empty text.",
        )

    try:
        if uploaded_file is not None:
            file_bytes = await uploaded_file.read()
            filename = getattr(uploaded_file, "filename", None) or title or "uploaded_document"
            mime_type = getattr(uploaded_file, "content_type", None) or "application/octet-stream"
            result = rag_service.ingest_document(
                filename=filename,
                content_type=mime_type,
                file_bytes=file_bytes,
            )
        else:
            filename = (title or "pasted_notes").strip() or "pasted_notes"
            result = rag_service.ingest_document(
                filename=filename,
                content_type="text/plain",
                raw_text=raw_text,
            )
        return IngestResponse(**result)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail=f"Document ingestion failed: {exc}"
        ) from exc


@app.get("/api/documents", response_model=list[DocumentSummary])
def list_documents() -> list[DocumentSummary]:
    docs = rag_service.list_documents()
    return [DocumentSummary(**doc) for doc in docs]


@app.post("/api/retrieve", response_model=RetrieveResponse)
def retrieve_chunks(payload: RetrieveRequest) -> RetrieveResponse:
    try:
        results = rag_service.retrieve(
            query=payload.query,
            top_k=payload.top_k,
            topic=payload.topic,
        )
        return RetrieveResponse(
            query=payload.query,
            results=[RetrievedChunk(**item) for item in results],
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Retrieval failed: {exc}") from exc


# ---------------------------------------------------------------------------
# Single & End-of-Test Batch Evaluation, Students & Reset
# ---------------------------------------------------------------------------


class EvaluateRequest(BaseModel):
    student_id: int = Field(ge=1)
    question_id: int | None = Field(default=None, ge=1)
    selected_option: str | None = None
    student_answer: str | None = None
    question_text: str | None = None
    topic: str | None = None
    reference_answer: str | None = None
    bloom_level: str | None = None
    question_type: str | None = None


@app.post("/api/evaluate")
def evaluate_answer(payload: EvaluateRequest) -> dict:
    try:
        return evaluator_service.evaluate(
            student_id=payload.student_id,
            question_id=payload.question_id,
            selected_option=payload.selected_option,
            student_answer=payload.student_answer,
            question_text=payload.question_text,
            topic=payload.topic,
            reference_answer=payload.reference_answer,
            bloom_level=payload.bloom_level,
            question_type_override=payload.question_type,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Evaluation failed: {exc}") from exc


class BatchSubmissionItem(BaseModel):
    question_id: int | None = Field(default=None, ge=1)
    question_type: str | None = None
    selected_option: str | None = None
    student_answer: str | None = None
    transcript: str | None = None
    input_mode: Literal["voice", "text"] = "voice"
    wpm: float = Field(default=0.0, ge=0.0)
    filler_count: int = Field(default=0, ge=0)
    duration_seconds: float = Field(default=0.0, ge=0.0)
    question_text: str | None = None
    topic: str | None = None
    reference_answer: str | None = None
    bloom_level: str | None = None


class BatchEvaluateRequest(BaseModel):
    student_id: int = Field(ge=1)
    submissions: list[BatchSubmissionItem] = Field(min_length=1)


@app.post("/api/evaluate/batch")
def evaluate_batch_answers(payload: BatchEvaluateRequest) -> dict:
    try:
        return evaluator_service.evaluate_batch(
            student_id=payload.student_id,
            submissions=[item.model_dump() for item in payload.submissions],
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Batch evaluation failed: {exc}") from exc


class CreateStudentRequest(BaseModel):
    name: str = Field(min_length=1)


@app.get("/api/students")
def list_students() -> list[dict]:
    return question_service.list_students()


@app.post("/api/students")
def create_student(payload: CreateStudentRequest) -> dict:
    try:
        return question_service.create_student(name=payload.name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/students/{student_id}/profile")
def get_student_profile(student_id: int) -> dict:
    try:
        return question_service.get_student_profile(student_id=student_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/students/{student_id}/reset")
def reset_student_progress(student_id: int) -> dict:
    try:
        return question_service.reset_student_progress(student_id=student_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


# ---------------------------------------------------------------------------
# Diverse Question Generation, Topic Quickstart & AI Topic Suggestions
# ---------------------------------------------------------------------------


class GenerateQuestionsRequest(BaseModel):
    student_id: int = Field(ge=1)
    doc_id: int = Field(ge=1)
    topic: str | None = None
    num_questions: int = Field(default=4, ge=1, le=15)
    mode: Literal["diagnostic", "adaptive"] = "adaptive"
    difficulty_preference: Literal["auto", "easy", "medium", "hard"] = "auto"
    question_format: QuestionFormat = "mixed"


@app.post("/api/questions/generate")
def generate_questions(payload: GenerateQuestionsRequest) -> dict:
    try:
        questions = question_service.generate_questions(
            student_id=payload.student_id,
            doc_id=payload.doc_id,
            topic=payload.topic,
            num_questions=payload.num_questions,
            mode=payload.mode,
            difficulty_preference=payload.difficulty_preference,
            question_format=payload.question_format,
        )
        return {
            "student_id": payload.student_id,
            "doc_id": payload.doc_id,
            "mode": payload.mode,
            "question_format": payload.question_format,
            "questions": questions,
        }
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail=f"Question generation failed: {exc}"
        ) from exc


class TopicSuggestRequest(BaseModel):
    subject: str = Field(min_length=2)


@app.post("/api/topics/suggest")
def suggest_topics(payload: TopicSuggestRequest) -> dict:
    try:
        return question_service.suggest_topics(subject_input=payload.subject)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail=f"Topic suggestion failed: {exc}"
        ) from exc


class TopicQuickstartRequest(BaseModel):
    student_id: int = Field(ge=1)
    topic_input: str = Field(min_length=2)
    num_questions: int = Field(default=4, ge=1, le=15)
    difficulty_preference: Literal["auto", "easy", "medium", "hard"] = "auto"
    question_format: QuestionFormat = "mixed"
    focus_note: str | None = None


@app.post("/api/topics/quickstart")
def quickstart_topic(payload: TopicQuickstartRequest) -> dict:
    try:
        return question_service.quickstart_topic(
            student_id=payload.student_id,
            topic_input=payload.topic_input,
            num_questions=payload.num_questions,
            difficulty_preference=payload.difficulty_preference,
            question_format=payload.question_format,
            focus_note=payload.focus_note,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail=f"Topic quickstart failed: {exc}"
        ) from exc


# ---------------------------------------------------------------------------
# Interview Preparation Endpoints (Aptitude, Technical & HR Voice/Text Coach)
# ---------------------------------------------------------------------------


class InterviewGenerateRequest(BaseModel):
    student_id: int = Field(ge=1)
    round_type: Literal["aptitude", "technical", "hr"] = "aptitude"
    num_questions: int = Field(default=15, ge=3, le=30)
    subjects: list[str] | None = None


@app.post("/api/interview/generate")
def generate_interview_round(payload: InterviewGenerateRequest) -> dict:
    try:
        return question_service.generate_interview_round(
            student_id=payload.student_id,
            round_type=payload.round_type,
            num_questions=payload.num_questions,
            subjects=payload.subjects,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail=f"Interview generation failed: {exc}"
        ) from exc


class HREvaluateRequest(BaseModel):
    student_id: int = Field(ge=1)
    question_id: int | None = Field(default=None, ge=1)
    question_text: str | None = None
    topic: str = "HR & Behavioral Interview"
    transcript: str = Field(min_length=1)
    input_mode: Literal["voice", "text"] = "voice"
    wpm: float = Field(default=0.0, ge=0.0)
    filler_count: int = Field(default=0, ge=0)
    duration_seconds: float = Field(default=0.0, ge=0.0)


@app.post("/api/interview/hr-evaluate")
def evaluate_hr_interview(payload: HREvaluateRequest) -> dict:
    try:
        return evaluator_service.evaluate_hr_answer(
            student_id=payload.student_id,
            question_id=payload.question_id,
            question_text=payload.question_text,
            topic=payload.topic,
            transcript=payload.transcript,
            input_mode=payload.input_mode,
            wpm=payload.wpm,
            filler_count=payload.filler_count,
            duration_seconds=payload.duration_seconds,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail=f"HR interview evaluation failed: {exc}"
        ) from exc
