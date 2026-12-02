import React, { useState, useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Brain,
  Code2,
  Mic,
  MicOff,
  Keyboard,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Loader2,
  CheckCircle2,
  Minus,
  Plus,
  Clock,
  RefreshCw,
  Send,
  ClipboardCheck,
} from 'lucide-react';
import { api } from '../api';
import FinalAssessmentReport, {
  EvaluatingProgressCard,
  QUESTION_TYPE_META,
  QuestionStemRichText,
} from './FinalAssessmentReport';

const APTITUDE_TOPICS = [
  'Quantitative Aptitude',
  'Logical Reasoning',
  'Verbal Ability',
  'Data Interpretation',
  'Probability',
  'Permutations & Combinations',
  'Time & Work',
  'Number Series',
  'Profit, Loss & Interest',
  'Clocks, Calendars & Puzzles',
];

const TECHNICAL_SUBJECTS = [
  'NLP',
  'DSA',
  'OS',
  'Java',
  'ML',
  'AI',
  'CN',
  'SQL',
  'DBMS',
  'System Design',
  'Python & OOP',
];

const FILLER_REGEX = /\b(um+|uh+|like|basically|actually|literally)\b/gi;

function Min15CountSelector({ value, onChange, disabled }) {
  const presets = [15, 20, 25, 30];
  const safe = Math.min(30, Math.max(15, Number(value) || 15));

  const clampSet = (val) => {
    const num = Number(val);
    if (Number.isNaN(num)) return;
    onChange(Math.min(30, Math.max(15, Math.round(num))));
  };

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <div className="inline-flex items-center rounded-xl border border-[#E5E7EB] bg-white p-0.5">
        {presets.map((p) => (
          <button
            key={p}
            type="button"
            disabled={disabled}
            onClick={() => clampSet(p)}
            className={`font-mono-num rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              safe === p
                ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                : 'text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            {p}
          </button>
        ))}
      </div>

      <div className="inline-flex items-center rounded-xl border border-[#E5E7EB] bg-white">
        <button
          type="button"
          disabled={disabled || safe <= 15}
          onClick={() => clampSet(safe - 1)}
          aria-label="Decrease question count"
          className="px-2 py-1.5 text-[#4B5563] transition hover:bg-[#F9FAFB] disabled:opacity-35"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="font-mono-num w-9 text-center text-xs font-bold text-[#111827]">
          {safe}
        </span>
        <button
          type="button"
          disabled={disabled || safe >= 30}
          onClick={() => clampSet(safe + 1)}
          aria-label="Increase question count"
          className="px-2 py-1.5 text-[#4B5563] transition hover:bg-[#F9FAFB] disabled:opacity-35"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function AnimatedThreeRoundStepper({ activeRound, reduced }) {
  const steps = [
    { id: 'aptitude', num: '01', label: 'Aptitude', sub: '15–30 Fresh Qs', icon: Brain },
    { id: 'technical', num: '02', label: 'Technical', sub: 'NLP, DSA & CS', icon: Code2 },
    { id: 'hr', num: '03', label: 'HR Confidence', sub: 'Speak or Type', icon: Mic },
  ];

  return (
    <div className="pointer-events-none hidden items-center gap-2 rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB]/90 px-4 py-3 xl:flex">
      {steps.map((st, idx) => {
        const Icon = st.icon;
        const isCurrent = activeRound === st.id;
        return (
          <React.Fragment key={st.id}>
            <motion.div
              initial={reduced ? false : { opacity: 0, scale: 0.9, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.65, delay: idx * 0.45, ease: [0.22, 1, 0.36, 1] }}
              className={`relative flex items-center gap-2.5 rounded-xl border px-3 py-2 transition ${
                isCurrent
                  ? 'border-[#1D4ED8] bg-white shadow-[0_6px_20px_-8px_rgba(29,78,216,0.28)]'
                  : 'border-[#E5E7EB] bg-white/80'
              }`}
            >
              {!reduced && isCurrent && (
                <motion.span
                  animate={{ scale: [1, 1.08, 1], opacity: [0.35, 0, 0.35] }}
                  transition={{ duration: 2.6, repeat: Infinity }}
                  className="absolute inset-0 rounded-xl border border-[#1D4ED8]"
                />
              )}
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
                  isCurrent
                    ? 'border-[#DBEAFE] bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280]'
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <div className="font-display text-xs font-bold text-[#111827]">
                  <span className="font-mono-num mr-1 text-[10px] text-[#1D4ED8]">{st.num}</span>
                  {st.label}
                </div>
                <div className="text-[10px] text-[#6B7280]">{st.sub}</div>
              </div>
            </motion.div>

            {idx < steps.length - 1 && (
              <svg width="34" height="14" viewBox="0 0 34 14" className="shrink-0 overflow-visible">
                <line x1="2" y1="7" x2="32" y2="7" stroke="#E5E7EB" strokeWidth="2" strokeLinecap="round" />
                <motion.line
                  x1="2"
                  y1="7"
                  x2="32"
                  y2="7"
                  stroke="#1D4ED8"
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

export default function InterviewPrepTab({
  activeStudentId,
  initialRound = 'aptitude',
  onEvaluationCompleted,
  onGoToMastery,
}) {
  const prefersReducedMotion = useReducedMotion();
  const [activeRound, setActiveRound] = useState(initialRound); // 'aptitude' | 'technical' | 'hr'
  const [aptitudeCount, setAptitudeCount] = useState(15);
  const [selectedAptitudeTopics, setSelectedAptitudeTopics] = useState([...APTITUDE_TOPICS.slice(0, 8)]);

  const [techCount, setTechCount] = useState(15);
  const [selectedTechSubjects, setSelectedTechSubjects] = useState([...TECHNICAL_SUBJECTS.slice(0, 9)]);

  const [hrCount, setHrCount] = useState(5);

  const [generating, setGenerating] = useState(false);
  const [submittingBatch, setSubmittingBatch] = useState(false);
  const [batchReport, setBatchReport] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  const [sessionData, setSessionData] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(0);

  // MCQ selection map (editable freely until End-of-Test Submit)
  const [selectedOptions, setSelectedOptions] = useState({});

  // HR Coach states (Speak with Mic OR Type Answer)
  const [hrTranscripts, setHrTranscripts] = useState({});
  const [hrInputModes, setHrInputModes] = useState({}); // { [qid]: 'voice' | 'text' }
  const [hrDurationMap, setHrDurationMap] = useState({}); // { [qid]: seconds }
  const [isRecording, setIsRecording] = useState(false);
  const [voiceWarning, setVoiceWarning] = useState(null);

  const recognitionRef = useRef(null);
  const timerIntervalRef = useRef(null);
  const arenaTopRef = useRef(null);

  useEffect(() => {
    if (initialRound) {
      setActiveRound(initialRound);
    }
  }, [initialRound]);

  useEffect(() => {
    return () => {
      stopVoiceRecording();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopVoiceRecording = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    setIsRecording(false);
  };

  const toggleVoiceRecording = (questionId) => {
    setVoiceWarning(null);
    if (isRecording) {
      stopVoiceRecording();
      return;
    }

    const SpeechRecognition =
      typeof window !== 'undefined' &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);

    if (!SpeechRecognition) {
      setVoiceWarning(
        'Browser speech recognition is unavailable here—switch to "Type Answer" or use Chrome, Edge, or Safari on macOS.'
      );
      return;
    }

    setHrInputModes((prev) => ({ ...prev, [questionId]: 'voice' }));

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.continuous = true;

    recognition.onresult = (event) => {
      let chunk = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        if (event.results[i].isFinal) {
          chunk += event.results[i][0].transcript;
        }
      }
      if (chunk.trim()) {
        setHrTranscripts((prev) => {
          const cur = (prev[questionId] || '').trim();
          return {
            ...prev,
            [questionId]: cur ? `${cur} ${chunk.trim()}` : chunk.trim(),
          };
        });
      }
    };

    recognition.onerror = () => stopVoiceRecording();
    recognition.onend = () => stopVoiceRecording();

    recognitionRef.current = recognition;
    setIsRecording(true);
    timerIntervalRef.current = setInterval(() => {
      setHrDurationMap((prev) => ({
        ...prev,
        [questionId]: (prev[questionId] || 0) + 1,
      }));
    }, 1000);
    recognition.start();
  };

  const toggleChip = (item, list, setter) => {
    if (list.includes(item)) {
      if (list.length === 1) return;
      setter(list.filter((x) => x !== item));
    } else {
      setter([...list, item]);
    }
  };

  const handleGenerateRound = async (roundOverride, customSubjects = null) => {
    const targetRound = roundOverride || activeRound;
    if (!activeStudentId) return;

    stopVoiceRecording();
    setGenerating(true);
    setBatchReport(null);
    setErrorMsg(null);

    const count =
      targetRound === 'aptitude'
        ? Math.max(15, aptitudeCount)
        : targetRound === 'technical'
        ? Math.max(15, techCount)
        : hrCount;

    const subjects =
      customSubjects ||
      (targetRound === 'aptitude'
        ? selectedAptitudeTopics
        : targetRound === 'technical'
        ? selectedTechSubjects
        : null);

    try {
      const res = await api.generateInterviewRound({
        student_id: activeStudentId,
        round_type: targetRound,
        num_questions: count,
        subjects,
      });
      setSessionData(res);
      setCurrentIndex(0);
      setSelectedOptions({});
      setHrTranscripts({});
      setHrInputModes({});
      setHrDurationMap({});
      setTimeout(
        () => arenaTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
        100
      );
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setGenerating(false);
    }
  };

  const insertSampleHRAnswer = (q) => {
    const sample =
      `In my pre-final year capstone project relating to ${q.topic}, our three-person team faced a tight two-week deadline when our primary dataset pipeline failed validation. ` +
      `I took ownership of redesigning the ingestion workflow, wrote automated schema checks, and coordinated daily 15-minute syncs so everyone stayed unblocked. ` +
      `As a result, we delivered three days ahead of schedule with 94% model accuracy and presented our findings to the department panel.`;
    setHrTranscripts((prev) => ({ ...prev, [q.question_id]: sample }));
  };

  const questions = sessionData?.questions || [];
  const activeQ = questions[currentIndex] || null;

  const isQuestionAnswered = (q) => {
    if (!q) return false;
    if (q.question_type === 'hr') {
      return Boolean((hrTranscripts[q.question_id] || '').trim());
    }
    return Boolean(selectedOptions[q.question_id]);
  };

  const answeredCount = questions.filter(isQuestionAnswered).length;
  const totalMarks = questions.reduce((sum, q) => sum + Number(q.max_marks || 2), 0);

  const handleSubmitInterviewTest = async () => {
    if (!activeStudentId || questions.length === 0 || submittingBatch) return;
    stopVoiceRecording();
    setSubmittingBatch(true);
    setErrorMsg(null);

    try {
      const submissions = questions.map((q) => {
        if (q.question_type === 'hr') {
          const text = (hrTranscripts[q.question_id] || '').trim();
          const mode = hrInputModes[q.question_id] || 'text';
          const dur = Number(hrDurationMap[q.question_id] || 0);
          const words = text ? text.split(/\s+/).length : 0;
          const fillers = (text.match(FILLER_REGEX) || []).length;
          const computedWpm =
            mode === 'voice' && dur >= 2 && words > 0
              ? Math.round((words / dur) * 60)
              : 0;

          return {
            question_id: q.question_id,
            question_type: 'hr',
            transcript: text,
            input_mode: mode,
            wpm: computedWpm,
            filler_count: fillers,
            duration_seconds: mode === 'voice' ? dur : 0,
            question_text: q.question_text,
            topic: q.topic,
            reference_answer: q.reference_answer,
          };
        }

        return {
          question_id: q.question_id,
          question_type: 'mcq',
          selected_option: selectedOptions[q.question_id] || null,
          question_text: q.question_text,
          topic: q.topic,
          reference_answer: q.reference_answer,
          bloom_level: q.bloom_level,
        };
      });

      const report = await api.evaluateBatch({
        student_id: activeStudentId,
        submissions,
      });
      setBatchReport(report);
      if (onEvaluationCompleted) onEvaluationCompleted();
      setTimeout(
        () => arenaTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
        80
      );
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmittingBatch(false);
    }
  };

  // Active HR question telemetry
  const currentTranscript = activeQ ? hrTranscripts[activeQ.question_id] || '' : '';
  const currentHrMode = activeQ ? hrInputModes[activeQ.question_id] || 'voice' : 'voice';
  const currentRecSec = activeQ ? hrDurationMap[activeQ.question_id] || 0 : 0;
  const liveWords = currentTranscript.trim()
    ? currentTranscript.trim().split(/\s+/).length
    : 0;
  const liveFillers = (currentTranscript.match(FILLER_REGEX) || []).length;
  const liveWpm =
    currentRecSec >= 3 && liveWords > 0
      ? Math.round((liveWords / currentRecSec) * 60)
      : 0;

  const ROUND_CARDS = [
    {
      id: 'aptitude',
      title: 'Aptitude & Reasoning',
      badge: 'Min 15 Qs · Non-Repeating',
      desc: 'Quant, Logical Reasoning, Verbal, DI, Probability, Permutations & Series.',
      icon: Brain,
      accent: 'text-[#1D4ED8] bg-[#EFF6FF] border-[#DBEAFE]',
    },
    {
      id: 'technical',
      title: 'Technical Core Round',
      badge: '15–30 Qs · NLP, Code & CS',
      desc: 'NLP, DSA, OS, Java, ML, AI, CN, SQL, DBMS, System Design & OOP with code challenges.',
      icon: Code2,
      accent: 'text-[#047857] bg-[#ECFDF5] border-[#A7F3D0]',
    },
    {
      id: 'hr',
      title: 'HR Confidence Coach',
      badge: 'Speak OR Type · STAR',
      desc: 'Use your microphone or type freely—evaluates poise, clarity, tone & STAR structure.',
      icon: Mic,
      accent: 'text-[#B45309] bg-[#FFFBEB] border-[#FDE68A]',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Dedicated Animated Interview Preparation Hero Banner (2.4s stepper reveal) */}
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="cognita-card relative overflow-hidden rounded-3xl p-6 sm:p-8"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-14 h-60 w-60 rounded-full bg-gradient-to-bl from-[#DBEAFE]/70 via-[#EFF6FF]/40 to-transparent blur-3xl"
        />

        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Domain A · Placement &amp; Career Readiness</span>
            </span>
            <h1 className="font-editorial mt-3.5 text-3xl font-medium tracking-tight text-[#111827] sm:text-4xl">
              Interview Preparation Studio
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
              Complete full-length Aptitude sets, Technical rounds with code/scenario questions,
              and voice-or-text HR interviews—evaluated comprehensively at the end of your round.
            </p>
          </div>

          <AnimatedThreeRoundStepper
            activeRound={activeRound}
            reduced={prefersReducedMotion}
          />
        </div>

        {/* 3 Interactive Round Cards */}
        <div className="relative mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          {ROUND_CARDS.map((card) => {
            const Icon = card.icon;
            const selected = activeRound === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => {
                  stopVoiceRecording();
                  setActiveRound(card.id);
                  setErrorMsg(null);
                }}
                className={`flex flex-col justify-between rounded-2xl border p-5 text-left transition ${
                  selected
                    ? 'border-[#1D4ED8] bg-[#EFF6FF]/45 ring-2 ring-[#1D4ED8]/15'
                    : 'border-[#E5E7EB] bg-[#F9FAFB] hover:border-[#D1D5DB] hover:bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-xl border ${card.accent}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="font-mono-num rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#4B5563]">
                      {card.badge}
                    </span>
                  </div>
                  <h3 className="font-display mt-3.5 text-base font-bold text-[#111827]">
                    {card.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#4B5563]">{card.desc}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Round Configuration Panel */}
        <div className="relative mt-6 rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-5">
          {activeRound === 'aptitude' && (
            <div className="space-y-4">
              <div>
                <h4 className="font-display text-sm font-bold text-[#111827]">
                  Configure Aptitude &amp; Reasoning Round
                </h4>
                <p className="text-xs text-[#6B7280]">
                  Fresh, non-repeating placement questions with randomized A–D options evaluated at
                  the end of your test.
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {APTITUDE_TOPICS.map((t) => {
                  const on = selectedAptitudeTopics.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() =>
                        toggleChip(t, selectedAptitudeTopics, setSelectedAptitudeTopics)
                      }
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                        on
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] font-semibold text-[#1D4ED8]'
                          : 'border-[#E5E7EB] bg-white text-[#6B7280] hover:text-[#111827]'
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <Min15CountSelector
                  value={aptitudeCount}
                  onChange={setAptitudeCount}
                  disabled={generating}
                />

                <button
                  type="button"
                  disabled={generating || submittingBatch}
                  onClick={() => handleGenerateRound('aptitude')}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_1px_2px_rgba(29,78,216,0.22)] transition hover:bg-[#1E40AF] disabled:opacity-55"
                >
                  {generating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Generating {aptitudeCount} Fresh Qs...</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-4 w-4" />
                      <span>Start Fresh {aptitudeCount}-Question Aptitude Test</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {activeRound === 'technical' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-display text-sm font-bold text-[#111827]">
                    Configure Technical Interview Round
                  </h4>
                  <p className="text-xs text-[#6B7280]">
                    Includes conceptual MCQs, Code/Output Prediction, Scenarios &amp; Fill-in-Blank
                    across NLP and core CS domains.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTechSubjects([...TECHNICAL_SUBJECTS])}
                  className="text-xs font-semibold text-[#1D4ED8] hover:underline"
                >
                  Select All {TECHNICAL_SUBJECTS.length} Subjects
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {TECHNICAL_SUBJECTS.map((subj) => {
                  const on = selectedTechSubjects.includes(subj);
                  return (
                    <button
                      key={subj}
                      type="button"
                      onClick={() =>
                        toggleChip(subj, selectedTechSubjects, setSelectedTechSubjects)
                      }
                      className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition ${
                        on
                          ? 'border-[#047857] bg-[#ECFDF5] text-[#047857]'
                          : 'border-[#E5E7EB] bg-white text-[#6B7280] hover:text-[#111827]'
                      }`}
                    >
                      {subj}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <Min15CountSelector
                  value={techCount}
                  onChange={setTechCount}
                  disabled={generating}
                />

                <button
                  type="button"
                  disabled={generating || submittingBatch}
                  onClick={() => handleGenerateRound('technical')}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_1px_2px_rgba(29,78,216,0.22)] transition hover:bg-[#1E40AF] disabled:opacity-55"
                >
                  {generating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Building {techCount} Technical Qs...</span>
                    </>
                  ) : (
                    <>
                      <span>Start {techCount}-Question Technical Test</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {activeRound === 'hr' && (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h4 className="font-display text-sm font-bold text-[#111827]">
                  HR &amp; Behavioral Confidence Coach (Speak OR Type)
                </h4>
                <p className="text-xs text-[#6B7280]">
                  Speak with your microphone or type your answers—both modes evaluate Confidence,
                  Clarity, Tone &amp; STAR Structure fairly at the end of the round.
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <select
                  value={hrCount}
                  disabled={generating}
                  onChange={(e) => setHrCount(Number(e.target.value))}
                  className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2.5 text-xs font-semibold text-[#111827]"
                >
                  <option value={4}>4 HR Prompts</option>
                  <option value={5}>5 HR Prompts</option>
                  <option value={6}>6 HR Prompts</option>
                  <option value={8}>8 HR Prompts</option>
                </select>

                <button
                  type="button"
                  disabled={generating || submittingBatch}
                  onClick={() => handleGenerateRound('hr')}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_1px_2px_rgba(29,78,216,0.22)] transition hover:bg-[#1E40AF] disabled:opacity-55"
                >
                  {generating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Preparing HR Prompts...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      <span>Launch HR Interview Round</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-2.5 text-xs font-medium text-[#BE123C]">
            {errorMsg}
          </div>
        )}
      </motion.section>

      {/* Shimmer Skeleton while Generating */}
      {generating && (
        <div className="cognita-card space-y-4 rounded-2xl p-6">
          <div className="cognita-shimmer h-6 w-48 rounded-lg" />
          <div className="cognita-shimmer h-12 w-full rounded-xl" />
          <div className="cognita-shimmer h-36 w-full rounded-xl" />
        </div>
      )}

      {/* Active Round Arena OR Evaluating Progress OR Final Assessment Report */}
      {!generating && sessionData && questions.length > 0 && (
        <div ref={arenaTopRef} className="space-y-5">
          {submittingBatch ? (
            <EvaluatingProgressCard
              totalCount={questions.length}
              answeredCount={answeredCount}
            />
          ) : batchReport ? (
            <FinalAssessmentReport
              report={batchReport}
              questions={questions}
              title={
                sessionData.round_type === 'aptitude'
                  ? 'Aptitude & Reasoning Assessment Report'
                  : sessionData.round_type === 'technical'
                  ? 'Technical Interview Assessment Report'
                  : 'HR & Behavioral Confidence Report'
              }
              onPracticeWeakAreas={(weakTopics) =>
                handleGenerateRound(
                  sessionData.round_type,
                  weakTopics && weakTopics.length > 0 ? weakTopics : null
                )
              }
              onStartNewSession={() => handleGenerateRound(sessionData.round_type)}
              onGoToMastery={onGoToMastery}
            />
          ) : (
            activeQ && (
              <>
                {/* Top Question Palette & Submit Bar */}
                <div className="cognita-card rounded-2xl px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono-num text-xs font-bold text-[#111827]">
                        Question {currentIndex + 1} of {questions.length}
                      </span>
                      <span className="text-[#D1D5DB]">•</span>
                      <span className="font-mono-num text-xs font-semibold text-[#047857]">
                        {answeredCount} of {questions.length} Answered
                      </span>
                      <span className="text-[#D1D5DB]">•</span>
                      <span className="font-mono-num text-xs text-[#6B7280]">
                        Total: {totalMarks} Marks
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={answeredCount === 0 || submittingBatch}
                      onClick={handleSubmitInterviewTest}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#047857] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#065F46] disabled:opacity-45"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      <span>Submit Full Test &amp; Evaluate</span>
                    </button>
                  </div>

                  {/* Clickable Numbered Question Palette */}
                  <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                    {questions.map((qItem, idx) => {
                      const answered = isQuestionAnswered(qItem);
                      const isCur = idx === currentIndex;
                      return (
                        <button
                          key={qItem.question_id}
                          type="button"
                          onClick={() => {
                            stopVoiceRecording();
                            setCurrentIndex(idx);
                          }}
                          title={`Question ${idx + 1}: ${answered ? 'Answered' : 'Unanswered'}`}
                          className={`font-mono-num flex h-8 min-w-[30px] items-center justify-center rounded-lg px-2 text-xs font-semibold transition ${
                            isCur
                              ? 'bg-[#1D4ED8] text-white shadow-xs'
                              : answered
                              ? 'border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                              : 'border border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280] hover:border-[#D1D5DB] hover:text-[#111827]'
                          }`}
                        >
                          {idx + 1}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#F3F4F6]">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${(answeredCount / questions.length) * 100}%` }}
                      transition={{ duration: 0.3 }}
                      className="h-full rounded-full bg-[#047857]"
                    />
                  </div>
                </div>

                {/* Active Question Card */}
                <motion.div
                  key={activeQ.question_id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24 }}
                  className="cognita-card rounded-2xl p-6 sm:p-7"
                >
                  {(() => {
                    const styleKey =
                      activeQ.question_subtype && activeQ.question_subtype !== 'mcq'
                        ? activeQ.question_subtype
                        : activeQ.question_type || 'mcq';
                    const typeBadge = QUESTION_TYPE_META[styleKey] || QUESTION_TYPE_META.mcq;

                    return (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-num rounded-full bg-[#F3F4F6] px-3 py-1 text-xs font-semibold text-[#111827]">
                            Q{currentIndex + 1}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${typeBadge.cls}`}
                          >
                            {typeBadge.label}
                          </span>
                          <span className="rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8]">
                            {activeQ.topic}
                          </span>
                        </div>

                        <span className="font-mono-num rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1 text-xs font-bold text-[#1D4ED8]">
                          {activeQ.max_marks} {activeQ.max_marks === 1 ? 'Mark' : 'Marks'}
                        </span>
                      </div>
                    );
                  })()}

                  <div className="mt-4">
                    <QuestionStemRichText text={activeQ.question_text} />
                  </div>

                  {/* ------------------------------------------------------------- */}
                  {/* Mode 1: HR Confidence Coach (Speak with Mic OR Type Answer)    */}
                  {/* ------------------------------------------------------------- */}
                  {activeQ.question_type === 'hr' ? (
                    <div className="mt-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF]/60 px-4 py-2.5 text-xs text-[#1E40AF]">
                        <span>
                          <strong>Coaching Cue:</strong> {activeQ.why_this_question}
                        </span>

                        {/* Segmented Toggle: Speak with Mic | Type Answer */}
                        <div className="inline-flex rounded-xl border border-[#DBEAFE] bg-white p-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              setHrInputModes((prev) => ({
                                ...prev,
                                [activeQ.question_id]: 'voice',
                              }))
                            }
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                              currentHrMode === 'voice'
                                ? 'bg-[#1D4ED8] text-white shadow-2xs'
                                : 'text-[#4B5563] hover:text-[#111827]'
                            }`}
                          >
                            <Mic className="h-3.5 w-3.5" />
                            <span>Speak with Mic</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              stopVoiceRecording();
                              setHrInputModes((prev) => ({
                                ...prev,
                                [activeQ.question_id]: 'text',
                              }));
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                              currentHrMode === 'text'
                                ? 'bg-[#1D4ED8] text-white shadow-2xs'
                                : 'text-[#4B5563] hover:text-[#111827]'
                            }`}
                          >
                            <Keyboard className="h-3.5 w-3.5" />
                            <span>Type Answer</span>
                          </button>
                        </div>
                      </div>

                      {/* Voice Control Strip (shown when Speak with Mic is active) */}
                      {currentHrMode === 'voice' && (
                        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
                          <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={() => toggleVoiceRecording(activeQ.question_id)}
                              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition ${
                                isRecording
                                  ? 'bg-[#BE123C] hover:bg-[#9F1239]'
                                  : 'bg-[#1D4ED8] hover:bg-[#1E40AF]'
                              }`}
                            >
                              {isRecording ? (
                                <>
                                  <MicOff className="h-4 w-4" />
                                  <span>Stop Speaking</span>
                                </>
                              ) : (
                                <>
                                  <Mic className="h-4 w-4" />
                                  <span>Start Speaking</span>
                                </>
                              )}
                            </button>

                            {isRecording && (
                              <div
                                className="flex h-7 items-center gap-1 px-2"
                                aria-label="Recording active"
                              >
                                {[0.4, 0.9, 0.6, 1.0, 0.5, 0.85, 0.45, 0.75].map((peak, bIdx) => (
                                  <motion.span
                                    key={bIdx}
                                    animate={{
                                      height: ['6px', `${Math.round(peak * 24)}px`, '6px'],
                                    }}
                                    transition={{
                                      duration: 0.65,
                                      delay: bIdx * 0.07,
                                      repeat: Infinity,
                                      ease: 'easeInOut',
                                    }}
                                    className="w-1 rounded-full bg-[#BE123C]"
                                  />
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono-num inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 font-semibold text-[#111827]">
                              <Clock className="h-3.5 w-3.5 text-[#1D4ED8]" />
                              {Math.floor(currentRecSec / 60)}:
                              {String(currentRecSec % 60).padStart(2, '0')}
                            </span>
                            <span className="font-mono-num rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 font-semibold text-[#111827]">
                              {liveWpm > 0 ? `${liveWpm} WPM` : `${liveWords} words`}
                            </span>
                            <span
                              className={`font-mono-num rounded-lg border px-2.5 py-1 font-semibold ${
                                liveFillers > 2
                                  ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
                                  : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                              }`}
                            >
                              Fillers: {liveFillers}
                            </span>
                          </div>
                        </div>
                      )}

                      {voiceWarning && (
                        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-xs text-[#B45309]">
                          {voiceWarning}
                        </div>
                      )}

                      {/* Response Textarea (works identically for both Voice transcript editing & Type Answer) */}
                      <div>
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#6B7280]">
                            {currentHrMode === 'text'
                              ? 'Written STAR Response (evaluated on poise, clarity & structure — zero audio penalty)'
                              : 'Spoken Transcript (you can also edit or type directly)'}
                          </span>
                          <div className="flex items-center gap-3">
                            <span className="font-mono-num text-xs text-[#6B7280]">
                              {liveWords} {liveWords === 1 ? 'word' : 'words'}
                            </span>
                            <button
                              type="button"
                              onClick={() => insertSampleHRAnswer(activeQ)}
                              className="text-xs font-semibold text-[#1D4ED8] hover:underline"
                            >
                              Insert sample STAR response
                            </button>
                          </div>
                        </div>

                        <textarea
                          rows={5}
                          placeholder={
                            currentHrMode === 'text'
                              ? 'Type your behavioral story clearly using Situation, Task, Action, and measurable Result...'
                              : "Click 'Start Speaking' above to dictate, or type/refine your story here..."
                          }
                          value={currentTranscript}
                          onChange={(e) => {
                            const val = e.target.value;
                            setHrTranscripts((prev) => ({
                              ...prev,
                              [activeQ.question_id]: val,
                            }));
                            if (!hrInputModes[activeQ.question_id] && !isRecording) {
                              setHrInputModes((prev) => ({
                                ...prev,
                                [activeQ.question_id]: 'text',
                              }));
                            }
                          }}
                          className="w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 text-sm leading-relaxed text-[#111827] placeholder-[#9CA3AF] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                  ) : (
                    /* ------------------------------------------------------------- */
                    /* Mode 2: Aptitude & Technical Blind MCQ Card                   */
                    /* ------------------------------------------------------------- */
                    <div className="mt-5 grid grid-cols-1 gap-3">
                      {(activeQ.options || []).map((opt) => {
                        const chosen = selectedOptions[activeQ.question_id];
                        const isSelected = chosen === opt.label;

                        return (
                          <motion.button
                            key={opt.label}
                            type="button"
                            whileHover={{ y: -1 }}
                            whileTap={{ scale: 0.995 }}
                            onClick={() =>
                              setSelectedOptions((prev) => ({
                                ...prev,
                                [activeQ.question_id]: opt.label,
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
                                className={`font-mono-num mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs font-bold ${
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
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
                            )}
                          </motion.button>
                        );
                      })}
                    </div>
                  )}

                  {/* Bottom Navigation Footer (Previous / Next / Submit Full Test) */}
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#F3F4F6] pt-4">
                    <button
                      type="button"
                      disabled={currentIndex === 0}
                      onClick={() => {
                        stopVoiceRecording();
                        setCurrentIndex((i) => Math.max(0, i - 1));
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-4 py-2.5 text-xs font-semibold text-[#4B5563] transition hover:bg-[#F9FAFB] hover:text-[#111827] disabled:opacity-40"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Previous</span>
                    </button>

                    <div className="flex items-center gap-2.5">
                      {currentIndex < questions.length - 1 ? (
                        <button
                          type="button"
                          onClick={() => {
                            stopVoiceRecording();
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
                          onClick={handleSubmitInterviewTest}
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
              </>
            )
          )}
        </div>
      )}
    </div>
  );
}
