# Cognita — AI-Based Personalized Learning & Assessment System

**Cognita** is an NLP-powered personalized learning and assessment platform that analyzes student answers, diagnoses conceptual misconceptions, tracks per-topic mastery, and generates adaptive practice for both **Interview Preparation** and **University Final Exams & Internals**.

## Key NLP Techniques Implemented

| NLP Technique | Implementation | Purpose |
| :--- | :--- | :--- |
| **Retrieval-Augmented Generation (RAG)** | `sentence-transformers/all-MiniLM-L6-v2` (384-dim) + FAISS `IndexFlatIP` + SQLite | Indexes uploaded `.pdf`, `.pptx`, `.txt`, and `.md` course materials and grounds questions & feedback with exact chunk/page citations. |
| **Semantic Similarity** | L2-normalized dense embeddings + exact cosine similarity | Measures conceptual alignment (`0–100%`) between student responses, reference answers, and source passages. |
| **Text Classification** | Structured JSON classification (`llama-3.1-8b-instant` + Pydantic v2) | Classifies responses into diagnostic error categories (`correct`, `partial_understanding`, `conceptual_misconception`, `factual_error`, `vague_or_off_topic`) and Bloom's Taxonomy levels. |
| **Automated Answer Evaluation** | Hybrid scoring (`25%` cosine similarity + `75%` rubric grading via `llama-3.3-70b-versatile`) | Evaluates conceptual accuracy, completeness, and reasoning clarity, assigns half-mark precision scores, and generates Socratic hints + grounded explanations. |
| **Adaptive Question Generation** | Closed-loop mastery state (EMA tracking) + structured generation | Targets each learner's weakest topics and recurring misconceptions with randomized MCQs, descriptive, scenario, fill-in-the-blank, and code-output questions. |

## Core Features

- **Email + 6-Digit OTP Authentication** with persistent sessions and isolated per-student mastery profiles.
- **Domain A — Interview Preparation:**
  - *Aptitude & Reasoning* (15+ fresh non-repeating questions with balanced difficulty calibration)
  - *Technical Round* (15+ MCQs across DSA, OS, Java, ML, AI, NLP, CN, SQL, and DBMS)
  - *HR & Behavioral Round* (Optional Voice Mic via Web Speech API or Text Mode with Confidence, Clarity, STAR structure, and motivational coaching)
- **Domain B — Final Exam & Internals Studio:**
  - Drag-and-drop **PDF / PPTX / Notes** ingestion with **Automatic Concept Extraction**
  - Multi-branch syllabus explorer (CSE & AI/NLP, ECE/EEE, Mechanical/Civil, Math/DS, Sciences/Business) + **AI Suggest Topics**
  - End-of-test batch evaluation with **AI-assigned marks** and full Final Assessment Report
- **Progress & Mastery Analytics:** Topic mastery chart, knowledge gap detection, recurring misconceptions, and downloadable study report.

## Tech Stack

- **Backend:** Python 3.11+, FastAPI, Pydantic v2, SQLite, FAISS (`faiss-cpu`), `sentence-transformers`, `pypdf`, `python-pptx`, Groq API (`llama-3.1-8b-instant` & `llama-3.3-70b-versatile`)
- **Frontend:** React, Vite, Tailwind CSS, Framer Motion, Recharts, Lucide Icons

## Local Setup

```bash
# 1. Configure environment
cp .env.example .env
# Add your free GROQ_API_KEY in .env

# 2. Install & run Backend
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
.venv/bin/uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload

# 3. Install & run Frontend (in a second terminal)
npm --prefix frontend install
npm --prefix frontend run dev

