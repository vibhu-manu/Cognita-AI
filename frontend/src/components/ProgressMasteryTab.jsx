import React, { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Award,
  CheckCircle2,
  Target,
  BookCheck,
  ArrowRight,
  RefreshCw,
  AlertTriangle,
  Sparkles,
  Download,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  CartesianGrid,
} from 'recharts';
import { api } from '../api';
import AnimatedNumber, { formatMarksValue } from './AnimatedNumber';

function getBarColor(score) {
  if (score >= 80) return '#047857'; // Forest Emerald
  if (score >= 50) return '#B45309'; // Warm Ochre
  return '#BE123C'; // Muted Crimson
}

function truncateTopicLabel(label = '') {
  return label.length > 22 ? `${label.slice(0, 21)}…` : label;
}

const QUESTION_TYPE_LABELS = {
  mcq: 'MCQ',
  descriptive: 'Short Descriptive',
  scenario: 'Scenario / Case Study',
  fill_blank: 'Fill-in-the-Blank',
  code_output: 'Code / Output',
  hr: 'HR Behavioral',
};

function MasteryTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0].payload;
  return (
    <div className="rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 shadow-[0_10px_28px_-8px_rgba(15,23,42,0.14)]">
      <div className="font-display text-xs font-bold text-[#111827]">{item.topic}</div>
      <div className="mt-1 flex items-center gap-3 text-xs">
        <span className="font-mono-num font-semibold text-[#1D4ED8]">
          {Number(item.mastery_score).toFixed(1)}% mastery
        </span>
        <span className="text-[#6B7280]">
          {item.attempts_count} {item.attempts_count === 1 ? 'attempt' : 'attempts'}
        </span>
      </div>
    </div>
  );
}

const FRIENDLY_ERROR_LABELS = {
  correct: {
    text: 'Strong Mastery',
    cls: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]',
  },
  partial_understanding: {
    text: 'Partial Understanding',
    cls: 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]',
  },
  conceptual_misconception: {
    text: 'Misconception',
    cls: 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]',
  },
  factual_error: {
    text: 'Factual Inaccuracy',
    cls: 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]',
  },
  vague_or_off_topic: {
    text: 'Needs Detail',
    cls: 'border-[#E5E7EB] bg-[#F3F4F6] text-[#4B5563]',
  },
};

