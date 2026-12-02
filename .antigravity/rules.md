# Project Rules

- **Stack**: Python 3.11+, FastAPI, Pydantic v2, SQLite, FAISS (`faiss-cpu`), NumPy, `pypdf`, `python-pptx`, `groq`, `sentence-transformers`.
- **LLM & Embeddings**:
  - Use Groq (`from groq import Groq`) with `FAST_MODEL` (`llama-3.1-8b-instant`) for topic tagging, concept extraction, study-guide creation, and fast MCQ generation, and `EVAL_MODEL` (`llama-3.3-70b-versatile`) for descriptive rubric grading and HR confidence coaching, with zero-failure automatic fallback across active fast Groq models (`qwen/qwen3.8-27b`, `openai/gpt-oss-20b`).
  - Use local `sentence-transformers` (`all-MiniLM-L6-v2`, 384 dimensions) for embeddings, RAG, and semantic similarity.
- **Structured Outputs**: Always use Pydantic structured JSON outputs for LLM calls—no regex parsing.
- **Configuration & Integrity**: Load `GROQ_API_KEY` from `.env`. Never hardcode fake/mock evaluation scores in production endpoints.
