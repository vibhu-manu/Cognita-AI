import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  GraduationCap,
  BookOpen,
  Sparkles,
  Wand2,
  ArrowRight,
  Loader2,
  CheckCircle2,
  Plus,
  X,
  FileText,
  Layers,
  ClipboardCheck,
} from 'lucide-react';
import { api } from '../api';
import StudyLibraryTab from './StudyLibraryTab';
import AdaptivePracticeTab from './AdaptivePracticeTab';
import QuestionCountSelector from './QuestionCountSelector';

const EXAM_BRANCH_CATALOG = [
  {
    id: 'cse-ai-nlp',
    label: 'CSE & AI / NLP',
    topics: [
      'Natural Language Processing (NLP)',
      'Transformers & LLMs',
      'RAG & Semantic Search',
      'Data Structures & Algorithms',
      'Operating Systems',
      'DBMS & SQL',
      'Computer Networks',
      'Machine Learning',
      'Deep Learning',
      'Compiler Design',
      'Cloud Computing',
      'Cybersecurity & Cryptography',
      'Computer Architecture',
      'Theory of Computation',
      'Software Engineering',
    ],
  },
  {
    id: 'ece-eee',
    label: 'ECE & EEE',
    topics: [
      'Digital Signal Processing',
      'VLSI Design',
      'Embedded Systems',
      'Control Systems',
      'Microprocessors & Microcontrollers',
      'Communication Systems',
      'Power Electronics',
    ],
  },
  {
    id: 'mech-civil',
    label: 'Mechanical & Civil',
    topics: [
      'Thermodynamics',
      'Fluid Mechanics',
      'Strength of Materials',
      'Heat Transfer',
      'Structural Analysis',
      'Manufacturing Processes',
      'Geotechnical Engineering',
    ],
  },
  {
    id: 'math-ds',
    label: 'Math & Data Science',
    topics: [
      'Discrete Mathematics',
      'Linear Algebra',
      'Probability & Statistics',
      'Calculus & Optimization',
      'Big Data Analytics',
    ],
  },
  {
    id: 'sci-biz',
    label: 'Sciences & Business',
    topics: [
      'Bioinformatics',
      'Genetics & Molecular Biology',
      'Organic Chemistry',
      'Engineering Economics',
      'Operations Management',
      'Financial Accounting',
    ],
  },
];

const FORMAT_OPTIONS = [
  { id: 'diverse', label: 'Diverse Mix (All 5 Types)' },
  { id: 'mixed', label: 'MCQ + Descriptive' },
  { id: 'mcq', label: 'MCQs Only' },
  { id: 'scenario', label: 'Scenario / Case' },
  { id: 'code_output', label: 'Code / Output' },
];

