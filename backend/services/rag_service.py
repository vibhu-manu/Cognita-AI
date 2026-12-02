from dataclasses import dataclass
import io
import json
import threading
from typing import Any, Literal

import faiss
import numpy as np
from pptx import Presentation
from pydantic import BaseModel, Field
from pypdf import PdfReader

from backend.config import settings
from backend.database import db_session
from backend.services.llm_client import llm_client


class ChunkTopicItem(BaseModel):
    chunk_index: int = Field(description="The exact chunk_index provided in the input")
    topic: str = Field(description="Concise 2-4 word academic topic label")


class BatchTopicResponse(BaseModel):
    items: list[ChunkTopicItem]


class ExtractedConceptItem(BaseModel):
    name: str = Field(description="Concise concept title")
    summary: str = Field(description="Clear 1-2 sentence explanation of the concept")
    key_terms: list[str] = Field(default_factory=list, description="2-5 essential technical terms")
    difficulty: Literal["Foundational", "Intermediate", "Advanced"] = "Foundational"
    source_pages: list[int] = Field(
        default_factory=list,
        description="1-indexed PDF page or PPTX slide numbers where this concept appears",
    )


class ConceptExtractionResponse(BaseModel):
    concepts: list[ExtractedConceptItem] = Field(min_length=1, max_length=10)


@dataclass
class RawChunk:
    chunk_index: int
    page_num: int | None
    text: str


