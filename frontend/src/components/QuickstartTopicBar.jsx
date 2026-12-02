import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  Wand2,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Plus,
  X,
  SlidersHorizontal,
} from 'lucide-react';
import { api } from '../api';
import QuestionCountSelector from './QuestionCountSelector';

export const DOMAIN_CATALOG = [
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

const PROGRESS_STEPS = [
  'Detecting concepts & extracting study cards',
  'Building grounded vector index',
  'Crafting diverse questions & AI marks',
];

const FORMAT_OPTIONS = [
  { id: 'diverse', label: 'Diverse Mix' },
  { id: 'mixed', label: 'MCQ + Descriptive' },
  { id: 'mcq', label: 'MCQs Only' },
  { id: 'scenario', label: 'Scenario / Case' },
  { id: 'code_output', label: 'Code / Output' },
];

export default function QuickstartTopicBar({
  studentId,
  onSessionReady,
  compact = false,
}) {
  const [selectedTopics, setSelectedTopics] = useState([]);
  const [draftInput, setDraftInput] = useState('');
  const [activeDomainId, setActiveDomainId] = useState(DOMAIN_CATALOG[0].id);
  const [showFocusNote, setShowFocusNote] = useState(false);
  const [focusNote, setFocusNote] = useState('');

  const [questionFormat, setQuestionFormat] = useState('diverse');
  const [numQuestions, setNumQuestions] = useState(5);

  const [suggesting, setSuggesting] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState([]);
  const [suggestedSubject, setSuggestedSubject] = useState('');

  const [running, setRunning] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [errorMsg, setErrorMsg] = useState(null);

  const activeDomain =
    DOMAIN_CATALOG.find((d) => d.id === activeDomainId) || DOMAIN_CATALOG[0];

  useEffect(() => {
    if (!running) {
      setActiveStep(0);
      return undefined;
    }
    const t1 = setTimeout(() => setActiveStep(1), 2000);
    const t2 = setTimeout(() => setActiveStep(2), 4400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [running]);

  const addCustomTag = (raw) => {
    const cleaned = raw.trim().replace(/,+$/, '').trim();
    if (!cleaned) return;
    if (!selectedTopics.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setSelectedTopics((prev) => [...prev, cleaned]);
    }
    setDraftInput('');
  };

  const toggleTopicChip = (topicName) => {
    setSelectedTopics((prev) =>
      prev.includes(topicName)
        ? prev.filter((t) => t !== topicName)
        : [...prev, topicName]
    );
  };

  const removeTag = (topicName) => {
    setSelectedTopics((prev) => prev.filter((t) => t !== topicName));
  };

  const handleKeyDown = (e) => {
    if (e.key === ',' && draftInput.trim()) {
      e.preventDefault();
      addCustomTag(draftInput);
    } else if (e.key === 'Backspace' && !draftInput && selectedTopics.length > 0) {
      setSelectedTopics((prev) => prev.slice(0, -1));
    }
  };

  const handleAISuggest = async () => {
    const seedSubject =
      draftInput.trim() ||
      selectedTopics[selectedTopics.length - 1] ||
      activeDomain.label;
    if (!seedSubject || suggesting) return;

    setSuggesting(true);
    setErrorMsg(null);
    try {
      const res = await api.suggestTopics(seedSubject);
      setSuggestedSubject(res.subject || seedSubject);
      setAiSuggestions(res.topics || []);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSuggesting(false);
    }
  };

  const combinedTopicList = () => {
    const list = [...selectedTopics];
    const typed = draftInput.trim();
    if (typed && !list.some((t) => t.toLowerCase() === typed.toLowerCase())) {
      list.push(typed);
    }
    return list;
  };

  const startQuickstart = async (e) => {
    if (e) e.preventDefault();
    const topics = combinedTopicList();
    if (topics.length === 0 || !studentId) return;

    setRunning(true);
    setErrorMsg(null);
    try {
      const result = await api.quickstartTopic({
        student_id: studentId,
        topic_input: topics.join(', '),
        num_questions: Number(numQuestions),
        difficulty_preference: 'auto',
        question_format: questionFormat,
        focus_note: focusNote.trim() || null,
      });
      setSelectedTopics([]);
      setDraftInput('');
      setFocusNote('');
      setShowFocusNote(false);
      if (onSessionReady) {
        onSessionReady(result);
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setRunning(false);
    }
  };

  const hasAnyTopic = selectedTopics.length > 0 || Boolean(draftInput.trim());

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="cognita-card relative overflow-hidden rounded-2xl p-6 sm:p-7"
    >
      {/* Header + Format & Count Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
            <Sparkles className="h-3 w-3" />
            <span>Multi-Domain Topic Studio · Unlimited AI Topics</span>
          </div>
          <h2
            className={`font-display mt-2 font-bold tracking-tight text-[#111827] ${
              compact ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'
            }`}
          >
            What do you want to master today?
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-[#4B5563]">
            Type any broad subject and click <strong className="text-[#111827]">AI Suggest Topics</strong>, or mix presets across 8 domains.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Format Pill Group */}
          <div className="inline-flex flex-wrap items-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-0.5">
            {FORMAT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={running}
                onClick={() => setQuestionFormat(opt.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  questionFormat === opt.id
                    ? 'bg-white text-[#1D4ED8] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <QuestionCountSelector
            value={numQuestions}
            onChange={setNumQuestions}
            disabled={running}
            compact
          />
        </div>
      </div>

      {/* Prominent Custom Topic Tag Input Bar + AI Suggest Topics */}
      <form onSubmit={startQuickstart} className="mt-4 space-y-3">
        <div className="flex flex-col gap-2.5 lg:flex-row">
          <div className="flex flex-1 flex-wrap items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 transition focus-within:border-[#1D4ED8] focus-within:bg-white focus-within:ring-3 focus-within:ring-[#1D4ED8]/10">
            {selectedTopics.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DBEAFE] bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold text-[#1D4ED8]"
              >
                <span>{tag}</span>
                <button
                  type="button"
                  disabled={running}
                  onClick={() => removeTag(tag)}
                  aria-label={`Remove ${tag}`}
                  className="rounded-full p-0.5 hover:bg-[#DBEAFE]"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}

            <input
              type="text"
              disabled={running}
              placeholder={
                selectedTopics.length === 0
                  ? 'Type any subject (e.g., Cloud Computing, Compiler Design, Organic Chemistry)...'
                  : 'Add another topic or click AI Suggest...'
              }
              value={draftInput}
              onChange={(e) => setDraftInput(e.target.value)}
              onKeyDown={handleKeyDown}
              className="min-w-[210px] flex-1 bg-transparent py-1 text-sm text-[#111827] placeholder-[#9CA3AF] focus:outline-none"
            />

            {draftInput.trim() && (
              <button
                type="button"
                onClick={() => addCustomTag(draftInput)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2 py-1 text-[11px] font-semibold text-[#4B5563] hover:border-[#BFDBFE] hover:text-[#1D4ED8]"
              >
                <Plus className="h-3 w-3" />
                <span>Pin Tag</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={running || suggesting}
              onClick={handleAISuggest}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] px-3.5 py-3 text-xs font-semibold text-[#1D4ED8] transition hover:bg-[#DBEAFE]/70 disabled:opacity-55"
            >
              {suggesting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Wand2 className="h-4 w-4" />
              )}
              <span>{suggesting ? 'Suggesting...' : 'AI Suggest Topics'}</span>
            </button>

            <button
              type="button"
              disabled={running}
              onClick={() => setShowFocusNote((v) => !v)}
              title="Add optional focus note"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-3 text-xs font-semibold transition ${
                showFocusNote || focusNote.trim()
                  ? 'border-[#DBEAFE] bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#4B5563] hover:bg-[#F3F4F6]'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span>Focus</span>
            </button>

            <button
              type="submit"
              disabled={running || !hasAnyTopic}
              className="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#1D4ED8] px-5 py-3 text-sm font-semibold text-white shadow-[0_1px_2px_rgba(29,78,216,0.22)] transition hover:bg-[#1E40AF] disabled:opacity-55 lg:flex-initial"
            >
              {running ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Building Session...</span>
                </>
              ) : (
                <>
                  <span>Generate Study Session</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </div>

        {/* AI Suggested Sub-Topics Tray */}
        <AnimatePresence>
          {aiSuggestions.length > 0 && !running && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-xl border border-[#DBEAFE] bg-[#EFF6FF]/55 p-3.5"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D4ED8]">
                  <Wand2 className="h-3.5 w-3.5" />
                  AI-Suggested Sub-Topics for “{suggestedSubject}” (click to add)
                </span>
                <button
                  type="button"
                  onClick={() => setAiSuggestions([])}
                  className="text-xs font-semibold text-[#6B7280] hover:text-[#111827]"
                >
                  Dismiss
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {aiSuggestions.map((sub) => {
                  const active = selectedTopics.includes(sub);
                  return (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => toggleTopicChip(sub)}
                      className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition ${
                        active
                          ? 'border-[#1D4ED8] bg-[#1D4ED8] font-semibold text-white'
                          : 'border-[#BFDBFE] bg-white text-[#1E40AF] hover:bg-[#EFF6FF]'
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

        {/* Optional Focus Note */}
        <AnimatePresence>
          {showFocusNote && !running && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <input
                type="text"
                placeholder="Optional focus note — e.g., Emphasize formal proofs, clinical edge cases, or interview trade-offs"
                value={focusNote}
                onChange={(e) => setFocusNote(e.target.value)}
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2 text-xs text-[#111827] placeholder-[#9CA3AF] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
            </motion.div>
          )}
        </AnimatePresence>
      </form>

      {/* 8-Domain Explorer Tabs + Selectable Preset Chips */}
      {!running && (
        <div className="mt-4 border-t border-[#F3F4F6] pt-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2">
            {DOMAIN_CATALOG.map((domain) => {
              const active = domain.id === activeDomainId;
              return (
                <button
                  key={domain.id}
                  type="button"
                  onClick={() => setActiveDomainId(domain.id)}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-[#111827] text-white'
                      : 'bg-[#F9FAFB] text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                  }`}
                >
                  {domain.label}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {activeDomain.topics.map((preset) => {
              const isSelected = selectedTopics.includes(preset);
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => toggleTopicChip(preset)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                    isSelected
                      ? 'border-[#1D4ED8] bg-[#EFF6FF] font-semibold text-[#1D4ED8]'
                      : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:border-[#BFDBFE] hover:bg-[#EFF6FF]/60 hover:text-[#1D4ED8]'
                  }`}
                >
                  {isSelected ? (
                    <CheckCircle2 className="h-3 w-3 text-[#1D4ED8]" />
                  ) : (
                    <Plus className="h-3 w-3 text-[#9CA3AF]" />
                  )}
                  <span>{preset}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Sleek 3-Step Live Progress Stepper + Skeleton Shimmer */}
      <AnimatePresence>
        {running && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-5 space-y-3 overflow-hidden border-t border-[#F3F4F6] pt-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {PROGRESS_STEPS.map((label, idx) => {
                const done = idx < activeStep;
                const current = idx === activeStep;
                return (
                  <div
                    key={label}
                    className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium transition ${
                      done
                        ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                        : current
                        ? 'border-[#DBEAFE] bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#9CA3AF]'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#047857]" />
                    ) : current ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#1D4ED8]" />
                    ) : (
                      <span className="font-mono-num flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-[#D1D5DB] text-[10px]">
                        {idx + 1}
                      </span>
                    )}
                    <span>{label}</span>
                  </div>
                );
              })}
            </div>
            <div className="cognita-shimmer h-1.5 w-full rounded-full" />
          </motion.div>
        )}
      </AnimatePresence>

      {errorMsg && (
        <div className="mt-4 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-2.5 text-xs font-medium text-[#BE123C]">
          {errorMsg}
        </div>
      )}
    </motion.section>
  );
}
