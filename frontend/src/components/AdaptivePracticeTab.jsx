import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  Mic,
  MicOff,
  Send,
  Loader2,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Layers,
  Info,
  ClipboardCheck,
} from 'lucide-react';
import { api } from '../api';
import QuickstartTopicBar from './QuickstartTopicBar';
import QuestionCountSelector from './QuestionCountSelector';
import FinalAssessmentReport, {
  EvaluatingProgressCard,
  QUESTION_TYPE_META,
  QuestionStemRichText,
} from './FinalAssessmentReport';

const FORMAT_PILLS = [
  { id: 'diverse', label: 'Diverse Mix (All 5 Types)' },
  { id: 'mixed', label: 'MCQ + Descriptive' },
  { id: 'mcq', label: 'MCQs Only' },
  { id: 'descriptive', label: 'Short Descriptive' },
  { id: 'scenario', label: 'Scenario / Case' },
  { id: 'fill_blank', label: 'Fill-in-Blank' },
  { id: 'code_output', label: 'Code / Output' },
];

function MarksBadgeWithTooltip({ maxMarks, rationale }) {
  const marks = Number(maxMarks || 5);
  return (
    <div className="group relative inline-flex items-center">
      <span className="font-mono-num inline-flex cursor-help items-center gap-1 rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1 text-xs font-bold text-[#1D4ED8]">
        <span>
          {marks} {marks === 1 ? 'Mark' : 'Marks'}
        </span>
        {rationale && <Info className="h-3 w-3 text-[#1D4ED8]/80" />}
      </span>

      {rationale && (
        <div className="pointer-events-none invisible absolute bottom-full right-0 z-30 mb-2 w-64 rounded-xl border border-[#E5E7EB] bg-[#111827] p-3 text-left text-[11px] leading-relaxed text-white opacity-0 shadow-xl transition-all duration-150 group-hover:visible group-hover:opacity-100">
          <div className="font-semibold text-[#93C5FD]">AI Marking Scheme</div>
          <p className="mt-0.5 text-[#F3F4F6]">{rationale}</p>
        </div>
      )}
    </div>
  );
}

function QuestionGenerationSkeleton({ count = 2 }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: Math.min(2, count) }).map((_, idx) => (
        <div key={idx} className="cognita-card space-y-4 rounded-2xl p-6 sm:p-7">
          <div className="flex items-center justify-between">
            <div className="flex gap-2">
              <div className="cognita-shimmer h-6 w-14 rounded-full" />
              <div className="cognita-shimmer h-6 w-32 rounded-full" />
              <div className="cognita-shimmer h-6 w-24 rounded-full" />
            </div>
            <div className="cognita-shimmer h-6 w-20 rounded-full" />
          </div>
          <div className="cognita-shimmer h-10 w-full rounded-xl" />
          <div className="cognita-shimmer h-6 w-3/4 rounded-lg" />
          <div className="cognita-shimmer h-28 w-full rounded-xl" />
        </div>
      ))}
    </div>
  );
}