class RAGService:
    """Handles PDF/PPTX/text chunking, batch topic tagging, concept extraction, FAISS indexing, and retrieval."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._index: faiss.IndexFlatIP | None = None

    def init_index(self) -> None:
        """Load existing FAISS IndexFlatIP from disk or create a new one."""
        settings.ensure_data_dirs()
        with self._lock:
            if settings.FAISS_INDEX_PATH.exists():
                loaded = faiss.read_index(str(settings.FAISS_INDEX_PATH))
                if loaded.d == settings.EMBEDDING_DIM:
                    self._index = loaded
                else:
                    self._index = faiss.IndexFlatIP(settings.EMBEDDING_DIM)
            else:
                self._index = faiss.IndexFlatIP(settings.EMBEDDING_DIM)

    def _get_index(self) -> faiss.IndexFlatIP:
        if self._index is None:
            self.init_index()
        assert self._index is not None
        return self._index

    @staticmethod
    def _split_words(text: str, chunk_size: int, overlap: int) -> list[str]:
        words = text.split()
        if not words:
            return []
        if len(words) <= chunk_size:
            return [" ".join(words)]

        chunks: list[str] = []
        step = max(1, chunk_size - overlap)
        for start in range(0, len(words), step):
            segment = words[start : start + chunk_size]
            if not segment:
                break
            chunks.append(" ".join(segment))
            if start + chunk_size >= len(words):
                break
        return chunks

    def _extract_chunks_from_pdf(self, file_bytes: bytes) -> list[RawChunk]:
        reader = PdfReader(io.BytesIO(file_bytes))
        raw_chunks: list[RawChunk] = []
        idx = 0
        for page_num, page in enumerate(reader.pages, start=1):
            page_text = (page.extract_text() or "").strip()
            if not page_text:
                continue
            for segment in self._split_words(
                page_text, settings.CHUNK_SIZE_WORDS, settings.CHUNK_OVERLAP_WORDS
            ):
                raw_chunks.append(RawChunk(chunk_index=idx, page_num=page_num, text=segment))
                idx += 1
        return raw_chunks

    def _extract_chunks_from_pptx(self, file_bytes: bytes) -> list[RawChunk]:
        """Extract titles, bullet points, tables, and speaker notes per slide."""
        prs = Presentation(io.BytesIO(file_bytes))
        raw_chunks: list[RawChunk] = []
        idx = 0

        for slide_num, slide in enumerate(prs.slides, start=1):
            parts: list[str] = []
            seen_blocks: set[str] = set()

            if slide.shapes.title and slide.shapes.title.text:
                title_text = slide.shapes.title.text.strip()
                if title_text:
                    parts.append(f"Slide {slide_num}: {title_text}")
                    seen_blocks.add(title_text)

            for shape in slide.shapes:
                if getattr(shape, "has_text_frame", False):
                    paragraphs = [
                        p.text.strip()
                        for p in shape.text_frame.paragraphs
                        if p.text and p.text.strip()
                    ]
                    block = "\n".join(paragraphs).strip()
                    if block and block not in seen_blocks:
                        parts.append(block)
                        seen_blocks.add(block)

                if getattr(shape, "has_table", False):
                    for row in shape.table.rows:
                        cells = [
                            cell.text.strip()
                            for cell in row.cells
                            if cell.text and cell.text.strip()
                        ]
                        if cells:
                            parts.append(" | ".join(cells))

            if slide.has_notes_slide and slide.notes_slide.notes_text_frame:
                notes_text = (slide.notes_slide.notes_text_frame.text or "").strip()
                if notes_text:
                    parts.append(f"Speaker Notes: {notes_text}")

            slide_text = "\n".join(parts).strip()
            if not slide_text:
                continue

            for segment in self._split_words(
                slide_text, settings.CHUNK_SIZE_WORDS, settings.CHUNK_OVERLAP_WORDS
            ):
                raw_chunks.append(RawChunk(chunk_index=idx, page_num=slide_num, text=segment))
                idx += 1

        return raw_chunks

    def _extract_chunks_from_text(self, text: str) -> list[RawChunk]:
        segments = self._split_words(
            text.strip(), settings.CHUNK_SIZE_WORDS, settings.CHUNK_OVERLAP_WORDS
        )
        return [
            RawChunk(chunk_index=idx, page_num=None, text=segment)
            for idx, segment in enumerate(segments)
        ]

    def _tag_topics_batch(self, raw_chunks: list[RawChunk]) -> dict[int, str]:
        """Auto-tag chunk topics in batches using the fast classifier model."""
        topic_map: dict[int, str] = {}
        batch_size = settings.TAG_BATCH_SIZE

        for start in range(0, len(raw_chunks), batch_size):
            batch = raw_chunks[start : start + batch_size]
            formatted_chunks = "\n\n".join(
                f"[chunk_index={c.chunk_index}]\n{c.text[:1000]}" for c in batch
            )
            prompt = (
                "Assign a concise 2-4 word academic topic label to each text chunk below. "
                "Return an entry for every chunk_index.\n\n"
                f"{formatted_chunks}"
            )
            result = llm_client.generate_structured(
                prompt=prompt,
                response_schema=BatchTopicResponse,
                model=settings.FAST_MODEL,
                system_instruction="Academic curriculum classifier.",
                temperature=0.1,
            )
            for item in result.items:
                cleaned = item.topic.strip()
                if cleaned:
                    topic_map[item.chunk_index] = cleaned

        for c in raw_chunks:
            topic_map.setdefault(c.chunk_index, "General")
        return topic_map

    def _extract_concepts(
        self,
        raw_chunks: list[RawChunk],
        topic_map: dict[int, str],
    ) -> list[dict[str, Any]]:
        """Extract 5-10 structured Key Concepts across the ingested document."""
        sample_step = max(1, len(raw_chunks) // 10)
        sampled = raw_chunks[::sample_step][:10]
        digest = "\n\n".join(
            f"[page_or_slide={c.page_num if c.page_num is not None else 'none'} | "
            f"topic={topic_map.get(c.chunk_index, 'General')}]\n{c.text[:360]}"
            for c in sampled
        )
        target_hint = (
            "Extract 5 to 8 distinct Key Concepts"
            if len(raw_chunks) >= 2
            else "Extract 2 to 4 distinct Key Concepts"
        )
        prompt = (
            f"{target_hint} from the excerpts below with name, 1-sentence summary, "
            "2-4 key_terms, difficulty ('Foundational'|'Intermediate'|'Advanced'), and source_pages.\n\n"
            f"{digest}"
        )
        res = llm_client.generate_structured(
            prompt=prompt,
            response_schema=ConceptExtractionResponse,
            model=settings.FAST_MODEL,
            system_instruction="Academic concept card extractor.",
            temperature=0.2,
        )
        return [item.model_dump() for item in res.concepts]

    def ingest_document(
        self,
        filename: str,
        content_type: str,
        file_bytes: bytes | None = None,
        raw_text: str | None = None,
    ) -> dict[str, Any]:
        """Parse, chunk, topic-tag, extract key concepts, embed, and persist into SQLite and FAISS."""
        lower_name = filename.lower()
        is_pdf = lower_name.endswith(".pdf") or content_type == "application/pdf"
        is_pptx = lower_name.endswith(".pptx") or content_type in {
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            "application/vnd.ms-powerpoint",
        }

        if is_pdf:
            if not file_bytes:
                raise ValueError("PDF file bytes are required for PDF ingestion.")
            raw_chunks = self._extract_chunks_from_pdf(file_bytes)
            effective_type = "application/pdf"
        elif is_pptx:
            if not file_bytes:
                raise ValueError("PPTX file bytes are required for PowerPoint ingestion.")
            raw_chunks = self._extract_chunks_from_pptx(file_bytes)
            effective_type = (
                "application/vnd.openxmlformats-officedocument.presentationml.presentation"
            )
        else:
            text_content = raw_text
            if text_content is None and file_bytes is not None:
                text_content = file_bytes.decode("utf-8", errors="replace")
            if not text_content or not text_content.strip():
                raise ValueError("Document contains no extractable text.")
            raw_chunks = self._extract_chunks_from_text(text_content)
            effective_type = content_type or "text/plain"

        if not raw_chunks:
            raise ValueError("No text chunks could be extracted from the document.")

        topic_map = self._tag_topics_batch(raw_chunks)
        concepts = self._extract_concepts(raw_chunks, topic_map)
        embeddings = llm_client.embed_texts(
            [c.text for c in raw_chunks],
            task_type="RETRIEVAL_DOCUMENT",
        )

        with self._lock:
            index = self._get_index()
            start_faiss_id = int(index.ntotal)
            index.add(np.ascontiguousarray(embeddings, dtype=np.float32))
            faiss.write_index(index, str(settings.FAISS_INDEX_PATH))

        with db_session() as conn:
            cursor = conn.execute(
                """
                INSERT INTO documents (filename, content_type, chunk_count, concepts_json)
                VALUES (?, ?, ?, ?)
                """,
                (filename, effective_type, len(raw_chunks), json.dumps(concepts)),
            )
            document_id = int(cursor.lastrowid)

            rows = [
                (
                    document_id,
                    chunk.chunk_index,
                    start_faiss_id + i,
                    topic_map[chunk.chunk_index],
                    chunk.page_num,
                    chunk.text,
                )
                for i, chunk in enumerate(raw_chunks)
            ]
            conn.executemany(
                """
                INSERT INTO chunks (document_id, chunk_index, faiss_id, topic, page_num, text)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                rows,
            )

        topics = sorted(set(topic_map.values()))
        return {
            "document_id": document_id,
            "filename": filename,
            "chunk_count": len(raw_chunks),
            "topics": topics,
            "concepts": concepts,
        }

    def list_documents(self) -> list[dict[str, Any]]:
        """List all ingested documents with their auto-tagged topics and extracted concepts."""
        with db_session() as conn:
            docs = conn.execute(
                """
                SELECT id, filename, content_type, chunk_count, concepts_json, created_at
                FROM documents
                ORDER BY id DESC
                """
            ).fetchall()

            results: list[dict[str, Any]] = []
            for doc in docs:
                topic_rows = conn.execute(
                    "SELECT DISTINCT topic FROM chunks WHERE document_id = ? ORDER BY topic",
                    (doc["id"],),
                ).fetchall()
                try:
                    concepts = json.loads(doc["concepts_json"] or "[]")
                except Exception:
                    concepts = []
                results.append(
                    {
                        "id": doc["id"],
                        "filename": doc["filename"],
                        "content_type": doc["content_type"],
                        "chunk_count": doc["chunk_count"],
                        "topics": [r["topic"] for r in topic_rows],
                        "concepts": concepts,
                        "created_at": doc["created_at"],
                    }
                )
            return results

    def retrieve(
        self,
        query: str,
        top_k: int = 5,
        topic: str | None = None,
    ) -> list[dict[str, Any]]:
        """Retrieve top-k chunks by cosine similarity from FAISS + SQLite."""
        index = self._get_index()
        if index.ntotal == 0:
            return []

        query_vec = llm_client.embed_texts([query], task_type="RETRIEVAL_QUERY")
        search_k = min(
            int(index.ntotal),
            max(top_k * 5, 25) if topic else top_k,
        )

        with self._lock:
            scores, faiss_ids = index.search(
                np.ascontiguousarray(query_vec, dtype=np.float32), search_k
            )

        id_score_pairs = [
            (int(fid), float(score))
            for fid, score in zip(faiss_ids[0], scores[0])
            if fid != -1
        ]
        if not id_score_pairs:
            return []

        ordered_ids = [fid for fid, _ in id_score_pairs]
        score_by_fid = {fid: score for fid, score in id_score_pairs}
        placeholders = ",".join("?" for _ in ordered_ids)

        with db_session() as conn:
            rows = conn.execute(
                f"""
                SELECT c.id AS chunk_id, c.document_id, d.filename, c.chunk_index,
                       c.faiss_id, c.topic, c.page_num, c.text
                FROM chunks c
                JOIN documents d ON d.id = c.document_id
                WHERE c.faiss_id IN ({placeholders})
                """,
                ordered_ids,
            ).fetchall()

        row_by_fid = {int(r["faiss_id"]): r for r in rows}
        results: list[dict[str, Any]] = []
        topic_filter = topic.strip().lower() if topic else None

        for fid in ordered_ids:
            row = row_by_fid.get(fid)
            if row is None:
                continue
            if topic_filter and row["topic"].strip().lower() != topic_filter:
                continue
            results.append(
                {
                    "chunk_id": row["chunk_id"],
                    "document_id": row["document_id"],
                    "filename": row["filename"],
                    "chunk_index": row["chunk_index"],
                    "page_num": row["page_num"],
                    "topic": row["topic"],
                    "text": row["text"],
                    "score": round(score_by_fid[fid], 6),
                }
            )
            if len(results) >= top_k:
                break

        return results


rag_service = RAGService()