function ExamHeroFlowGraphic({ reduced }) {
  const nodes = [
    { icon: FileText, label: 'Slides & PDF', sub: '.pptx · .pdf · notes', accent: 'text-[#1D4ED8] bg-[#EFF6FF] border-[#DBEAFE]' },
    { icon: Layers, label: 'Concept Cards', sub: 'Auto-extracted', accent: 'text-[#047857] bg-[#ECFDF5] border-[#A7F3D0]' },
    { icon: ClipboardCheck, label: 'Exam Paper', sub: 'End-of-test report', accent: 'text-[#B45309] bg-[#FFFBEB] border-[#FDE68A]' },
  ];

  return (
    <div className="pointer-events-none hidden items-center gap-2 rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB]/90 px-4 py-3 xl:flex">
      {nodes.map((node, idx) => {
        const Icon = node.icon;
        return (
          <React.Fragment key={node.label}>
            <motion.div
              initial={reduced ? false : { opacity: 0, scale: 0.9, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.65, delay: idx * 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 shadow-2xs"
            >
              <div className={`flex h-8 w-8 items-center justify-center rounded-lg border ${node.accent}`}>
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <div className="font-display text-xs font-bold text-[#111827]">{node.label}</div>
                <div className="text-[10px] text-[#6B7280]">{node.sub}</div>
              </div>
            </motion.div>

            {idx < nodes.length - 1 && (
              <svg width="34" height="14" viewBox="0 0 34 14" className="shrink-0 overflow-visible">
                <line x1="2" y1="7" x2="32" y2="7" stroke="#E5E7EB" strokeWidth="2" strokeLinecap="round" />
                <motion.line
                  x1="2"
                  y1="7"
                  x2="32"
                  y2="7"
                  stroke="#047857"
                  strokeWidth="2"
                  strokeLinecap="round"
                  initial={reduced ? false : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.75, delay: 0.35 + idx * 0.55, ease: 'easeInOut' }}
                />
              </svg>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

export default function ExamPrepTab({
  documents,
  selectedDocId,
  setSelectedDocId,
  activeStudentId,
  onDocumentsChanged,
  pendingPracticeRequest,
  clearPendingPracticeRequest,
  autoLoadSampleSignal,
  clearAutoLoadSampleSignal,
  onEvaluationCompleted,
  onGoToMastery,
}) {
  const prefersReducedMotion = useReducedMotion();
  const [subView, setSubView] = useState('materials');
  const [quickstartSession, setQuickstartSession] = useState(null);

  const [activeBranchId, setActiveBranchId] = useState(EXAM_BRANCH_CATALOG[0].id);
  const [selectedSubjects, setSelectedSubjects] = useState([]);
  const [customChapter, setCustomChapter] = useState('');
  const [questionFormat, setQuestionFormat] = useState('diverse');
  const [numQuestions, setNumQuestions] = useState(5);
  const [launchingSyllabus, setLaunchingSyllabus] = useState(false);
  const [syllabusError, setSyllabusError] = useState(null);

  const activeBranch =
    EXAM_BRANCH_CATALOG.find((b) => b.id === activeBranchId) || EXAM_BRANCH_CATALOG[0];

  // AI Suggest Topics state
  const [suggesting, setSuggesting] = useState(false);
  const [suggestedTopics, setSuggestedTopics] = useState([]);
  const [suggestedSubjectLabel, setSuggestedSubjectLabel] = useState('');

  const [selectedConceptRequest, setSelectedConceptRequest] = useState(null);

  useEffect(() => {
    if (pendingPracticeRequest) {
      setSubView('practice');
    }
  }, [pendingPracticeRequest]);

  const toggleSubject = (subj) => {
    setSelectedSubjects((prev) =>
      prev.includes(subj) ? prev.filter((s) => s !== subj) : [...prev, subj]
    );
  };

  const handleAISuggestSyllabus = async () => {
    const seed =
      customChapter.trim() ||
      selectedSubjects[selectedSubjects.length - 1] ||
      activeBranch.label;
    if (!seed || suggesting) return;

    setSuggesting(true);
    setSyllabusError(null);
    try {
      const res = await api.suggestTopics(seed);
      setSuggestedSubjectLabel(res.subject || seed);
      setSuggestedTopics(res.topics || []);
    } catch (err) {
      setSyllabusError(err.message);
    } finally {
      setSuggesting(false);
    }
  };

  const handleLaunchSyllabusExam = async (e) => {
    if (e) e.preventDefault();
    const list = [...selectedSubjects];
    if (customChapter.trim()) {
      list.push(customChapter.trim());
    }
    if (list.length === 0 || !activeStudentId) return;

    setLaunchingSyllabus(true);
    setSyllabusError(null);
    try {
      const res = await api.quickstartTopic({
        student_id: activeStudentId,
        topic_input: list.join(', '),
        num_questions: Number(numQuestions),
        difficulty_preference: 'auto',
        question_format: questionFormat,
        focus_note: 'University internals and final semester exam preparation with clear marks breakdown',
      });
      setSelectedSubjects([]);
      setCustomChapter('');
      await onDocumentsChanged(res.document?.id);
      setQuickstartSession(res);
      setSubView('practice');
    } catch (err) {
      setSyllabusError(err.message);
    } finally {
      setLaunchingSyllabus(false);
    }
  };

  const handleStartQuizForDoc = (docId) => {
    setSelectedDocId(docId);
    setQuickstartSession(null);
    setSubView('practice');
    setSelectedConceptRequest({ docId, topic: '', count: 5, ts: Date.now() });
  };

  const handleQuizConcept = (docId, conceptName) => {
    setSelectedDocId(docId);
    setQuickstartSession(null);
    setSubView('practice');
    setSelectedConceptRequest({ docId, topic: conceptName, count: 4, ts: Date.now() });
  };

  const handleQuickstartReady = async (result) => {
    await onDocumentsChanged(result.document?.id);
    setQuickstartSession(result);
    setSubView('practice');
  };

  const hasSyllabusSelection = selectedSubjects.length > 0 || Boolean(customChapter.trim());

  return (
    <div className="space-y-8">
      {/* Dedicated Animated Final Exam & Internals Prep Hero Banner (2.5s flow entrance) */}
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="cognita-card relative overflow-hidden rounded-3xl p-6 sm:p-8"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-14 h-60 w-60 rounded-full bg-gradient-to-bl from-[#ECFDF5] via-[#EFF6FF]/60 to-transparent blur-3xl"
        />

        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#047857]">
              <GraduationCap className="h-3.5 w-3.5" />
              <span>Domain B · University Internals &amp; Semester Finals</span>
            </span>
            <h1 className="font-editorial mt-3.5 text-3xl font-medium tracking-tight text-[#111827] sm:text-4xl">
              Final Exam &amp; Internals Studio
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
              Upload lecture decks (<code className="text-[#111827]">.pptx</code>), textbooks (
              <code className="text-[#111827]">.pdf</code>), or explore unlimited syllabus chapters
              with <strong className="text-[#111827]">AI Suggest Topics</strong> and end-of-paper grading.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <ExamHeroFlowGraphic reduced={prefersReducedMotion} />

            {/* Sub-View Switcher */}
            <div className="inline-flex rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-1">
              <button
                type="button"
                onClick={() => setSubView('materials')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  subView === 'materials'
                    ? 'bg-white text-[#111827] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5 text-[#047857]" />
                <span>Slides, Notes &amp; Syllabus</span>
              </button>
              <button
                type="button"
                onClick={() => setSubView('practice')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  subView === 'practice'
                    ? 'bg-white text-[#1D4ED8] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-[#1D4ED8]" />
                <span>Exam Practice Arena</span>
              </button>
            </div>
          </div>
        </div>

        {/* Internal Syllabus & AI Topic Generator Studio */}
        <form
          onSubmit={handleLaunchSyllabusExam}
          className="relative mt-6 space-y-4 rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-[#111827]">
                Internal Syllabus &amp; AI Topic Studio
              </h3>
              <p className="text-xs text-[#6B7280]">
                Type any broad course name and click <strong className="text-[#111827]">AI Suggest Topics</strong> for 8–10 sub-topics, or pick subjects below.
              </p>
            </div>

            <div className="inline-flex flex-wrap rounded-xl border border-[#E5E7EB] bg-white p-0.5">
              {FORMAT_OPTIONS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  disabled={launchingSyllabus}
                  onClick={() => setQuestionFormat(f.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    questionFormat === f.id
                      ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                      : 'text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Compact Multi-Branch Tabs + Selectable Subject Chips (NLP Featured First) */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {EXAM_BRANCH_CATALOG.map((branch) => {
                const isBranchActive = branch.id === activeBranchId;
                return (
                  <button
                    key={branch.id}
                    type="button"
                    disabled={launchingSyllabus}
                    onClick={() => setActiveBranchId(branch.id)}
                    className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      isBranchActive
                        ? 'bg-[#111827] text-white shadow-2xs'
                        : 'border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                    }`}
                  >
                    {branch.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-2">
              {activeBranch.topics.map((subj) => {
                const active = selectedSubjects.includes(subj);
                const isFeaturedNLP = subj === 'Natural Language Processing (NLP)';
                return (
                  <button
                    key={subj}
                    type="button"
                    disabled={launchingSyllabus}
                    onClick={() => toggleSubject(subj)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                      active
                        ? 'border-[#047857] bg-[#ECFDF5] font-semibold text-[#047857]'
                        : isFeaturedNLP
                        ? 'border-[#BFDBFE] bg-[#EFF6FF] font-semibold text-[#1D4ED8] hover:border-[#1D4ED8]'
                        : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:border-[#A7F3D0] hover:text-[#047857]'
                    }`}
                  >
                    {active ? (
                      <CheckCircle2 className="h-3 w-3 text-[#047857]" />
                    ) : isFeaturedNLP ? (
                      <Sparkles className="h-3 w-3 text-[#1D4ED8]" />
                    ) : (
                      <Plus className="h-3 w-3 text-[#9CA3AF]" />
                    )}
                    <span>{subj}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Syllabus Chapter Input + AI Suggest Topics + Count + CTA */}
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
            <div className="flex flex-1 flex-wrap items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 focus-within:border-[#1D4ED8]">
              {selectedSubjects.map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-semibold text-[#047857]"
                >
                  <span>{s}</span>
                  <button
                    type="button"
                    onClick={() => toggleSubject(s)}
                    className="rounded-full p-0.5 hover:bg-[#A7F3D0]/40"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              <input
                type="text"
                disabled={launchingSyllabus}
                placeholder="Type any subject or chapter — e.g., Cloud Computing, Compiler Design, Microeconomics..."
                value={customChapter}
                onChange={(e) => setCustomChapter(e.target.value)}
                className="min-w-[220px] flex-1 bg-transparent py-1 text-sm text-[#111827] placeholder-[#9CA3AF] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={launchingSyllabus || suggesting}
                onClick={handleAISuggestSyllabus}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DBEAFE] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#1D4ED8] transition hover:bg-[#EFF6FF] disabled:opacity-55"
              >
                {suggesting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wand2 className="h-3.5 w-3.5" />
                )}
                <span>{suggesting ? 'Suggesting...' : 'AI Suggest Topics'}</span>
              </button>

              <QuestionCountSelector
                value={numQuestions}
                onChange={setNumQuestions}
                disabled={launchingSyllabus}
                compact
              />

              <button
                type="submit"
                disabled={launchingSyllabus || !hasSyllabusSelection}
                className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_1px_2px_rgba(29,78,216,0.22)] transition hover:bg-[#1E40AF] disabled:opacity-55"
              >
                {launchingSyllabus ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Building Exam Paper...</span>
                  </>
                ) : (
                  <>
                    <span>Start Exam Paper</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </div>

          {/* AI Suggested Sub-Topics Pills */}
          <AnimatePresence>
            {suggestedTopics.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="rounded-xl border border-[#DBEAFE] bg-white p-3.5"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D4ED8]">
                    <Wand2 className="h-3.5 w-3.5" />
                    AI Sub-Topics for “{suggestedSubjectLabel}” (click to add to paper)
                  </span>
                  <button
                    type="button"
                    onClick={() => setSuggestedTopics([])}
                    className="text-xs font-semibold text-[#6B7280] hover:text-[#111827]"
                  >
                    Dismiss
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {suggestedTopics.map((sub) => {
                    const active = selectedSubjects.includes(sub);
                    return (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => toggleSubject(sub)}
                        className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition ${
                          active
                            ? 'border-[#047857] bg-[#047857] font-semibold text-white'
                            : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#374151] hover:border-[#A7F3D0] hover:bg-[#ECFDF5] hover:text-[#047857]'
                        }`}
                      >
                        {active ? <CheckCircle2 className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                        <span>{sub}</span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {syllabusError && (
            <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2 text-xs text-[#BE123C]">
              {syllabusError}
            </div>
          )}
        </form>
      </motion.section>

      {/* Sub-Views: Materials (Upload PPTX/PDF + Concept Cards) vs Active Exam Arena */}
      <AnimatePresence mode="wait">
        {subView === 'materials' ? (
          <motion.div
            key="exam-materials"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
          >
            <StudyLibraryTab
              documents={documents}
              activeStudentId={activeStudentId}
              onDocumentsChanged={onDocumentsChanged}
              onStartQuizForDoc={handleStartQuizForDoc}
              onQuizConcept={handleQuizConcept}
              onQuickstartSessionReady={handleQuickstartReady}
              autoLoadSampleSignal={autoLoadSampleSignal}
              clearAutoLoadSampleSignal={clearAutoLoadSampleSignal}
              hideTopQuickstart
            />
          </motion.div>
        ) : (
          <motion.div
            key="exam-practice"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
          >
            <AdaptivePracticeTab
              documents={documents}
              selectedDocId={selectedDocId}
              setSelectedDocId={setSelectedDocId}
              activeStudentId={activeStudentId}
              pendingPracticeRequest={pendingPracticeRequest || selectedConceptRequest}
              clearPendingPracticeRequest={() => {
                clearPendingPracticeRequest();
                setSelectedConceptRequest(null);
              }}
              quickstartSession={quickstartSession}
              clearQuickstartSession={() => setQuickstartSession(null)}
              onQuickstartSessionReady={handleQuickstartReady}
              onEvaluationCompleted={onEvaluationCompleted}
              onGoToMastery={onGoToMastery}
              hideTopQuickstart
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
