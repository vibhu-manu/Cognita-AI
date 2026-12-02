import sqlite3
from contextlib import contextmanager
from typing import Iterator

from backend.config import settings


def get_connection() -> sqlite3.Connection:
    """Create a SQLite connection with row factory and foreign keys enabled."""
    settings.ensure_data_dirs()
    conn = sqlite3.connect(str(settings.DATABASE_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


@contextmanager
def db_session() -> Iterator[sqlite3.Connection]:
    """Context manager for transactional SQLite operations."""
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _ensure_column(conn: sqlite3.Connection, table: str, column: str, definition: str) -> None:
    """Safely add a column via ALTER TABLE if it does not already exist."""
    existing_cols = {
        row["name"] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()
    }
    if column not in existing_cols:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")


def _run_safe_migrations(conn: sqlite3.Connection) -> None:
    """Apply non-destructive schema migrations for existing SQLite databases."""
    _ensure_column(conn, "documents", "concepts_json", "TEXT NOT NULL DEFAULT '[]'")
    _ensure_column(conn, "questions", "question_type", "TEXT NOT NULL DEFAULT 'descriptive'")
    _ensure_column(conn, "questions", "options_json", "TEXT NOT NULL DEFAULT '[]'")
    _ensure_column(conn, "questions", "correct_option", "TEXT")
    _ensure_column(conn, "questions", "distractor_map_json", "TEXT NOT NULL DEFAULT '{}'")
    _ensure_column(conn, "questions", "max_marks", "INTEGER NOT NULL DEFAULT 5")
    _ensure_column(conn, "questions", "marking_rationale", "TEXT NOT NULL DEFAULT ''")
    _ensure_column(conn, "attempts", "marks_awarded", "REAL NOT NULL DEFAULT 0.0")
    _ensure_column(conn, "attempts", "max_marks", "INTEGER NOT NULL DEFAULT 5")

    # Backfill legacy attempts that predate marks_awarded if score > 0
    conn.execute(
        """
        UPDATE attempts
        SET marks_awarded = ROUND(((score / 100.0) * max_marks) * 2.0) / 2.0
        WHERE marks_awarded = 0.0 AND score > 0.0
        """
    )


def init_db() -> None:
    """Initialize all required SQLite tables and apply safe column migrations."""
    with db_session() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS documents (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                filename TEXT NOT NULL,
                content_type TEXT NOT NULL,
                chunk_count INTEGER NOT NULL DEFAULT 0,
                concepts_json TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS chunks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                document_id INTEGER NOT NULL,
                chunk_index INTEGER NOT NULL,
                faiss_id INTEGER NOT NULL UNIQUE,
                topic TEXT NOT NULL,
                page_num INTEGER,
                text TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS students (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                full_name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                is_verified INTEGER NOT NULL DEFAULT 0,
                student_id INTEGER NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS otp_codes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT NOT NULL,
                code TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                used INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS mastery_state (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                topic TEXT NOT NULL,
                mastery_score REAL NOT NULL DEFAULT 0.0,
                attempts_count INTEGER NOT NULL DEFAULT 0,
                common_misconceptions_json TEXT NOT NULL DEFAULT '[]',
                updated_at TEXT NOT NULL DEFAULT (datetime('now')),
                UNIQUE(student_id, topic),
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS questions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                topic TEXT NOT NULL,
                difficulty TEXT NOT NULL,
                bloom_level TEXT NOT NULL,
                question_type TEXT NOT NULL DEFAULT 'descriptive',
                question_text TEXT NOT NULL,
                options_json TEXT NOT NULL DEFAULT '[]',
                correct_option TEXT,
                distractor_map_json TEXT NOT NULL DEFAULT '{}',
                max_marks INTEGER NOT NULL DEFAULT 5,
                marking_rationale TEXT NOT NULL DEFAULT '',
                reference_answer TEXT NOT NULL,
                rubric_json TEXT NOT NULL,
                source_chunk_ids TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS attempts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                question_id INTEGER NOT NULL,
                answer_text TEXT NOT NULL,
                score REAL NOT NULL,
                marks_awarded REAL NOT NULL DEFAULT 0.0,
                max_marks INTEGER NOT NULL DEFAULT 5,
                semantic_similarity REAL,
                error_type TEXT,
                bloom_level TEXT,
                feedback_json TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
                FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_chunks_document_id ON chunks(document_id);
            CREATE INDEX IF NOT EXISTS idx_chunks_topic ON chunks(topic);
            CREATE INDEX IF NOT EXISTS idx_chunks_faiss_id ON chunks(faiss_id);
            CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
            CREATE INDEX IF NOT EXISTS idx_otp_email_used ON otp_codes(email, used);
            CREATE INDEX IF NOT EXISTS idx_mastery_student_topic ON mastery_state(student_id, topic);
            CREATE INDEX IF NOT EXISTS idx_attempts_student_id ON attempts(student_id);
            """
        )
        _run_safe_migrations(conn)