export default function AdaptivePracticeTab({
  documents,
  selectedDocId,
  setSelectedDocId,
  activeStudentId,
  pendingPracticeRequest,
  clearPendingPracticeRequest,
  quickstartSession,
  clearQuickstartSession,
  onQuickstartSessionReady,
  onEvaluationCompleted,
  onGoToMastery,
  hideTopQuickstart = false,
}) {
  const [mode, setMode] = useState('diagnostic');
  const [questionFormat, setQuestionFormat] = useState('diverse');
  const [topic, setTopic] = useState('');
  const [numQuestions, setNumQuestions] = useState(5);

  const [generating, setGenerating] = useState(false);
  const [submittingBatch, setSubmittingBatch] = useState(false);
  const [batchReport, setBatchReport] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);
  const [quickstartBanner, setQuickstartBanner] = useState(null);
  const [showSessionConcepts, setShowSessionConcepts] = useState(false);

  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  // Answers locked/editable freely until End-of-Test submit
  const [answers, setAnswers] = useState({});
  const [selectedOptions, setSelectedOptions] = useState({});

  const [listeningQuestionId, setListeningQuestionId] = useState(null);
  const [speechNote, setSpeechNote] = useState(null);
  const recognitionRef = useRef(null);
  const questionCardTopRef = useRef(null);
  const textareaRefs = useRef({});

  const currentDoc = documents.find((d) => d.id === Number(selectedDocId)) || documents[0];
  const docTopics = currentDoc?.topics || [];
  const docConcepts = currentDoc?.concepts || [];

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  useEffect(() => {
    if (quickstartSession) {
      if (quickstartSession.document?.id) {
        setSelectedDocId(quickstartSession.document.id);
      }
      setQuestions(quickstartSession.questions || []);
      setCurrentIndex(0);
      setAnswers({});
      setSelectedOptions({});
      setBatchReport(null);
      setQuickstartBanner(
        `Session ready for “${quickstartSession.document?.filename}” — ${(
          quickstartSession.detected_topics || []
        ).join(', ')}. Answer all questions and submit at the end.`
      );
      clearQuickstartSession();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickstartSession]);

  const stopDictation = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setListeningQuestionId(null);
  };

  const toggleVoiceInput = (questionId) => {
    setSpeechNote(null);
    const SpeechRecognition =
      typeof window !== 'undefined' &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);

    if (!SpeechRecognition) {
      setSpeechNote(
        'Voice dictation is not supported in this browser. Try Chrome, Edge, or Safari on macOS.'
      );
      return;
    }

    if (listeningQuestionId === questionId && recognitionRef.current) {
      stopDictation();
      return;
    }

    stopDictation();

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.continuous = true;

    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        if (event.results[i].isFinal) {
          transcript += event.results[i][0].transcript;
        }
      }
      if (transcript.trim()) {
        setAnswers((prev) => {
          const existing = (prev[questionId] || '').trim();
          return {
            ...prev,
            [questionId]: existing ? `${existing} ${transcript.trim()}` : transcript.trim(),
          };
        });
      }
    };

    recognition.onerror = () => setListeningQuestionId(null);
    recognition.onend = () => setListeningQuestionId(null);

    recognitionRef.current = recognition;
    setListeningQuestionId(questionId);
    recognition.start();
  };

  const runGenerate = async ({
    customDocId,
    customMode,
    customTopic,
    customCount,
    customFormat,
  } = {}) => {
    const docId = Number(customDocId || selectedDocId || currentDoc?.id);
    if (!docId || !activeStudentId) {
      setErrorMsg('Enter any topic above or upload a document in Study Library to begin.');
      return;
    }

    stopDictation();
    setGenerating(true);
    setBatchReport(null);
    setQuickstartBanner(null);
    setErrorMsg(null);

    try {
      const res = await api.generateQuestions({
        student_id: activeStudentId,
        doc_id: docId,
        topic: (customTopic !== undefined ? customTopic : topic) || null,
        num_questions: customCount || Number(numQuestions),
        mode: customMode || mode,
        question_format: customFormat || questionFormat,
      });

      setQuestions(res.questions || []);
      setCurrentIndex(0);
      setAnswers({});
      setSelectedOptions({});
      setTimeout(
        () => questionCardTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
        80
      );
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setGenerating(false);
    }
  };

  useEffect(() => {
    if (pendingPracticeRequest && activeStudentId) {
      const targetDocId = pendingPracticeRequest.docId || currentDoc?.id;
      if (targetDocId) {
        if (pendingPracticeRequest.docId) {
          setSelectedDocId(pendingPracticeRequest.docId);
        }
        setMode('adaptive');
        setTopic(pendingPracticeRequest.topic || '');
        const reqCount = pendingPracticeRequest.count || 4;
        setNumQuestions(reqCount);
        runGenerate({
          customDocId: targetDocId,
          customMode: 'adaptive',
          customTopic: pendingPracticeRequest.topic,
          customCount: reqCount,
          customFormat: questionFormat,
        });
        clearPendingPracticeRequest();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPracticeRequest, currentDoc, activeStudentId]);

  const isQuestionAnswered = (q) => {
    if (!q) return false;
    if (q.question_type === 'mcq') {
      return Boolean(selectedOptions[q.question_id]);
    }
    return Boolean((answers[q.question_id] || '').trim());
  };

  const handleSubmitFullTest = async () => {
    if (!activeStudentId || questions.length === 0 || submittingBatch) return;
    stopDictation();
    setSubmittingBatch(true);
    setErrorMsg(null);

    try {
      const submissions = questions.map((q) => ({
        question_id: q.question_id,
        question_type: q.question_type,
        selected_option: q.question_type === 'mcq' ? selectedOptions[q.question_id] || null : null,
        student_answer: q.question_type !== 'mcq' ? (answers[q.question_id] || '').trim() : null,
        question_text: q.question_text,
        topic: q.topic,
        reference_answer: q.reference_answer,
        bloom_level: q.bloom_level,
      }));

      const report = await api.evaluateBatch({
        student_id: activeStudentId,
        submissions,
      });
      setBatchReport(report);
      if (onEvaluationCompleted) onEvaluationCompleted();
      setTimeout(
        () => questionCardTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
        80
      );
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmittingBatch(false);
    }
  };

  const insertSampleDraft = (q, kind) => {
    const firstConcept = q.key_concepts?.[0] || q.topic;
    let draft = '';
    if (kind === 'strong') {
      draft = `${q.reference_answer} In particular, ${(q.key_concepts || []).join(', ')} govern this behavior reliably.`;
    } else if (kind === 'partial') {
      draft = `This involves ${firstConcept}, where the mechanism adjusts step by step, though I don't recall the remaining boundary conditions.`;
    } else {
      draft = `In ${q.topic}, increasing the step size arbitrarily always guarantees instant convergence without any risk of instability or overshooting, and updates flow strictly forward from the initial input.`;
    }
    setAnswers((prev) => ({ ...prev, [q.question_id]: draft }));
  };

  const answeredCount = questions.filter(isQuestionAnswered).length;
  const totalSessionMarks = questions.reduce(
    (sum, q) => sum + Number(q.max_marks ?? (q.question_type === 'mcq' ? 2 : 5)),
    0
  );
  const activeQuestion = questions[currentIndex] || questions[0];

  return (
    <div className="space-y-8">
      {!hideTopQuickstart && (
        <QuickstartTopicBar
          studentId={activeStudentId}
          onSessionReady={onQuickstartSessionReady}
          compact
        />
      )}

      {quickstartBanner && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-xs font-semibold text-[#047857] sm:text-sm">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#047857]" />
            <span>{quickstartBanner}</span>
          </div>
          {docConcepts.length > 0 && (
            <button
              type="button"
              onClick={() => setShowSessionConcepts((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#A7F3D0] bg-white px-2.5 py-1 text-xs font-semibold text-[#047857]"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>
                {showSessionConcepts ? 'Hide' : 'View'} {docConcepts.length} Concept Cards
              </span>
            </button>
          )}
        </div>
      )}

      {/* Optional Expandable Concept Cards Strip */}
      <AnimatePresence>
        {showSessionConcepts && docConcepts.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="cognita-card overflow-hidden rounded-2xl p-5"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="font-display text-xs font-bold uppercase tracking-wider text-[#6B7280]">
                Extracted Concept Cards — {currentDoc?.filename}
              </span>
              <button
                type="button"
                onClick={() => setShowSessionConcepts(false)}
                className="text-xs font-semibold text-[#6B7280] hover:text-[#111827]"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {docConcepts.map((c, idx) => (
                <div
                  key={idx}
                  className="cognita-card-interactive flex flex-col justify-between rounded-xl p-3.5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-bold text-[#111827]">
                        {c.name}
                      </span>
                      <span className="rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-semibold text-[#1D4ED8]">
                        {c.difficulty}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#4B5563]">{c.summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowSessionConcepts(false);
                      setTopic(c.name);
                      runGenerate({ customTopic: c.name, customCount: 4 });
                    }}
                    className="mt-3 inline-flex items-center gap-1 self-end text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF]"
                  >
                    <span>Quiz Concept</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Library Practice Session Controls */}
      {documents.length > 0 && (
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
          className="cognita-card rounded-2xl p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#111827]">
                Exam &amp; Practice Configuration
              </h2>
              <p className="mt-0.5 text-xs text-[#6B7280]">
                Choose 1 to 15 questions across MCQ, Short Descriptive, Scenario, Fill-in-the-Blank,
                and Code/Output—evaluated together when you submit.
              </p>
            </div>

            <div className="inline-flex rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-0.5">
              <button
                type="button"
                onClick={() => setMode('diagnostic')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  mode === 'diagnostic'
                    ? 'bg-white text-[#111827] shadow-[0_1px_2px_rgba(15,23,42,0.05)]'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                Diagnostic
              </button>
              <button
                type="button"
                onClick={() => setMode('adaptive')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  mode === 'adaptive'
                    ? 'bg-white text-[#1D4ED8] shadow-[0_1px_2px_rgba(15,23,42,0.05)]'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                Adaptive
              </button>
            </div>
          </div>

          {/* Diverse Question Format Selector */}
          <div className="mt-4 flex flex-wrap gap-1.5">
            {FORMAT_PILLS.map((fp) => (
              <button
                key={fp.id}
                type="button"
                onClick={() => setQuestionFormat(fp.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  questionFormat === fp.id
                    ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280] hover:bg-white hover:text-[#111827]'
                }`}
              >
                {fp.label}
              </button>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-1 items-end gap-3.5 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <label className="block text-xs font-semibold text-[#4B5563]">Study Document</label>
              <select
                value={selectedDocId || currentDoc?.id || ''}
                onChange={(e) => {
                  setSelectedDocId(Number(e.target.value));
                  setTopic('');
                }}
                className="mt-1.5 w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              >
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.filename}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3">
              <label className="block text-xs font-semibold text-[#4B5563]">Topic Focus</label>
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              >
                <option value="">
                  {mode === 'adaptive' ? 'Auto-target weakest topics' : 'Broad topic mix'}
                </option>
                {docTopics.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3">
              <label className="mb-1.5 block text-xs font-semibold text-[#4B5563]">
                Question Count (1–15)
              </label>
              <QuestionCountSelector
                value={numQuestions}
                onChange={setNumQuestions}
                disabled={generating}
              />
            </div>

            <div className="lg:col-span-2">
              <button
                type="button"
                disabled={generating || submittingBatch}
                onClick={() => runGenerate()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#111827] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4ED8] disabled:opacity-55"
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>{generating ? 'Preparing...' : 'Start Paper'}</span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="mt-4 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-2.5 text-xs font-medium text-[#BE123C]">
              {errorMsg}
            </div>
          )}
          {speechNote && (
            <div className="mt-4 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-xs text-[#B45309]">
              {speechNote}
            </div>
          )}
        </motion.section>
      )}

      {/* Skeleton Shimmer Loader while Generating */}
      {generating && <QuestionGenerationSkeleton count={numQuestions} />}

      {/* Active Paper OR Evaluating Progress OR Final Assessment Report */}
      {!generating && questions.length > 0 && (
        <div ref={questionCardTopRef} className="space-y-5">
          {submittingBatch ? (
            <EvaluatingProgressCard
              totalCount={questions.length}
              answeredCount={answeredCount}
            />
          ) : batchReport ? (
            <FinalAssessmentReport
              report={batchReport}
              questions={questions}
              title="Exam & Practice Assessment Report"
              onPracticeWeakAreas={(weakTopics) => {
                const focusTopic = weakTopics?.[0] || '';
                setMode('adaptive');
                setTopic(focusTopic);
                runGenerate({
                  customMode: 'adaptive',
                  customTopic: focusTopic,
                  customCount: Math.min(6, Math.max(3, questions.length)),
                });
              }}
              onStartNewSession={() => runGenerate()}
              onGoToMastery={onGoToMastery}
            />
          ) : (
            activeQuestion && (
              <>
                {/* Top Question Palette & Submit Bar */}
                <div className="cognita-card rounded-2xl px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono-num text-xs font-bold text-[#111827]">
                        Question {currentIndex + 1} of {questions.length}
                      </span>
                      <span className="text-[#D1D5DB]">•</span>
                      <span className="font-mono-num text-xs font-semibold text-[#047857]">
                        {answeredCount} of {questions.length} Answered
                      </span>
                      <span className="text-[#D1D5DB]">•</span>
                      <span className="font-mono-num text-xs text-[#6B7280]">
                        Paper Total: {totalSessionMarks} Marks
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={answeredCount === 0 || submittingBatch}
                      onClick={handleSubmitFullTest}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#047857] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#065F46] disabled:opacity-45"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      <span>Submit Full Test &amp; Evaluate</span>
                    </button>
                  </div>

                  {/* Clickable Numbered Question Palette */}
                  <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                    {questions.map((qItem, sIdx) => {
                      const answered = isQuestionAnswered(qItem);
                      const isCurrent = sIdx === currentIndex;
                      return (
                        <button
                          key={qItem.question_id}
                          type="button"
                          onClick={() => {
                            stopDictation();
                            setCurrentIndex(sIdx);
                          }}
                          title={`Question ${sIdx + 1}: ${answered ? 'Answered' : 'Unanswered'}`}
                          className={`font-mono-num flex h-8 min-w-[32px] items-center justify-center rounded-lg px-2 text-xs font-semibold transition ${
                            isCurrent
                              ? 'bg-[#1D4ED8] text-white shadow-xs'
                              : answered
                              ? 'border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                              : 'border border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280] hover:border-[#D1D5DB] hover:text-[#111827]'
                          }`}
                        >
                          {sIdx + 1}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#F3F4F6]">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{
                        width: `${(answeredCount / questions.length) * 100}%`,
                      }}
                      transition={{ duration: 0.3 }}
                      className="h-full rounded-full bg-[#047857]"
                    />
                  </div>
                </div>

                {/* Single Active Question Card (Blind until End-of-Test Submit) */}
                {(() => {
                  const q = activeQuestion;
                  const idx = currentIndex;
                  const isMCQ = q.question_type === 'mcq';
                  const typeMeta =
                    QUESTION_TYPE_META[q.question_type] || QUESTION_TYPE_META.descriptive;
                  const rawAns = answers[q.question_id] || '';
                  const wordCount = rawAns.trim() ? rawAns.trim().split(/\s+/).length : 0;
                  const chosenOpt = selectedOptions[q.question_id] || null;
                  const isListening = listeningQuestionId === q.question_id;

                  const placeholderMap = {
                    descriptive: 'Write your concise explanation in your own words...',
                    scenario:
                      'Diagnose the scenario step by step, state the governing principle, and propose your solution...',
                    fill_blank:
                      'Enter the exact missing term/formula for the blank and add a 1-sentence justification...',
                    code_output:
                      'State the exact output (or asymptotic complexity) and explain the execution trace...',
                  };

                  return (
                    <motion.div
                      key={q.question_id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                      className="cognita-card rounded-2xl p-6 sm:p-7"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-num rounded-full bg-[#F3F4F6] px-3 py-1 text-xs font-semibold text-[#111827]">
                            Q{idx + 1}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${typeMeta.cls}`}
                          >
                            {typeMeta.label}
                          </span>
                          <span className="rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8]">
                            {q.topic}
                          </span>
                        </div>

                        <MarksBadgeWithTooltip
                          maxMarks={q.max_marks ?? (isMCQ ? 2 : 5)}
                          rationale={q.marking_rationale}
                        />
                      </div>

                      <div className="mt-3.5 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF]/60 px-4 py-2.5 text-xs text-[#1E40AF]">
                        <span className="font-semibold text-[#1D4ED8]">Personalized focus: </span>
                        <span className="text-[#4B5563]">{q.why_this_question}</span>
                      </div>

                      <div className="mt-4">
                        <QuestionStemRichText text={q.question_text} />
                      </div>

                      {isMCQ ? (
                        <div className="mt-5 grid grid-cols-1 gap-3">
                          {(q.options || []).map((opt) => {
                            const isSelected = chosenOpt === opt.label;
                            return (
                              <motion.button
                                key={opt.label}
                                type="button"
                                whileHover={{ y: -1 }}
                                whileTap={{ scale: 0.995 }}
                                onClick={() =>
                                  setSelectedOptions((prev) => ({
                                    ...prev,
                                    [q.question_id]: opt.label,
                                  }))
                                }
                                className={`flex w-full items-start justify-between gap-3 rounded-xl border p-4 text-left transition ${
                                  isSelected
                                    ? 'border-[#1D4ED8] bg-[#EFF6FF]/75 ring-2 ring-[#1D4ED8]/15'
                                    : 'border-[#E5E7EB] bg-[#F9FAFB] hover:border-[#BFDBFE] hover:bg-white'
                                }`}
                              >
                                <div className="flex items-start gap-3">
                                  <span
                                    className={`font-mono-num mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs font-bold transition ${
                                      isSelected
                                        ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                                        : 'border-[#D1D5DB] bg-white text-[#4B5563]'
                                    }`}
                                  >
                                    {opt.label}
                                  </span>
                                  <span className="text-sm font-medium leading-relaxed text-[#111827]">
                                    {opt.text}
                                  </span>
                                </div>
                                {isSelected && (
                                  <span className="rounded-full bg-[#DBEAFE] px-2 py-0.5 text-[10px] font-bold text-[#1D4ED8]">
                                    Saved
                                  </span>
                                )}
                              </motion.button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="mt-5">
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#6B7280]">
                              Your Response (editable anytime before submitting test)
                            </span>

                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="text-[#6B7280]">Quick draft:</span>
                              <button
                                type="button"
                                onClick={() => insertSampleDraft(q, 'strong')}
                                className="rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-0.5 font-medium text-[#4B5563] transition hover:border-[#A7F3D0] hover:bg-[#ECFDF5] hover:text-[#047857]"
                              >
                                Strong
                              </button>
                              <button
                                type="button"
                                onClick={() => insertSampleDraft(q, 'partial')}
                                className="rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-0.5 font-medium text-[#4B5563] transition hover:border-[#FDE68A] hover:bg-[#FFFBEB] hover:text-[#B45309]"
                              >
                                Partial
                              </button>
                              <button
                                type="button"
                                onClick={() => insertSampleDraft(q, 'misconception')}
                                className="rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-0.5 font-medium text-[#4B5563] transition hover:border-[#FECDD3] hover:bg-[#FFF1F2] hover:text-[#BE123C]"
                              >
                                Misconception
                              </button>
                            </div>
                          </div>

                          <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] transition focus-within:border-[#1D4ED8] focus-within:bg-white focus-within:ring-3 focus-within:ring-[#1D4ED8]/10">
                            <textarea
                              ref={(el) => {
                                textareaRefs.current[q.question_id] = el;
                              }}
                              rows={q.question_type === 'fill_blank' ? 3 : 4}
                              placeholder={
                                placeholderMap[q.question_type] || placeholderMap.descriptive
                              }
                              value={rawAns}
                              onChange={(e) =>
                                setAnswers((prev) => ({
                                  ...prev,
                                  [q.question_id]: e.target.value,
                                }))
                              }
                              className="w-full resize-y bg-transparent p-4 text-sm leading-relaxed text-[#111827] placeholder-[#9CA3AF] focus:outline-none"
                            />

                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] bg-white px-4 py-2.5">
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => toggleVoiceInput(q.question_id)}
                                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                                    isListening
                                      ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C] animate-pulse'
                                      : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                                  }`}
                                >
                                  {isListening ? (
                                    <>
                                      <MicOff className="h-3.5 w-3.5 text-[#BE123C]" />
                                      <span>Stop Dictation</span>
                                    </>
                                  ) : (
                                    <>
                                      <Mic className="h-3.5 w-3.5 text-[#1D4ED8]" />
                                      <span>Dictate</span>
                                    </>
                                  )}
                                </button>
                                <span className="font-mono-num text-xs text-[#6B7280]">
                                  {wordCount} {wordCount === 1 ? 'word' : 'words'}
                                </span>
                              </div>

                              {rawAns.trim() && (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#047857]">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Draft saved
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Bottom Navigation Footer (Previous / Next / Submit Full Test) */}
                      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#F3F4F6] pt-4">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => {
                            stopDictation();
                            setCurrentIndex((i) => Math.max(0, i - 1));
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-4 py-2.5 text-xs font-semibold text-[#4B5563] transition hover:bg-[#F9FAFB] hover:text-[#111827] disabled:opacity-40"
                        >
                          <ArrowLeft className="h-4 w-4" />
                          <span>Previous</span>
                        </button>

                        <div className="flex items-center gap-2.5">
                          {idx < questions.length - 1 ? (
                            <button
                              type="button"
                              onClick={() => {
                                stopDictation();
                                setCurrentIndex((i) => Math.min(questions.length - 1, i + 1));
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-xs font-semibold text-white shadow-[0_1px_2px_rgba(29,78,216,0.22)] transition hover:bg-[#1E40AF]"
                            >
                              <span>Next Question</span>
                              <ArrowRight className="h-4 w-4" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={answeredCount === 0 || submittingBatch}
                              onClick={handleSubmitFullTest}
                              className="inline-flex items-center gap-2 rounded-xl bg-[#047857] px-6 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-[0_1px_2px_rgba(4,120,87,0.22)] transition hover:bg-[#065F46] disabled:opacity-45"
                            >
                              <Send className="h-4 w-4" />
                              <span>
                                Submit Full Test &amp; Evaluate ({answeredCount}/{questions.length})
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  );
                })()}
              </>
            )
          )}
        </div>
      )}
    </div>
  );
}
