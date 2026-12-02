from pathlib import Path
import os
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


class Settings:
    """Application settings loaded from environment variables."""

    GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")

    # Auth & Optional Free Gmail SMTP
    AUTH_SECRET_KEY: str = os.getenv(
        "AUTH_SECRET_KEY", "cognita-hmac-sha256-session-secret-key-v1"
    )
    SESSION_TTL_SECONDS: int = 7 * 24 * 60 * 60  # 7 days
    OTP_TTL_MINUTES: int = 10

    SMTP_HOST: str = os.getenv("SMTP_HOST", "smtp.gmail.com")
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_EMAIL: str = os.getenv("SMTP_EMAIL", "")
    SMTP_APP_PASSWORD: str = os.getenv("SMTP_APP_PASSWORD", "")

    # Models (fast Groq configuration + automatic cross-model fallback)
    EMBEDDING_MODEL: str = "all-MiniLM-L6-v2"
    FAST_MODEL: str = os.getenv("FAST_MODEL", "llama-3.1-8b-instant")
    EVAL_MODEL: str = os.getenv("EVAL_MODEL", "llama-3.3-70b-versatile")

    # Backwards-compatible aliases
    FAST_CLASSIFIER_MODEL: str = FAST_MODEL
    REASONING_MODEL: str = EVAL_MODEL

    # Embedding & RAG parameters
    EMBEDDING_DIM: int = 384
    CHUNK_SIZE_WORDS: int = 250
    CHUNK_OVERLAP_WORDS: int = 40
    TAG_BATCH_SIZE: int = 10

    # Storage paths
    DATABASE_PATH: Path = Path(
        os.getenv("DATABASE_PATH", str(BASE_DIR / "data" / "app.db"))
    )
    FAISS_INDEX_PATH: Path = Path(
        os.getenv("FAISS_INDEX_PATH", str(BASE_DIR / "data" / "faiss.index"))
    )

    def ensure_data_dirs(self) -> None:
        self.DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
        self.FAISS_INDEX_PATH.parent.mkdir(parents=True, exist_ok=True)


settings = Settings()
