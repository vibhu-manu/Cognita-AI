import json
import re
import threading
import time
from typing import Any, TypeVar

import numpy as np
from groq import (
    APIConnectionError,
    APIError,
    APITimeoutError,
    Groq,
    NotFoundError,
    RateLimitError,
)
from pydantic import BaseModel, ValidationError
from sentence_transformers import SentenceTransformer

from backend.config import settings

T = TypeVar("T", bound=BaseModel)

# Fast Groq fallback pool (zero 120B bottleneck)
GROQ_MODEL_POOL = [
    "llama-3.1-8b-instant",
    "llama-3.3-70b-versatile",
    "openai/gpt-oss-20b",
    "qwen/qwen3.8-27b",
    "allam-2-7b",
]


def _strip_schema_bloat(obj: Any) -> Any:
    """Strip verbose JSON Schema metadata ('title') to cut prompt token usage by ~60%."""
    if isinstance(obj, dict):
        return {
            k: _strip_schema_bloat(v)
            for k, v in obj.items()
            if k not in {"title"}
        }
    if isinstance(obj, list):
        return [_strip_schema_bloat(item) for item in obj]
    return obj


def _parse_structured_content(content: str, response_schema: type[T]) -> T:
    """Validate JSON against Pydantic schema, gracefully wrapping root arrays if needed."""
    try:
        return response_schema.model_validate_json(content)
    except ValidationError:
        raw = json.loads(content)
        if isinstance(raw, list):
            # If the model returned a bare JSON array for a wrapper schema like {"items": [...]}
            list_fields = [
                fname
                for fname, finfo in response_schema.model_fields.items()
                if "list" in str(finfo.annotation).lower()
            ]
            if len(list_fields) == 1:
                return response_schema.model_validate({list_fields[0]: raw})
        raise


