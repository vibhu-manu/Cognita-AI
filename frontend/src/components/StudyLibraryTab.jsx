import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  UploadCloud,
  FileText,
  Presentation,
  ChevronDown,
  ChevronUp,
  Search,
  ArrowRight,
  Loader2,
  CheckCircle2,
  BookOpen,
  Clock,
  Tag,
  Layers,
  RefreshCw,
} from 'lucide-react';
import { api, STARTER_LESSONS } from '../api';
import QuickstartTopicBar from './QuickstartTopicBar';

const CONCEPT_DIFF_STYLE = {
  Foundational: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]',
  Intermediate: 'border-[#DBEAFE] bg-[#EFF6FF] text-[#1D4ED8]',
  Advanced: 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]',
};

export default function StudyLibraryTab({
  documents,
  activeStudentId,
  onDocumentsChanged,
  onStartQuizForDoc,
  onQuizConcept,
  onQuickstartSessionReady,
  autoLoadSampleSignal,
  clearAutoLoadSampleSignal,
  hideTopQuickstart = false,
}) {
  const [dragging, setDragging] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [loadingStarterId, setLoadingStarterId] = useState(null);
  const [pastingNotes, setPastingNotes] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');

  const [bannerMsg, setBannerMsg] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  // Track which document cards have their Concept Cards expanded (newest doc open by default)
  const [expandedConceptDocs, setExpandedConceptDocs] = useState({});
  const [refreshingLibrary, setRefreshingLibrary] = useState(false);
  const [libraryUpdatedToast, setLibraryUpdatedToast] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('');
  const [searching, setSearching] = useState(false);
  const [passages, setPassages] = useState(null);

  const fileInputRef = useRef(null);
  const libraryToastTimerRef = useRef(null);

  const handleManualLibraryRefresh = async () => {
    if (refreshingLibrary) return;
    setRefreshingLibrary(true);
    setErrorMsg(null);
    try {
      await api.listDocuments(true);
      await onDocumentsChanged(null, true);
      setLibraryUpdatedToast(true);
      if (libraryToastTimerRef.current) clearTimeout(libraryToastTimerRef.current);
      libraryToastTimerRef.current = setTimeout(() => setLibraryUpdatedToast(false), 2000);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setRefreshingLibrary(false);
    }
  };

  useEffect(() => {
    if (documents.length > 0) {
      const newestId = documents[0].id;
      setExpandedConceptDocs((prev) =>
        prev[newestId] === undefined ? { ...prev, [newestId]: true } : prev
      );
    }
  }, [documents]);

  const allTopics = Array.from(new Set(documents.flatMap((d) => d.topics || []))).sort();

  const toggleDocConcepts = (docId) => {
    setExpandedConceptDocs((prev) => ({ ...prev, [docId]: !prev[docId] }));
  };

  const ingestStarterLesson = async (lesson) => {
    setLoadingStarterId(lesson.id);
    setErrorMsg(null);
    setBannerMsg(null);
    try {
      const res = await api.ingestText(lesson.title, lesson.text);
      setExpandedConceptDocs((prev) => ({ ...prev, [res.document_id]: true }));
      setBannerMsg(
        `Added “${res.filename}” (${res.chunk_count} passages · ${
          res.concepts?.length || 0
        } key concepts extracted).`
      );
      await onDocumentsChanged(res.document_id);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoadingStarterId(null);
    }
  };

  useEffect(() => {
    if (autoLoadSampleSignal) {
      clearAutoLoadSampleSignal();
      ingestStarterLesson(STARTER_LESSONS[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoLoadSampleSignal]);

  const handleFile = async (file) => {
    if (!file) return;
    setUploadingFile(true);
    setErrorMsg(null);
    setBannerMsg(null);
    try {
      const res = await api.ingestFile(file);
      setExpandedConceptDocs((prev) => ({ ...prev, [res.document_id]: true }));
      setBannerMsg(
        `Indexed “${res.filename}” (${res.chunk_count} passages · ${
          res.concepts?.length || 0
        } key concepts extracted).`
      );
      await onDocumentsChanged(res.document_id);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setUploadingFile(false);
    }
  };

  const handlePasteSubmit = async (e) => {
    e.preventDefault();
    if (!noteBody.trim()) return;
    setPastingNotes(true);
    setErrorMsg(null);
    setBannerMsg(null);
    try {
      const res = await api.ingestText(noteTitle.trim() || 'Lecture Notes', noteBody);
      setNoteTitle('');
      setNoteBody('');
      setDrawerOpen(false);
      setExpandedConceptDocs((prev) => ({ ...prev, [res.document_id]: true }));
      setBannerMsg(
        `Saved “${res.filename}” (${res.chunk_count} passages · ${
          res.concepts?.length || 0
        } key concepts extracted).`
      );
      await onDocumentsChanged(res.document_id);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setPastingNotes(false);
    }
  };

  const handleSearch = async (e) => {
    if (e) e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    setErrorMsg(null);
    try {
      const res = await api.retrieveChunks({
        query: q,
        top_k: 4,
        topic: selectedTopic || null,
      });
      setPassages(res.results);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Multi-Domain Explorer + Custom Topics */}
      {!hideTopQuickstart && (
        <QuickstartTopicBar
          studentId={activeStudentId}
          onSessionReady={onQuickstartSessionReady}
        />
      )}

      {/* Feedback Alerts */}
      <AnimatePresence>
        {bannerMsg && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-center justify-between gap-3 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-sm font-medium text-[#047857]"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#047857]" />
              <span>{bannerMsg}</span>
            </div>
            {documents.length > 0 && (
              <button
                type="button"
                onClick={() => onStartQuizForDoc(documents[0].id)}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#047857] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#065F46]"
              >
                <span>Quiz All Concepts</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </motion.div>
        )}

        {errorMsg && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-sm font-medium text-[#BE123C]"
          >
            {errorMsg}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Upload Lecture Slides (PPTX), Textbooks (PDF), or Notes */}
      <section className="cognita-card rounded-2xl p-6">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files?.[0];
            if (f) handleFile(f);
          }}
          className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-8 text-center transition ${
            dragging
              ? 'border-[#1D4ED8] bg-[#EFF6FF]/60'
              : 'border-[#D1D5DB] bg-[#F9FAFB] hover:border-[#9CA3AF]'
          }`}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] text-[#1D4ED8]">
            <UploadCloud className="h-5 w-5" />
          </div>
          <h3 className="font-display mt-3 text-base font-bold text-[#111827]">
            Upload Lecture Slides (PPTX), Textbooks (PDF), or Notes
          </h3>
          <p className="mt-1 max-w-lg text-xs text-[#6B7280]">
            Supports <strong className="font-semibold text-[#4B5563]">.pptx</strong> (titles, bullets, tables & speaker notes),{' '}
            <strong className="font-semibold text-[#4B5563]">.pdf</strong>,{' '}
            <strong className="font-semibold text-[#4B5563]">.md</strong>, and{' '}
            <strong className="font-semibold text-[#4B5563]">.txt</strong> — automatically extracts structured Concept Cards with slide/page citations.
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.pptx,.txt,.md"
            onChange={(e) => handleFile(e.target.files?.[0])}
            className="hidden"
          />

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              disabled={uploadingFile}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#111827] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              {uploadingFile ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileText className="h-4 w-4" />
              )}
              <span>
                {uploadingFile
                  ? 'Extracting Passages & Key Concepts...'
                  : 'Choose PDF / PPTX / Notes'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-semibold text-[#4B5563] transition hover:bg-[#F9FAFB] hover:text-[#111827]"
            >
              <span>Paste Lecture Notes</span>
              {drawerOpen ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {drawerOpen && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22 }}
              onSubmit={handlePasteSubmit}
              className="overflow-hidden"
            >
              <div className="mt-5 space-y-3 border-t border-[#F3F4F6] pt-5">
                <div>
                  <label className="block text-xs font-semibold text-[#111827]">
                    Document Title
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Lecture 6 — Virtual Memory & Paging"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    className="mt-1 w-full max-w-md rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#111827]">
                    Notes Content
                  </label>
                  <textarea
                    rows={5}
                    placeholder="Paste your lecture notes or textbook excerpt..."
                    value={noteBody}
                    onChange={(e) => setNoteBody(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="rounded-xl px-4 py-2 text-xs font-semibold text-[#4B5563] hover:bg-[#F3F4F6]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={pastingNotes || !noteBody.trim()}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#1E40AF] disabled:opacity-50"
                  >
                    {pastingNotes && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Save & Extract Concepts</span>
                  </button>
                </div>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </section>

      {/* Starter Lessons */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-xs font-bold uppercase tracking-wider text-[#6B7280]">
            Curated Starter Lessons
          </h2>
          <span className="text-xs text-[#6B7280]">One-click reference material</span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {STARTER_LESSONS.map((lesson) => {
            const isBusy = loadingStarterId === lesson.id;
            const alreadyLoaded = documents.some((d) => d.filename === lesson.title);

            return (
              <div
                key={lesson.id}
                className="cognita-card-interactive relative flex flex-col justify-between overflow-hidden rounded-2xl p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                      {lesson.category}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#6B7280]">
                      <Clock className="h-3 w-3" />
                      {lesson.readTime}
                    </span>
                  </div>

                  <h3 className="font-display mt-3 text-base font-bold text-[#111827]">
                    {lesson.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">
                    {lesson.summary}
                  </p>
                </div>

                <div className="mt-5 border-t border-[#F3F4F6] pt-3">
                  <button
                    type="button"
                    disabled={Boolean(loadingStarterId)}
                    onClick={() => ingestStarterLesson(lesson)}
                    className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      alreadyLoaded
                        ? 'border border-[#E5E7EB] bg-[#F9FAFB] text-[#111827] hover:bg-[#F3F4F6]'
                        : 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
                    } disabled:opacity-55`}
                  >
                    {isBusy ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Indexing & extracting concepts...</span>
                      </>
                    ) : alreadyLoaded ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#047857]" />
                        <span>Reload Lesson</span>
                      </>
                    ) : (
                      <>
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>Load Starter Lesson</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Indexed Library + Auto-Extracted Concept Cards */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-[#111827]">
            Your Study Library{' '}
            <span className="font-mono-num text-sm font-medium text-[#6B7280]">
              ({documents.length})
            </span>
          </h2>

          <div className="flex items-center gap-2">
            <AnimatePresence>
              {libraryUpdatedToast && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1 text-xs font-semibold text-[#047857]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Updated just now</span>
                </motion.span>
              )}
            </AnimatePresence>

            <button
              type="button"
              disabled={refreshingLibrary}
              onClick={handleManualLibraryRefresh}
              className="cognita-card inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-[#4B5563] transition hover:bg-[#F9FAFB] hover:text-[#111827] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#1D4ED8] ${
                  refreshingLibrary ? 'animate-spin' : ''
                }`}
              />
              <span>{refreshingLibrary ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {documents.length === 0 ? (
          <div className="cognita-card rounded-2xl p-10 text-center text-sm text-[#6B7280]">
            Enter any topic above, upload a PDF/PPTX slide deck, or load a starter lesson to populate your library.
          </div>
        ) : (
          <div className="space-y-4">
            {documents.map((doc) => {
              const isPptx =
                doc.filename?.toLowerCase().endsWith('.pptx') ||
                (doc.content_type || '').includes('presentation');
              const concepts = doc.concepts || [];
              const isExpanded = Boolean(expandedConceptDocs[doc.id]);

              return (
                <div
                  key={doc.id}
                  className="cognita-card overflow-hidden rounded-2xl transition hover:border-[#D1D5DB]"
                >
                  {/* Document Header Row */}
                  <div className="p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] text-[#1D4ED8]">
                          {isPptx ? (
                            <Presentation className="h-5 w-5" />
                          ) : (
                            <FileText className="h-5 w-5" />
                          )}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-base font-bold text-[#111827]">
                              {doc.filename}
                            </h3>
                            <span className="font-mono-num rounded-full bg-[#F3F4F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#4B5563]">
                              {doc.chunk_count} {doc.chunk_count === 1 ? 'passage' : 'passages'}
                            </span>
                            {concepts.length > 0 && (
                              <span className="font-mono-num rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                                {concepts.length} key concepts
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-[#6B7280]">Added {doc.created_at}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {concepts.length > 0 && (
                          <button
                            type="button"
                            onClick={() => toggleDocConcepts(doc.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#4B5563] transition hover:bg-[#F9FAFB] hover:text-[#111827]"
                          >
                            <Layers className="h-3.5 w-3.5 text-[#1D4ED8]" />
                            <span>{isExpanded ? 'Hide Concepts' : 'View Concepts'}</span>
                            {isExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onStartQuizForDoc(doc.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1E40AF]"
                        >
                          <span>Quiz All Concepts</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Topic Chips */}
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {(doc.topics || []).map((topic) => (
                        <button
                          key={topic}
                          type="button"
                          onClick={() =>
                            setSelectedTopic((prev) => (prev === topic ? '' : topic))
                          }
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${
                            selectedTopic === topic
                              ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]'
                              : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#4B5563] hover:border-[#D1D5DB]'
                          }`}
                        >
                          <Tag className="h-3 w-3 text-[#1D4ED8]" />
                          <span>{topic}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Expandable Auto-Extracted Concept Cards Grid */}
                  <AnimatePresence>
                    {isExpanded && concepts.length > 0 && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.24 }}
                        className="border-t border-[#E5E7EB] bg-[#F9FAFB] p-5 sm:p-6"
                      >
                        <div className="mb-3.5 flex items-center justify-between">
                          <span className="font-display text-xs font-bold uppercase tracking-wider text-[#6B7280]">
                            Auto-Extracted Key Concepts
                          </span>
                          <span className="text-xs text-[#6B7280]">
                            Select any concept for targeted practice
                          </span>
                        </div>

                        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                          {concepts.map((concept, cIdx) => {
                            const diffBadge =
                              CONCEPT_DIFF_STYLE[concept.difficulty] ||
                              CONCEPT_DIFF_STYLE.Foundational;
                            const pages = concept.source_pages || [];

                            return (
                              <div
                                key={`${doc.id}-concept-${cIdx}`}
                                className="flex flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                              >
                                <div>
                                  <div className="flex items-start justify-between gap-2">
                                    <h4 className="font-display text-sm font-bold text-[#111827]">
                                      {concept.name}
                                    </h4>
                                    <span
                                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${diffBadge}`}
                                    >
                                      {concept.difficulty || 'Foundational'}
                                    </span>
                                  </div>

                                  <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">
                                    {concept.summary}
                                  </p>

                                  {concept.key_terms?.length > 0 && (
                                    <div className="mt-2.5 flex flex-wrap gap-1">
                                      {concept.key_terms.slice(0, 4).map((term, tIdx) => (
                                        <span
                                          key={tIdx}
                                          className="rounded-md bg-[#F3F4F6] px-2 py-0.5 text-[10px] font-medium text-[#4B5563]"
                                        >
                                          {term}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                <div className="mt-4 flex items-center justify-between border-t border-[#F3F4F6] pt-3">
                                  <div className="flex flex-wrap gap-1">
                                    {pages.length > 0 ? (
                                      pages.slice(0, 3).map((pNum) => (
                                        <span
                                          key={pNum}
                                          className="font-mono-num rounded bg-[#EFF6FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#1D4ED8]"
                                        >
                                          {isPptx ? `Slide ${pNum}` : `p. ${pNum}`}
                                        </span>
                                      ))
                                    ) : (
                                      <span className="text-[10px] text-[#9CA3AF]">
                                        Core concept
                                      </span>
                                    )}
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => onQuizConcept(doc.id, concept.name)}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] transition hover:text-[#1E40AF]"
                                  >
                                    <span>Quiz This Concept</span>
                                    <ArrowRight className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Smart Concept Search */}
      <section className="cognita-card rounded-2xl p-6">
        <div>
          <h2 className="font-display text-lg font-bold text-[#111827]">Smart Concept Search</h2>
          <p className="text-xs text-[#6B7280]">
            Retrieve relevant passages across your uploaded slides and readings by semantic meaning.
          </p>
        </div>

        <form onSubmit={handleSearch} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#9CA3AF]" />
            <input
              type="text"
              placeholder="Search your slides & notes by concept or question..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] py-2.5 pl-10 pr-4 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>

          {allTopics.length > 0 && (
            <select
              value={selectedTopic}
              onChange={(e) => setSelectedTopic(e.target.value)}
              className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-sm text-[#4B5563] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            >
              <option value="">All Topics</option>
              {allTopics.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          )}

          <button
            type="submit"
            disabled={searching || !searchQuery.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#111827] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4ED8] disabled:opacity-50"
          >
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            <span>Search</span>
          </button>
        </form>

        {passages && (
          <div className="mt-5 space-y-3">
            {passages.length === 0 ? (
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 text-sm text-[#6B7280]">
                No matching passages found.
              </div>
            ) : (
              passages.map((p) => {
                const matchPct = Math.round((p.score || 0) * 100);
                const isSlide = p.filename?.toLowerCase().endsWith('.pptx');
                return (
                  <motion.div
                    key={p.chunk_id}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-[#111827]">{p.filename}</span>
                        <span className="text-[#D1D5DB]">•</span>
                        <span className="rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 font-medium text-[#4B5563]">
                          {p.topic}
                        </span>
                        {p.page_num && (
                          <span className="font-mono-num rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-2.5 py-0.5 font-medium text-[#1D4ED8]">
                            {isSlide ? `Slide ${p.page_num}` : `p. ${p.page_num}`}
                          </span>
                        )}
                      </div>

                      <span className="font-mono-num rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-semibold text-[#047857]">
                        {matchPct}% match
                      </span>
                    </div>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#4B5563]">{p.text}</p>
                  </motion.div>
                );
              })
            )}
          </div>
        )}
      </section>
    </div>
  );
}