function escapeHtml(str = '') {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function downloadStudyReport(profile) {
  const generatedAt = new Date().toLocaleString();
  const safeFileSlug = (profile.name || 'Learner').replace(/[^a-z0-9]+/gi, '_');

  const topicRows = (profile.topic_mastery || [])
    .map(
      (t) => `
      <tr>
        <td><strong>${escapeHtml(t.topic)}</strong></td>
        <td>${Number(t.mastery_score).toFixed(1)}%</td>
        <td>${t.attempts_count}</td>
        <td>${escapeHtml((t.common_misconceptions || []).join('; ') || 'None')}</td>
      </tr>`
    )
    .join('');

  const attemptRows = (profile.attempt_history || [])
    .map(
      (a) => `
      <tr>
        <td>${escapeHtml(a.topic)}</td>
        <td>${escapeHtml(QUESTION_TYPE_LABELS[a.question_type] || 'Descriptive')}</td>
        <td>${escapeHtml(a.question_text)}</td>
        <td><strong>${formatMarksValue(a.marks_awarded)} / ${a.max_marks ?? 5}</strong></td>
        <td>${Number(a.score).toFixed(0)}%</td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Cognita Study Report — ${escapeHtml(profile.name)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #F9FAFB; color: #111827; margin: 0; padding: 40px 24px; }
    .sheet { max-width: 880px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 16px; padding: 36px; }
    .brand { color: #1D4ED8; font-weight: 700; font-size: 13px; letter-spacing: 0.06em; text-transform: uppercase; }
    h1 { margin: 6px 0 4px; font-size: 26px; }
    .meta { color: #6B7280; font-size: 13px; margin-bottom: 24px; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 28px; }
    .kpi { border: 1px solid #E5E7EB; border-radius: 12px; padding: 14px; background: #F9FAFB; }
    .kpi-label { font-size: 11px; color: #6B7280; font-weight: 600; text-transform: uppercase; }
    .kpi-val { font-size: 22px; font-weight: 700; margin-top: 4px; color: #111827; }
    h2 { font-size: 16px; margin: 26px 0 10px; border-bottom: 1px solid #E5E7EB; padding-bottom: 6px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 9px 10px; border-bottom: 1px solid #F3F4F6; vertical-align: top; }
    th { color: #6B7280; font-weight: 600; font-size: 11px; text-transform: uppercase; background: #F9FAFB; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="brand">Cognita · Adaptive Mastery Report</div>
    <h1>${escapeHtml(profile.name)}</h1>
    <div class="meta">Generated ${escapeHtml(generatedAt)}</div>

    <div class="kpis">
      <div class="kpi">
        <div class="kpi-label">Overall Readiness</div>
        <div class="kpi-val">${Number(profile.overall_readiness_score).toFixed(0)}%</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Marks Earned</div>
        <div class="kpi-val">${formatMarksValue(profile.marks_earned)} / ${profile.total_possible_marks || 0}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Topics Mastered</div>
        <div class="kpi-val">${(profile.topic_mastery || []).filter((t) => t.mastery_score >= 80).length} / ${(profile.topic_mastery || []).length}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Focus Areas (&lt;70%)</div>
        <div class="kpi-val">${(profile.knowledge_gaps || []).length}</div>
      </div>
    </div>

    <h2>Mastery & Misconceptions by Concept</h2>
    <table>
      <thead><tr><th>Topic</th><th>Mastery</th><th>Attempts</th><th>Recorded Misconceptions</th></tr></thead>
      <tbody>${topicRows || '<tr><td colspan="4">No practiced topics yet.</td></tr>'}</tbody>
    </table>

    <h2>Recent Evaluated Responses</h2>
    <table>
      <thead><tr><th>Topic</th><th>Type</th><th>Question</th><th>Marks</th><th>Score</th></tr></thead>
      <tbody>${attemptRows || '<tr><td colspan="5">No responses recorded yet.</td></tr>'}</tbody>
    </table>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Cognita_Study_Report_${safeFileSlug}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function ProgressMasteryTab({
  activeStudentId,
  refreshTrigger,
  onPracticeTopic,
  onGoToPractice,
  onRefreshDocuments,
}) {
  const prefersReducedMotion = useReducedMotion();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [toastLabel, setToastLabel] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  const toastTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const triggerToast = (msg) => {
    setToastLabel(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastLabel(null);
    }, 2400);
  };

  const loadProfile = async ({ manual = false } = {}) => {
    if (!activeStudentId) return;
    if (manual) {
      if (refreshing || loading) return;
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMsg(null);

    try {
      const [data] = await Promise.all([
        api.getStudentProfile(activeStudentId, manual),
        manual && onRefreshDocuments ? onRefreshDocuments() : Promise.resolve(),
      ]);
      setProfile(data);

      if (manual) {
        triggerToast('Updated just now');
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadProfile({ manual: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStudentId, refreshTrigger]);

  if (!activeStudentId) {
    return (
      <div className="cognita-card rounded-2xl p-12 text-center text-sm text-[#6B7280]">
        Sign in to view your mastery analytics.
      </div>
    );
  }

  if (loading && !profile) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="cognita-card rounded-2xl p-5 space-y-3">
              <div className="cognita-shimmer h-4 w-28 rounded" />
              <div className="cognita-shimmer h-8 w-20 rounded-lg" />
              <div className="cognita-shimmer h-3 w-36 rounded" />
            </div>
          ))}
        </div>
        <div className="cognita-card rounded-2xl p-6">
          <div className="cognita-shimmer h-64 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (!profile && errorMsg) {
    return (
      <div className="rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] p-6 text-sm text-[#BE123C]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => loadProfile({ manual: true })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#FECDD3] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#BE123C]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  if (!profile) return null;

  const masteredCount = profile.topic_mastery.filter((t) => t.mastery_score >= 80).length;
  const focusCount = profile.knowledge_gaps.length;
  const completedQuestions = profile.topic_mastery.reduce(
    (sum, item) => sum + item.attempts_count,
    0
  );
  const marksEarned = Number(profile.marks_earned || 0);
  const totalPossibleMarks = Number(profile.total_possible_marks || 0);
  const readinessPct = Math.max(0, Math.min(100, Number(profile.overall_readiness_score || 0)));

  const focusItems = profile.topic_mastery.filter(
    (t) => t.mastery_score < 70 || (t.common_misconceptions || []).length > 0
  );

  const chartHeight = Math.max(270, profile.topic_mastery.length * 48 + 30);

  return (
    <div className="space-y-8">
      {/* Dedicated Animated Readiness Ribbon Hero Banner (2.4s smooth sweep) */}
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="cognita-card relative overflow-hidden rounded-3xl p-6 sm:p-8"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-gradient-to-br from-[#DBEAFE]/70 via-[#ECFDF5]/50 to-transparent blur-3xl"
        />

        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Longitudinal Concept Telemetry</span>
            </span>

            <div className="mt-3 flex flex-wrap items-center gap-3">
              <h1 className="font-editorial text-3xl font-medium tracking-tight text-[#111827] sm:text-4xl">
                Progress &amp; Mastery
              </h1>
              {totalPossibleMarks > 0 && (
                <span className="font-mono-num inline-flex items-center gap-1.5 rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1 text-xs font-bold text-[#1D4ED8]">
                  <Award className="h-3.5 w-3.5" />
                  Marks Earned: {formatMarksValue(marksEarned)} / {totalPossibleMarks}
                </span>
              )}
            </div>

            <p className="mt-1.5 text-sm text-[#4B5563]">
              Concept readiness, recurring misconceptions, and longitudinal response history for{' '}
              <strong className="font-semibold text-[#111827]">{profile.name}</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Status Toast Pill */}
            <AnimatePresence>
              {toastLabel && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.94, x: 6 }}
                  animate={{ opacity: 1, scale: 1, x: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.2 }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-xs font-semibold text-[#047857]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#047857]" />
                  <span>{toastLabel}</span>
                </motion.span>
              )}
            </AnimatePresence>

            <button
              type="button"
              onClick={() => downloadStudyReport(profile)}
              className="cognita-card inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#4B5563] transition hover:border-[#D1D5DB] hover:bg-[#F9FAFB] hover:text-[#111827]"
            >
              <Download className="h-3.5 w-3.5 text-[#1D4ED8]" />
              <span>Download Study Report</span>
            </button>

            <button
              type="button"
              disabled={loading || refreshing}
              onClick={() => loadProfile({ manual: true })}
              className="cognita-card inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-[#111827] transition hover:border-[#D1D5DB] hover:bg-[#F9FAFB] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#1D4ED8] ${refreshing ? 'animate-spin' : ''}`}
              />
              <span>{refreshing ? 'Refreshing...' : 'Refresh Progress'}</span>
            </button>
          </div>
        </div>

        {/* Animated 2.4s Readiness Ribbon */}
        <div className="relative mt-6 rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#4B5563]">
              Composite Readiness Trajectory (Target ≥ 70% Mastery)
            </span>
            <span className="font-mono-num font-bold text-[#1D4ED8]">
              <AnimatedNumber value={readinessPct} decimals={1} suffix="%" /> Readiness
            </span>
          </div>

          <div className="relative mt-2.5 h-3 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
            <motion.div
              initial={prefersReducedMotion ? false : { width: 0 }}
              animate={{ width: `${readinessPct}%` }}
              transition={{ duration: prefersReducedMotion ? 0 : 2.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative h-full rounded-full bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#047857]"
            >
              {!prefersReducedMotion && readinessPct > 0 && (
                <motion.span
                  animate={{ x: ['-100%', '220%'] }}
                  transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                  className="pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/45 to-transparent"
                />
              )}
            </motion.div>

            {/* 70% Target Marker */}
            <div
              title="70% Mastery Threshold"
              style={{ left: '70%' }}
              className="pointer-events-none absolute inset-y-0 w-0.5 bg-[#B45309]/70"
            />
          </div>
        </div>
      </motion.section>

      {/* Inline Error Banner if a manual refresh failed */}
      {errorMsg && (
        <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs font-medium text-[#BE123C]">
          {errorMsg}
        </div>
      )}

      {/* 4 Executive KPI Cards with Staggered Reveal & Animated Numbers */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="cognita-card rounded-2xl p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#6B7280]">Overall Readiness</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DBEAFE] bg-[#EFF6FF] text-[#1D4ED8]">
              <Award className="h-4 w-4" />
            </div>
          </div>
          <div className="font-mono-num mt-3 text-3xl font-bold text-[#111827]">
            <AnimatedNumber value={profile.overall_readiness_score} decimals={0} suffix="%" />
          </div>
          <p className="mt-1 text-xs text-[#6B7280]">Mean across practiced concepts</p>
        </motion.div>

        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="cognita-card rounded-2xl p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#6B7280]">Topics Mastered</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="font-mono-num mt-3 text-3xl font-bold text-[#047857]">
            <AnimatedNumber value={masteredCount} decimals={0} />
            <span className="text-base font-medium text-[#9CA3AF]">
              /{profile.topic_mastery.length}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#6B7280]">80%+ mastery threshold met</p>
        </motion.div>

        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="cognita-card rounded-2xl p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#6B7280]">Focus Areas (&lt; 70%)</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]">
              <Target className="h-4 w-4" />
            </div>
          </div>
          <div className="font-mono-num mt-3 text-3xl font-bold text-[#111827]">
            <AnimatedNumber value={focusCount} decimals={0} />
          </div>
          <p className="mt-1 text-xs text-[#6B7280]">Prioritized in adaptive practice</p>
        </motion.div>

        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.32, ease: [0.22, 1, 0.36, 1] }}
          className="cognita-card rounded-2xl p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#6B7280]">Questions Completed</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DBEAFE] bg-[#EFF6FF] text-[#1D4ED8]">
              <BookCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="font-mono-num mt-3 text-3xl font-bold text-[#111827]">
            <AnimatedNumber value={completedQuestions} decimals={0} />
          </div>
          <p className="mt-1 text-xs text-[#6B7280]">Evaluated across all formats</p>
        </motion.div>
      </div>

      {/* Horizontal Topic Mastery Chart + Knowledge Gaps */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="cognita-card rounded-2xl p-6 lg:col-span-7"
        >
          <div>
            <h2 className="font-display text-lg font-bold text-[#111827]">Mastery by Concept</h2>
            <p className="text-xs text-[#6B7280]">
              Emerald (≥80% Mastered) · Ochre (50–79% Developing) · Crimson (&lt;50% Needs Foundation)
            </p>
          </div>

          {profile.topic_mastery.length === 0 ? (
            <div className="mt-8 flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] p-6 text-center">
              <Sparkles className="h-6 w-6 text-[#1D4ED8]" />
              <p className="mt-2 text-sm font-semibold text-[#111827]">
                No topic scores recorded yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-[#6B7280]">
                Enter any topic or complete a diagnostic test to map your baseline mastery.
              </p>
              <button
                type="button"
                onClick={onGoToPractice}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1E40AF]"
              >
                <span>Open Exam &amp; Practice Studio</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="mt-5 w-full" style={{ height: `${chartHeight}px` }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={profile.topic_mastery}
                  layout="vertical"
                  margin={{ top: 28, right: 24, left: 8, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tick={{ fill: '#6B7280', fontSize: 11 }}
                    axisLine={{ stroke: '#E5E7EB' }}
                    tickLine={false}
                    unit="%"
                  />
                  <YAxis
                    type="category"
                    dataKey="topic"
                    width={170}
                    tickFormatter={truncateTopicLabel}
                    tick={{ fill: '#111827', fontSize: 12, fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<MasteryTooltip />} cursor={{ fill: '#F3F4F6' }} />
                  <ReferenceLine
                    x={70}
                    stroke="#B45309"
                    strokeDasharray="4 4"
                    label={{
                      value: '70% Mastery',
                      fill: '#B45309',
                      fontSize: 10,
                      fontWeight: 600,
                      position: 'top',
                    }}
                  />
                  <Bar dataKey="mastery_score" radius={[0, 6, 6, 0]} maxBarSize={26}>
                    {profile.topic_mastery.map((entry, i) => (
                      <Cell key={i} fill={getBarColor(entry.mastery_score)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </motion.div>

        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="cognita-card rounded-2xl p-6 lg:col-span-5"
        >
          <h2 className="font-display text-lg font-bold text-[#111827]">
            Knowledge Gaps &amp; Misconceptions
          </h2>
          <p className="mt-0.5 text-xs text-[#6B7280]">
            Targeted practice generates remedial questions tailored to these exact gaps.
          </p>

          <div className="mt-4 space-y-3">
            {focusItems.length === 0 ? (
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-6 text-center text-xs text-[#6B7280]">
                {profile.topic_mastery.length === 0
                  ? 'Gaps and recurring misconceptions identified during practice will appear here.'
                  : 'Every practiced topic is at 70% mastery or above with zero active misconceptions.'}
              </div>
            ) : (
              focusItems.map((item) => (
                <div
                  key={item.topic}
                  className="cognita-card-interactive rounded-xl p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-[#111827]">
                      {item.topic}
                    </span>
                    <span
                      className={`font-mono-num rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                        item.mastery_score < 50
                          ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]'
                          : 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
                      }`}
                    >
                      {item.mastery_score.toFixed(0)}%
                    </span>
                  </div>

                  {item.common_misconceptions?.length > 0 && (
                    <div className="mt-2.5 space-y-1.5">
                      {item.common_misconceptions.map((misc, i) => (
                        <div
                          key={i}
                          className="flex items-start gap-2 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] p-2.5 text-xs text-[#9F1239]"
                        >
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#BE123C]" />
                          <span>{misc}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      onClick={() => onPracticeTopic(item.topic)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1E40AF]"
                    >
                      <span>Practice This Topic</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </motion.div>
      </div>

      {/* Recent Responses Table with Marks Column */}
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="cognita-card rounded-2xl p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[#111827]">Recent Responses</h2>
            <p className="text-xs text-[#6B7280]">
              Chronological record of your evaluated answers, marks awarded, and diagnostic outcomes.
            </p>
          </div>
          {totalPossibleMarks > 0 && (
            <span className="font-mono-num text-xs font-semibold text-[#4B5563]">
              Cumulative: {formatMarksValue(marksEarned)} / {totalPossibleMarks} Marks
            </span>
          )}
        </div>

        {profile.attempt_history.length === 0 ? (
          <div className="mt-4 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-6 text-center text-xs text-[#6B7280]">
            No responses submitted yet.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#6B7280]">
                  <th className="pb-3 pr-4 font-semibold">Topic</th>
                  <th className="pb-3 pr-4 font-semibold">Question</th>
                  <th className="pb-3 pr-4 font-semibold">Format</th>
                  <th className="pb-3 pr-4 font-semibold">Diagnosis</th>
                  <th className="pb-3 pr-4 font-semibold">Marks</th>
                  <th className="pb-3 text-right font-semibold">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {profile.attempt_history.map((att) => {
                  const badge =
                    FRIENDLY_ERROR_LABELS[att.error_type] ||
                    FRIENDLY_ERROR_LABELS.vague_or_off_topic;
                  return (
                    <tr key={att.attempt_id} className="text-[#4B5563] hover:bg-[#F9FAFB]">
                      <td className="py-3.5 pr-4 font-semibold text-[#111827]">{att.topic}</td>
                      <td
                        className="max-w-sm truncate py-3.5 pr-4 text-[#4B5563]"
                        title={att.question_text}
                      >
                        {att.question_text}
                      </td>
                      <td className="py-3.5 pr-4">
                        <span className="rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-0.5 text-[11px] font-medium text-[#4B5563]">
                          {QUESTION_TYPE_LABELS[att.question_type] || 'Descriptive'}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                        >
                          {badge.text}
                        </span>
                      </td>
                      <td className="font-mono-num py-3.5 pr-4 font-semibold text-[#1D4ED8]">
                        {formatMarksValue(att.marks_awarded)} / {att.max_marks ?? 5}
                      </td>
                      <td className="font-mono-num py-3.5 text-right font-bold text-[#111827]">
                        {att.score.toFixed(0)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </motion.section>
    </div>
  );
}