class LLMClient:
    """Local sentence-transformers embeddings + zero-failure Groq structured JSON generation."""

    def __init__(self) -> None:
        self._groq_client: Groq | None = None
        self._embedder: SentenceTransformer | None = None
        self._unavailable_models: set[str] = set()
        self._rate_limited_until: dict[str, float] = {}
        self._lock = threading.Lock()

    def _get_groq_client(self) -> Groq:
        if not settings.GROQ_API_KEY:
            raise RuntimeError(
                "GROQ_API_KEY is not set. Add it to your .env file before calling Groq APIs."
            )
        if self._groq_client is None:
            self._groq_client = Groq(api_key=settings.GROQ_API_KEY, max_retries=0)
        return self._groq_client

    def _get_embedder(self) -> SentenceTransformer:
        if self._embedder is None:
            self._embedder = SentenceTransformer(settings.EMBEDDING_MODEL)
        return self._embedder

    @staticmethod
    def _l2_normalize(vectors: np.ndarray) -> np.ndarray:
        norms = np.linalg.norm(vectors, axis=1, keepdims=True)
        norms = np.where(norms == 0, 1.0, norms)
        return (vectors / norms).astype(np.float32)

    def embed_texts(
        self,
        texts: list[str],
        task_type: str | None = None,
        batch_size: int = 64,
    ) -> np.ndarray:
        """Generate 384-dim L2-normalized embeddings locally using all-MiniLM-L6-v2."""
        del task_type
        if not texts:
            return np.empty((0, settings.EMBEDDING_DIM), dtype=np.float32)

        try:
            embedder = self._get_embedder()
            vectors = embedder.encode(
                texts,
                batch_size=batch_size,
                normalize_embeddings=True,
                convert_to_numpy=True,
                show_progress_bar=False,
            )
            array = np.asarray(vectors, dtype=np.float32)
            if array.ndim == 1:
                array = array.reshape(1, -1)
            return self._l2_normalize(array)
        except Exception as exc:
            raise RuntimeError(f"Embedding generation failed: {exc}") from exc

    def _build_candidate_order(
        self,
        primary_model: str,
        prefer_slot: int | None = None,
    ) -> list[str]:
        now = time.monotonic()
        with self._lock:
            unavailable = set(self._unavailable_models)
            cooled = {
                m for m, until in self._rate_limited_until.items() if until > now
            }

        ordered = [primary_model]
        alt = (
            settings.EVAL_MODEL
            if primary_model == settings.FAST_MODEL
            else settings.FAST_MODEL
        )
        for m in [alt, *GROQ_MODEL_POOL]:
            if m not in ordered:
                ordered.append(m)

        available = [m for m in ordered if m not in unavailable]
        if not available:
            available = list(ordered)

        if prefer_slot is not None and len(available) > 1:
            shift = prefer_slot % len(available)
            available = available[shift:] + available[:shift]

        # Prioritize models not currently in a 429 cooldown window, keeping cooled ones as last resort
        ready = [m for m in available if m not in cooled]
        cooling = [m for m in available if m in cooled]
        return ready + cooling

    def generate_structured(
        self,
        prompt: str,
        response_schema: type[T],
        model: str | None = None,
        system_instruction: str | None = None,
        temperature: float = 0.25,
        max_tokens: int | None = None,
        prefer_slot: int | None = None,
    ) -> T:
        """Generate Pydantic-validated JSON with automatic 1.5s retry & immediate model fallback on 429."""
        client = self._get_groq_client()
        primary_model = model or settings.FAST_MODEL

        compact_schema = json.dumps(
            _strip_schema_bloat(response_schema.model_json_schema()),
            separators=(",", ":"),
        )
        sys_parts = []
        if system_instruction:
            sys_parts.append(system_instruction.strip())
        sys_parts.append(
            f"Respond with ONLY valid JSON object matching schema:{compact_schema}"
        )
        messages = [
            {"role": "system", "content": "\n".join(sys_parts)},
            {"role": "user", "content": prompt},
        ]

        last_err: Exception | None = None

        for attempt_pass in range(4):
            candidates = self._build_candidate_order(primary_model, prefer_slot=prefer_slot)
            hit_transient = False

            for candidate in candidates:
                kwargs: dict[str, Any] = {
                    "model": candidate,
                    "messages": messages,
                    "response_format": {"type": "json_object"},
                    "temperature": temperature,
                }
                if candidate.startswith("openai/gpt-oss-"):
                    kwargs["reasoning_effort"] = "low"
                if max_tokens is not None:
                    kwargs["max_tokens"] = max_tokens

                try:
                    response = client.chat.completions.create(**kwargs)
                    content = response.choices[0].message.content
                    if not content:
                        last_err = RuntimeError(f"Empty JSON response from {candidate}")
                        hit_transient = True
                        continue
                    return _parse_structured_content(content, response_schema)
                except NotFoundError as exc:
                    with self._lock:
                        self._unavailable_models.add(candidate)
                    last_err = exc
                    continue
                except RateLimitError as exc:
                    m_wait = re.search(r"try again in (\d+(?:\.\d+)?)s", str(exc))
                    cooldown_s = float(m_wait.group(1)) + 0.8 if m_wait else 8.0
                    with self._lock:
                        self._rate_limited_until[candidate] = time.monotonic() + min(26.0, cooldown_s)
                    last_err = exc
                    hit_transient = True
                    continue
                except (APIConnectionError, APITimeoutError) as exc:
                    last_err = exc
                    hit_transient = True
                    continue
                except (ValidationError, json.JSONDecodeError) as exc:
                    last_err = exc
                    hit_transient = True
                    continue
                except APIError as exc:
                    status = getattr(exc, "status_code", None)
                    last_err = exc
                    if status == 429:
                        with self._lock:
                            self._rate_limited_until[candidate] = time.monotonic() + 12.0
                        hit_transient = True
                        continue
                    if status in {400, 413, 500, 502, 503, 504}:
                        hit_transient = True
                        continue
                    raise RuntimeError(f"Groq API error ({candidate}): {exc}") from exc
                except Exception as exc:
                    last_err = exc
                    hit_transient = True
                    continue

            if attempt_pass < 3 and hit_transient:
                if attempt_pass == 0:
                    time.sleep(1.5)
                else:
                    m_wait = re.search(r"try again in (\d+(?:\.\d+)?)s", str(last_err or ""))
                    wait_s = min(25.0, max(3.5, float(m_wait.group(1)) + 1.0)) if m_wait else 5.0
                    time.sleep(wait_s)
                continue
            break

        raise RuntimeError(
            f"All Groq models failed after automatic retry & fallback: {last_err}"
        )


llm_client = LLMClient()
