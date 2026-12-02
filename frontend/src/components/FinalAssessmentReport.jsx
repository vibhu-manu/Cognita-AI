import React, { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Award,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  AlertCircle,
  Lightbulb,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  RotateCcw,
  Sparkles,
  Loader2,
  Mic,
  Keyboard,
} from 'lucide-react';
import AnimatedNumber, { formatMarksValue } from './AnimatedNumber';

export const QUESTION_TYPE_META = {
  mcq: {
    label: 'MCQ',
    cls: 'border-[#DBEAFE] bg-[#EFF6FF] text-[#1D4ED8]',
  },
  descriptive: {
    label: 'Short Descriptive',
    cls: 'border-[#E5E7EB] bg-[#F9FAFB] text-[#374151]',
  },
  scenario: {
    label: 'Scenario / Case Study',
    cls: 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]',
  },
  fill_blank: {
    label: 'Fill-in-the-Blank',
    cls: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]',
  },
  code_output: {
    label: 'Code / Output Prediction',
    cls: 'border-[#C7D2FE] bg-[#EEF2FF] text-[#3730A3]',
  },
  hr: {
    label: 'HR Behavioral',
    cls: 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]',
  },
};

const ERROR_BADGES = {
  correct: {
    label: 'Strong Mastery',
    cls: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]',
  },
  partial_understanding: {
    label: 'Partial Understanding',
    cls: 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]',
  },
  conceptual_misconception: {
    label: 'Conceptual Misconception',
    cls: 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]',
  },
  factual_error: {
    label: 'Factual Inaccuracy',
    cls: 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]',
  },
  vague_or_off_topic: {
    label: 'Needs More Detail',
    cls: 'border-[#E5E7EB] bg-[#F3F4F6] text-[#4B5563]',
  },
};

export function QuestionStemRichText({ text }) {
  if (!text) return null;
  const parts = String(text).split(/(```[\s\S]*?```)/g);
  return (
    <div className="space-y-3">
      {parts.map((part, idx) => {
        if (part.startsWith('```') && part.endsWith('```')) {
          const inner = part.slice(3, -3).replace(/^[a-zA-Z0-9_+-]+\n/, '');
          return (
            <pre
              key={idx}
              className="overflow-x-auto rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 font-mono text-xs leading-relaxed text-[#111827]"
            >
              <code>{inner.trim()}</code>
            </pre>
          );
        }
        if (!part.trim()) return null;
        return (
          <p
            key={idx}
            className="font-display text-base font-bold leading-snug text-[#111827] sm:text-lg"
          >
            {part.trim()}
          </p>
        );
      })}
    </div>
  );
}

export function EvaluatingProgressCard({ totalCount = 1, answeredCount = 1 }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="cognita-card space-y-5 rounded-3xl p-7 sm:p-9"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#DBEAFE] bg-[#EFF6FF] text-[#1D4ED8]">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
          <div>
            <h3 className="font-display text-lg font-bold text-[#111827]">
              Evaluating Your Responses...
            </h3>
            <p className="text-xs sm:text-sm text-[#4B5563]">
              Grading {answeredCount} of {totalCount} items concurrently across semantic similarity,
              misconception detection, rubric depth, and mastery shifts.
            </p>
          </div>
        </div>

        <span className="font-mono-num rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8]">
          End-of-Test Diagnostic Engine
        </span>
      </div>

      <div className="space-y-2.5">
        <div className="cognita-shimmer h-2.5 w-full rounded-full" />
        <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-3">
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-xs font-medium text-[#4B5563]">
            1. Local MiniLM Cosine Alignment
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-xs font-medium text-[#4B5563]">
            2. Misconception &amp; Bloom Tagging
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-xs font-medium text-[#4B5563]">
            3. Rubric Marks &amp; Socratic Coaching
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function FinalScoreRing({ percentage }) {
  const prefersReducedMotion = useReducedMotion();
  const safe = Math.max(0, Math.min(100, Math.round(percentage || 0)));
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (safe / 100) * circumference;

  const strokeColor = safe >= 80 ? '#047857' : safe >= 50 ? '#1D4ED8' : '#BE123C';

  return (
    <div className="relative flex h-32 w-32 shrink-0 items-center justify-center">
      <svg className="h-32 w-32 -rotate-90" viewBox="0 0 120 120">
        <circle
          cx="60"
          cy="60"
          r={radius}
          stroke="#E5E7EB"
          strokeWidth="9"
          fill="transparent"
        />
        <motion.circle
          cx="60"
          cy="60"
          r={radius}
          stroke={strokeColor}
          strokeWidth="9"
          strokeLinecap="round"
          fill="transparent"
          strokeDasharray={circumference}
          initial={prefersReducedMotion ? false : { strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: prefersReducedMotion ? 0 : 1.4, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <div className="absolute text-center">
        <div className="font-mono-num text-2xl font-bold text-[#111827]">
          <AnimatedNumber value={safe} decimals={0} suffix="%" />
        </div>
        <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
          Final Score
        </span>
      </div>
    </div>
  );
}

function MiniBar({ label, score, color = 'bg-[#1D4ED8]' }) {
  const val = Math.max(0, Math.min(100, Math.round(score || 0)));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-[#4B5563]">{label}</span>
        <span className="font-mono-num font-bold text-[#111827]">{val}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${val}%` }}
          transition={{ duration: 0.65, ease: 'easeOut' }}
          className={`h-full rounded-full ${color}`}
        />
      </div>
    </div>
  );
}

function CitationsBlock({ citations = [] }) {
  const [open, setOpen] = useState(false);
  if (!citations || citations.length === 0) return null;

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF]"
      >
        <BookOpen className="h-3.5 w-3.5" />
        <span>
          {open ? 'Hide' : 'View'} {citations.length} Grounded Source{' '}
          {citations.length === 1 ? 'Passage' : 'Passages'}
        </span>
        {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>

      {open && (
        <div className="mt-2 space-y-2">
          {citations.map((cit) => {
            const isSlide = cit.filename?.toLowerCase().endsWith('.pptx');
            return (
              <div
                key={cit.chunk_id}
                className="rounded-xl border border-[#E5E7EB] bg-white p-3 text-xs text-[#4B5563]"
              >
                <div className="font-semibold text-[#111827]">
                  Passage #{cit.chunk_id} · {cit.filename}
                  {cit.page_num
                    ? ` (${isSlide ? `Slide ${cit.page_num}` : `Page ${cit.page_num}`})`
                    : ''}{' '}
                  · {cit.topic}
                </div>
                <p className="mt-1 leading-relaxed">{cit.text}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function FinalAssessmentReport({
  report,
  questions = [],
  title = 'Final Assessment Report',
  onPracticeWeakAreas,
  onStartNewSession,
  onGoToMastery,
}) {
  const summary = report?.summary || {};
  const results = report?.results || [];
  const questionMetaById = Object.fromEntries(
    questions.map((q) => [q.question_id, q])
  );

  // Default expand up to first 3 items or any incorrect/needs-work items (up to 4) so review feels rich immediately
  const [expandedMap, setExpandedMap] = useState(() => {
    const initial = {};
    results.forEach((r, i) => {
      if (i === 0 || (!r.is_correct && i < 4)) {
        initial[i] = true;
      }
    });
    return initial;
  });

  const toggleItem = (idx) => {
    setExpandedMap((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const expandAll = (val) => {
    const next = {};
    results.forEach((_, idx) => {
      next[idx] = val;
    });
    setExpandedMap(next);
  };

  const accuracyPct =
    summary.total_count > 0
      ? Math.round((summary.correct_count / summary.total_count) * 100)
      : 0;
  const weakTopics = summary.weak_topics || [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6"
    >
      {/* Top Executive Summary Card */}
      <div className="cognita-card overflow-hidden rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 border-b border-[#E5E7EB] pb-6 lg:flex-row lg:items-center">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <FinalScoreRing percentage={summary.overall_percentage} />

            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8]">
                <Award className="h-3.5 w-3.5" />
                <span>End-of-Test Diagnostic Evaluation</span>
              </span>
              <h2 className="font-editorial text-2xl font-medium tracking-tight text-[#111827] sm:text-3xl">
                {title}
              </h2>
              <p className="text-xs sm:text-sm text-[#4B5563]">
                Evaluated {summary.answered_count ?? summary.total_count} of {summary.total_count}{' '}
                questions · Longitudinal mastery profile updated automatically.
              </p>
            </div>
          </div>

          {/* Key Metric Pills */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#DBEAFE] bg-[#EFF6FF]/60 px-4 py-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#1E40AF]">
                Total Marks
              </div>
              <div className="font-mono-num mt-1 text-xl font-bold text-[#1D4ED8]">
                {formatMarksValue(summary.total_marks_awarded)}{' '}
                <span className="text-xs font-medium text-[#6B7280]">
                  / {summary.total_max_marks}
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/60 px-4 py-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#065F46]">
                Accuracy Rate
              </div>
              <div className="font-mono-num mt-1 text-xl font-bold text-[#047857]">
                {accuracyPct}%{' '}
                <span className="text-xs font-medium text-[#6B7280]">
                  ({summary.correct_count}/{summary.total_count})
                </span>
              </div>
            </div>

            <div className="col-span-2 rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3 sm:col-span-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Focus Areas
              </div>
              <div className="font-mono-num mt-1 text-xl font-bold text-[#111827]">
                {weakTopics.length}{' '}
                <span className="text-xs font-medium text-[#6B7280]">
                  {weakTopics.length === 1 ? 'topic' : 'topics'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Mastery Shifts Ribbon */}
        {summary.mastery_shifts?.length > 0 && (
          <div className="mt-5">
            <div className="text-xs font-bold uppercase tracking-wider text-[#6B7280]">
              Concept Mastery Shifts
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {summary.mastery_shifts.map((shift) => {
                const pos = shift.delta >= 0;
                return (
                  <div
                    key={shift.topic}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1.5 text-xs"
                  >
                    <span className="font-semibold text-[#111827]">{shift.topic}</span>
                    <span className="font-mono-num text-[#6B7280]">
                      {shift.before.toFixed(0)}% →{' '}
                      <strong className="text-[#1D4ED8]">{shift.after.toFixed(0)}%</strong>
                    </span>
                    <span
                      className={`font-mono-num rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        pos
                          ? 'bg-[#ECFDF5] text-[#047857]'
                          : 'bg-[#FFF1F2] text-[#BE123C]'
                      }`}
                    >
                      {pos ? '+' : ''}
                      {shift.delta.toFixed(0)}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Action Footer */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#F3F4F6] pt-5">
          <div className="flex flex-wrap items-center gap-2.5">
            {onPracticeWeakAreas && (
              <button
                type="button"
                onClick={() => onPracticeWeakAreas(weakTopics)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-[0_1px_2px_rgba(29,78,216,0.22)] transition hover:bg-[#1E40AF]"
              >
                <Sparkles className="h-4 w-4" />
                <span>Practice Weak Areas Now →</span>
              </button>
            )}

            {onStartNewSession && (
              <button
                type="button"
                onClick={onStartNewSession}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#111827] transition hover:bg-[#F9FAFB]"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#4B5563]" />
                <span>Start New Test</span>
              </button>
            )}
          </div>

          {onGoToMastery && (
            <button
              type="button"
              onClick={onGoToMastery}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#047857] transition hover:bg-[#D1FAE5]"
            >
              <span>Open Mastery Dashboard</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Expandable Question-by-Question Review */}
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h3 className="font-display text-base font-bold text-[#111827]">
            Question-by-Question Diagnostic Review ({results.length})
          </h3>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#1D4ED8]">
            <button type="button" onClick={() => expandAll(true)} className="hover:underline">
              Expand All
            </button>
            <span className="text-[#D1D5DB]">•</span>
            <button type="button" onClick={() => expandAll(false)} className="hover:underline">
              Collapse All
            </button>
          </div>
        </div>

        {results.map((item, idx) => {
          const isOpen = Boolean(expandedMap[idx]);
          const qMeta = questionMetaById[item.question_id] || {};
          const rawType = qMeta.question_subtype && qMeta.question_subtype !== 'mcq'
            ? qMeta.question_subtype
            : item.question_type || 'descriptive';
          const typeBadge = QUESTION_TYPE_META[rawType] || QUESTION_TYPE_META.descriptive;
          const isMCQ = item.question_type === 'mcq';
          const isHR = item.question_type === 'hr';
          const s1 = item.stage1_similarity || {};
          const s2 = item.stage2_classification || {};
          const s3 = item.stage3_evaluation || {};
          const errBadge = ERROR_BADGES[s2.error_category] || ERROR_BADGES.vague_or_off_topic;
          const refSimPct = Math.round((s1.answer_to_reference_sim || 0) * 100);
          const srcSimPct = Math.round((s1.answer_to_source_sim || 0) * 100);
          const options = item.options?.length ? item.options : qMeta.options || [];

          return (
            <div key={idx} className="cognita-card overflow-hidden rounded-2xl">
              <button
                type="button"
                onClick={() => toggleItem(idx)}
                className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-[#F9FAFB]"
              >
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
                  <span className="font-mono-num flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F3F4F6] text-xs font-bold text-[#111827]">
                    Q{idx + 1}
                  </span>

                  {item.unanswered ? (
                    <AlertCircle className="h-4 w-4 shrink-0 text-[#9CA3AF]" />
                  ) : item.is_correct ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#047857]" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-[#BE123C]" />
                  )}

                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${typeBadge.cls}`}
                  >
                    {typeBadge.label}
                  </span>

                  <span className="rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#4B5563]">
                    {item.topic}
                  </span>

                  <span className="truncate text-sm font-semibold text-[#111827]">
                    {item.question_text || qMeta.question_text}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  <span
                    className={`font-mono-num rounded-full border px-2.5 py-1 text-xs font-bold ${
                      item.is_correct
                        ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                        : item.marks_awarded > 0
                        ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
                        : 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]'
                    }`}
                  >
                    {formatMarksValue(item.marks_awarded)} / {item.max_marks} Marks
                  </span>
                  {isOpen ? (
                    <ChevronUp className="h-4 w-4 text-[#6B7280]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#6B7280]" />
                  )}
                </div>
              </button>

              <AnimatePresence>
                {isOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.22 }}
                    className="border-t border-[#F3F4F6] bg-[#F9FAFB]/70 px-5 py-5 space-y-4"
                  >
                    <QuestionStemRichText text={item.question_text || qMeta.question_text} />

                    {/* MCQ Review Body */}
                    {isMCQ && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {options.map((opt) => {
                            const isCorrectOpt = opt.label === item.correct_option;
                            const isChosenOpt = opt.label === item.selected_option;
                            let cls = 'border-[#E5E7EB] bg-white text-[#4B5563]';
                            if (isCorrectOpt) {
                              cls = 'border-[#047857] bg-[#ECFDF5] text-[#065F46] font-semibold';
                            } else if (isChosenOpt && !item.is_correct) {
                              cls = 'border-[#BE123C] bg-[#FFF1F2] text-[#9F1239] font-semibold';
                            }
                            return (
                              <div
                                key={opt.label}
                                className={`flex items-start justify-between gap-2 rounded-xl border p-3 text-xs ${cls}`}
                              >
                                <div className="flex items-start gap-2">
                                  <span className="font-mono-num font-bold">{opt.label}.</span>
                                  <span>{opt.text}</span>
                                </div>
                                {isCorrectOpt && (
                                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#047857]" />
                                )}
                                {isChosenOpt && !isCorrectOpt && (
                                  <XCircle className="h-4 w-4 shrink-0 text-[#BE123C]" />
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {!item.is_correct && s2.misconception_summary && (
                          <div className="rounded-xl border border-[#FECDD3] bg-white p-3.5 text-xs text-[#9F1239]">
                            <strong className="font-bold text-[#BE123C]">
                              Diagnostic Insight:{' '}
                            </strong>
                            {s2.misconception_summary}
                          </div>
                        )}
                      </div>
                    )}

                    {/* HR Behavioral Review Body */}
                    {isHR && (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 font-semibold text-[#4B5563]">
                            {item.input_mode === 'text' ? (
                              <>
                                <Keyboard className="h-3 w-3 text-[#1D4ED8]" />
                                <span>Typed Response</span>
                              </>
                            ) : (
                              <>
                                <Mic className="h-3 w-3 text-[#1D4ED8]" />
                                <span>
                                  Spoken Response
                                  {item.delivery_metrics?.wpm
                                    ? ` · ${item.delivery_metrics.wpm} WPM`
                                    : ''}
                                </span>
                              </>
                            )}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                              Your Response
                            </div>
                            <p className="mt-1.5 text-xs leading-relaxed text-[#111827]">
                              {item.student_answer || 'Unanswered'}
                            </p>
                          </div>
                          <div className="rounded-xl border border-[#DBEAFE] bg-white p-3.5">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8]">
                              Polished STAR Model Answer
                            </div>
                            <p className="mt-1.5 text-xs leading-relaxed text-[#374151]">
                              {item.polished_model_answer || item.reference_answer}
                            </p>
                          </div>
                        </div>

                        {!item.unanswered && (
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5">
                              <MiniBar
                                label="Confidence & Poise"
                                score={item.confidence_score}
                                color="bg-[#1D4ED8]"
                              />
                            </div>
                            <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5">
                              <MiniBar
                                label="Clarity & Tone"
                                score={item.communication_clarity}
                                color="bg-[#047857]"
                              />
                            </div>
                            <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5">
                              <MiniBar
                                label="STAR Structure"
                                score={item.star_structure_score}
                                color="bg-[#B45309]"
                              />
                            </div>
                          </div>
                        )}

                        {item.motivational_feedback && (
                          <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5]/80 p-3.5 text-xs leading-relaxed text-[#065F46]">
                            <strong className="font-bold text-[#047857]">Coach&apos;s Note: </strong>
                            {item.motivational_feedback}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Open-Ended (Descriptive / Scenario / Fill-Blank / Code-Output) Review Body */}
                    {!isMCQ && !isHR && (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${errBadge.cls}`}
                          >
                            {errBadge.label}
                          </span>
                          {s2.detected_bloom_level && (
                            <span className="rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#1D4ED8]">
                              Bloom: {s2.detected_bloom_level}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                              Your Answer
                            </div>
                            <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-[#111827]">
                              {item.student_answer || 'Unanswered'}
                            </p>
                          </div>

                          <div className="rounded-xl border border-[#A7F3D0] bg-white p-3.5">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-[#047857]">
                              Ideal Reference Answer
                            </div>
                            <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-[#374151]">
                              {item.reference_answer || qMeta.reference_answer}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          <div className="rounded-xl border border-[#E5E7EB] bg-white p-4 space-y-2.5">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                              Semantic Alignment (MiniLM)
                            </div>
                            <MiniBar
                              label="Answer vs. Ideal Reference"
                              score={refSimPct}
                              color="bg-[#1D4ED8]"
                            />
                            <MiniBar
                              label="Source Grounding"
                              score={srcSimPct}
                              color="bg-[#047857]"
                            />
                            {s2.misconception_summary && (
                              <div className="mt-2 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] p-2.5 text-xs text-[#9F1239]">
                                <strong>Misconception:</strong> {s2.misconception_summary}
                              </div>
                            )}
                          </div>

                          <div className="rounded-xl border border-[#E5E7EB] bg-white p-4 space-y-2.5">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                              Rubric Breakdown
                            </div>
                            <MiniBar
                              label="Conceptual Accuracy"
                              score={s3.conceptual_accuracy}
                              color="bg-[#1D4ED8]"
                            />
                            <MiniBar
                              label="Completeness"
                              score={s3.completeness}
                              color="bg-[#047857]"
                            />
                            <MiniBar
                              label="Reasoning Clarity"
                              score={s3.reasoning_clarity}
                              color="bg-[#B45309]"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Shared Socratic Hint + Grounded Explanation + RAG Citations */}
                    {!isHR && (s3.socratic_hint || s3.targeted_explanation) && (
                      <div className="rounded-xl border border-[#E5E7EB] bg-white p-4 space-y-2">
                        {s3.socratic_hint && (
                          <div className="flex items-start gap-2 text-xs text-[#1E40AF]">
                            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
                            <span>
                              <strong>Socratic Hint:</strong> {s3.socratic_hint}
                            </span>
                          </div>
                        )}
                        {s3.targeted_explanation && (
                          <p className="border-t border-[#F3F4F6] pt-2 text-xs leading-relaxed text-[#4B5563]">
                            <strong className="text-[#111827]">Explanation: </strong>
                            {s3.targeted_explanation}
                          </p>
                        )}
                        <CitationsBlock citations={item.rag_citations} />
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}
