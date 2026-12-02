import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Sparkles,
  TrendingUp,
  UploadCloud,
  PenTool,
  Target,
  CheckCircle2,
  AlertCircle,
  Lightbulb,
  Mic,
  FileSearch,
} from 'lucide-react';
import CognitaLogo from './CognitaLogo';

function ConceptGraphAmbientSVG({ reduced }) {
  const edges = [
    { d: 'M 42 74 C 120 34, 198 42, 268 88', color: '#1D4ED8', delay: 0.15 },
    { d: 'M 268 88 C 338 134, 412 118, 488 64', color: '#047857', delay: 0.45 },
    { d: 'M 88 268 C 176 226, 232 146, 268 88', color: '#1D4ED8', delay: 0.7 },
    { d: 'M 268 88 C 310 184, 386 244, 472 262', color: '#047857', delay: 0.95 },
  ];

  const nodes = [
    { cx: 42, cy: 74, label: 'RAG', color: '#1D4ED8', delay: 0.1 },
    { cx: 268, cy: 88, label: 'Mastery', color: '#047857', delay: 0.55 },
    { cx: 488, cy: 64, label: 'STAR', color: '#1D4ED8', delay: 0.85 },
    { cx: 88, cy: 268, label: 'DSA', color: '#1D4ED8', delay: 1.05 },
    { cx: 472, cy: 262, label: 'Rubric', color: '#047857', delay: 1.25 },
  ];

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 530 320"
      className="pointer-events-none absolute -inset-x-6 -inset-y-8 -z-0 h-[calc(100%+4rem)] w-[calc(100%+3rem)] opacity-85"
    >
      <defs>
        <radialGradient id="cobaltNodeGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="emeraldNodeGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#047857" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#047857" stopOpacity="0" />
        </radialGradient>
      </defs>

      {edges.map((edge, idx) => (
        <g key={idx}>
          <path
            d={edge.d}
            fill="none"
            stroke="#E5E7EB"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <motion.path
            d={edge.d}
            fill="none"
            stroke={edge.color}
            strokeWidth="2"
            strokeLinecap="round"
            initial={reduced ? false : { pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 0.45 }}
            transition={{
              duration: reduced ? 0 : 1.75,
              delay: reduced ? 0 : edge.delay,
              ease: [0.16, 1, 0.3, 1],
            }}
          />
        </g>
      ))}

      {nodes.map((node, idx) => (
        <motion.g
          key={node.label}
          initial={reduced ? false : { opacity: 0, scale: 0.5 }}
          animate={
            reduced
              ? { opacity: 1, scale: 1 }
              : { opacity: 1, scale: 1, y: [0, idx % 2 === 0 ? -4 : 4, 0] }
          }
          transition={{
            opacity: { duration: 0.5, delay: node.delay },
            scale: { duration: 0.5, delay: node.delay },
            y: { duration: 4.5 + idx * 0.4, repeat: Infinity, ease: 'easeInOut' },
          }}
        >
          <circle
            cx={node.cx}
            cy={node.cy}
            r="20"
            fill={node.color === '#047857' ? 'url(#emeraldNodeGlow)' : 'url(#cobaltNodeGlow)'}
          />
          <circle
            cx={node.cx}
            cy={node.cy}
            r="5.5"
            fill="#FFFFFF"
            stroke={node.color}
            strokeWidth="2.5"
          />
        </motion.g>
      ))}
    </svg>
  );
}

function HeroInteractiveVisual({ reduced }) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setStep((prev) => (prev + 1) % 3);
    }, 3800);
    return () => clearInterval(id);
  }, []);

  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference * (1 - 0.88);

  return (
    <div className="relative mx-auto w-full max-w-lg">
      {/* Subtle architectural cobalt & emerald ambient tint */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-6 rounded-[36px] bg-gradient-to-tr from-[#DBEAFE]/65 via-[#ECFDF5]/45 to-transparent blur-2xl"
      />

      {/* Floating Neural Concept-Graph SVG (2.5s reveal + gentle ambient motion) */}
      <ConceptGraphAmbientSVG reduced={reduced} />

      {/* Floating Concept Badges */}
      <motion.div
        initial={reduced ? false : { opacity: 0, y: -12 }}
        animate={reduced ? { opacity: 1 } : { opacity: 1, y: [0, -4, 0] }}
        transition={{
          opacity: { duration: 0.6, delay: 0.85 },
          y: { duration: 5, repeat: Infinity, ease: 'easeInOut' },
        }}
        className="pointer-events-none relative mb-3 flex items-center justify-between gap-2 px-1"
      >
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DBEAFE] bg-white/95 px-3 py-1 text-[11px] font-semibold text-[#1D4ED8] shadow-2xs">
          <span className="h-1.5 w-1.5 rounded-full bg-[#1D4ED8]" />
          Placement Interviews · 3 Rounds
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A7F3D0] bg-white/95 px-3 py-1 text-[11px] font-semibold text-[#047857] shadow-2xs">
          <span className="h-1.5 w-1.5 rounded-full bg-[#047857]" />
          University Finals · End-of-Test Grading
        </span>
      </motion.div>

      <motion.div
        initial={reduced ? false : { opacity: 0, y: 18, scale: 0.97 }}
        animate={reduced ? { opacity: 1, y: 0, scale: 1 } : { opacity: 1, y: [0, -4, 0], scale: 1 }}
        transition={{
          opacity: { duration: 0.75, delay: 0.3, ease: [0.16, 1, 0.3, 1] },
          scale: { duration: 0.75, delay: 0.3, ease: [0.16, 1, 0.3, 1] },
          y: { duration: 6, delay: 1.1, repeat: Infinity, ease: 'easeInOut' },
        }}
        className="relative z-10 overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-[0_18px_50px_-14px_rgba(15,23,42,0.1)]"
      >
        {/* Card Header */}
        <div className="flex items-center justify-between border-b border-[#F3F4F6] pb-4">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#1D4ED8]" />
            <span className="text-xs font-semibold tracking-tight text-[#111827]">
              End-of-Test Diagnostic Preview · Optimization
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {[0, 1, 2].map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setStep(idx)}
                aria-label={`Preview stage ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  step === idx ? 'w-6 bg-[#1D4ED8]' : 'w-2 bg-[#E5E7EB] hover:bg-[#D1D5DB]'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Prompt Card */}
        <div className="mt-4 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#1D4ED8]">
            <span>Gradient Descent Dynamics</span>
            <span className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[10px] text-[#B45309]">
              Scenario / Case Study
            </span>
          </div>
          <p className="mt-1 text-xs font-medium text-[#111827]">
            Why can an overly large learning rate prevent a neural network from converging?
          </p>
        </div>

        {/* 3-Step Animated Preview */}
        <div className="mt-4 min-h-[224px]">
          <AnimatePresence mode="wait">
            {step === 0 && (
              <motion.div
                key="step-0"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.3 }}
                className="space-y-3"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#4B5563]">
                    1. Answer full test freely (speak or type)
                  </span>
                  <span className="font-mono-num rounded-md bg-[#F3F4F6] px-2 py-0.5 text-[11px] text-[#4B5563]">
                    Q5 of 5
                  </span>
                </div>
                <div className="rounded-xl border border-[#DBEAFE] bg-white p-4">
                  <p className="text-sm leading-relaxed text-[#111827]">
                    “Gradient descent steps opposite the slope to reduce loss. If the step size is
                    too big, weights change drastically at each iteration instead of settling.”
                    <motion.span
                      animate={{ opacity: [1, 0, 1] }}
                      transition={{ duration: 0.9, repeat: Infinity }}
                      className="ml-0.5 inline-block h-4 w-0.5 bg-[#1D4ED8] align-middle"
                    />
                  </p>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#6B7280]">
                    <Mic className="h-3.5 w-3.5 text-[#1D4ED8]" /> Voice or text response
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#047857] px-3 py-1.5 text-xs font-semibold text-white">
                    Submit Full Test →
                  </span>
                </div>
              </motion.div>
            )}

            {step === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.3 }}
                className="space-y-3"
              >
                <div className="text-xs font-medium text-[#4B5563]">
                  2. Final report pinpoints exact conceptual gap
                </div>

                <div className="flex items-center gap-4 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
                  <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
                    <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
                      <circle
                        cx="40"
                        cy="40"
                        r={radius}
                        stroke="#E5E7EB"
                        strokeWidth="6"
                        fill="transparent"
                      />
                      <motion.circle
                        cx="40"
                        cy="40"
                        r={radius}
                        stroke="#1D4ED8"
                        strokeWidth="6"
                        strokeLinecap="round"
                        fill="transparent"
                        strokeDasharray={circumference}
                        initial={{ strokeDashoffset: circumference }}
                        animate={{ strokeDashoffset: targetOffset }}
                        transition={{ duration: 0.9, ease: 'easeOut' }}
                      />
                    </svg>
                    <div className="absolute text-center">
                      <span className="font-mono-num text-sm font-bold text-[#111827]">88%</span>
                      <span className="block text-[9px] font-medium text-[#6B7280]">Score</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-semibold text-[#B45309]">
                      <AlertCircle className="h-3 w-3" />
                      Partial Understanding · 4.5 / 5 Marks
                    </span>
                    <div>
                      <span className="inline-block rounded-md border border-[#FECDD3] bg-[#FFF1F2] px-2 py-0.5 text-[11px] font-medium text-[#BE123C]">
                        Missing: Valley Overshooting &amp; Divergence
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] p-3 text-xs text-[#1E40AF]">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
                  <span>
                    <strong>Socratic Hint:</strong> What happens to the loss if a single step jumps
                    completely across the valley onto a higher opposite slope?
                  </span>
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.3 }}
                className="space-y-3.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#4B5563]">
                    3. Mastery updates &amp; weak areas targeted next
                  </span>
                  <span className="font-mono-num font-semibold text-[#047857]">
                    48% → 79% (+31%)
                  </span>
                </div>

                <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#111827]">
                    <span>Topic Mastery · Gradient Descent</span>
                    <span className="font-mono-num text-[#047857]">79%</span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
                    <motion.div
                      initial={{ width: '48%' }}
                      animate={{ width: '79%' }}
                      transition={{ duration: 0.85, ease: 'easeOut' }}
                      className="h-full rounded-full bg-[#047857]"
                    />
                  </div>
                </div>

                <motion.div
                  initial={{ opacity: 0, x: 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.18, duration: 0.35 }}
                  className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5]/70 p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#047857]">
                      <Sparkles className="h-3.5 w-3.5" />
                      Adaptive Remediation Ready
                    </span>
                    <span className="rounded-full border border-[#A7F3D0] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#047857]">
                      Code / Output
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#111827]">
                    “Your training loss jumps 0.4 → 2.1 → 9.8 over three epochs. Which cosine decay
                    schedule stabilizes optimization?”
                  </p>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}

const BENTO_STEPS = [
  {
    step: '01',
    icon: UploadCloud,
    accent: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#DBEAFE]',
    title: 'Pick Interview Round or Syllabus Topic',
    description:
      'Launch 15–30 question Placement Rounds, use AI Suggest Topics for any university subject, or upload your own PPTX slides and PDFs.',
  },
  {
    step: '02',
    icon: PenTool,
    accent: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
    title: 'Complete Full Test Without Spoilers',
    description:
      'Navigate freely with the numbered question palette across MCQs, Code Output, Scenarios, Fill-in-Blanks, and Speak-or-Type HR prompts.',
  },
  {
    step: '03',
    icon: Target,
    accent: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    title: 'Review End-of-Test Diagnostic Report',
    description:
      'Inspect total marks, rubric bars, Socratic hints, and passage citations—then loop directly into weak areas until every concept crosses 80%.',
  },
];

const FEATURE_HIGHLIGHTS = [
  {
    icon: Sparkles,
    title: 'AI Topic Suggestion Engine',
    text: 'Type any broad subject and instantly unlock 8–10 clickable sub-topic pills to customize your paper.',
  },
  {
    icon: FileSearch,
    title: 'Slide & Page-Cited Feedback',
    text: 'Explanations cite exact passages and slide numbers from your uploaded PPTX and PDF materials.',
  },
  {
    icon: Mic,
    title: 'Speak or Type HR Coach',
    text: 'Practice behavioral prompts aloud with live WPM telemetry or type answers with zero audio penalty.',
  },
  {
    icon: TrendingUp,
    title: 'Longitudinal Mastery Tracking',
    text: 'Track readiness across concepts, monitor recurring misconceptions, and export HTML study reports.',
  },
];

export default function LandingPage({
  currentUser,
  onStartLearning,
  onSignIn,
  onTrySampleLesson,
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="min-h-screen bg-[#F9FAFB] text-[#111827]">
      {/* Executive Sticky Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <CognitaLogo size="md" />

          <nav className="hidden items-center gap-8 text-sm font-medium text-[#4B5563] md:flex">
            <a href="#how-it-works" className="transition hover:text-[#111827]">
              How It Works
            </a>
            <a href="#features" className="transition hover:text-[#111827]">
              Capabilities
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            {!currentUser && (
              <button
                type="button"
                onClick={onSignIn}
                className="rounded-xl px-3.5 py-2 text-xs font-semibold text-[#4B5563] transition hover:bg-[#F3F4F6] hover:text-[#111827] sm:text-sm"
              >
                Sign In
              </button>
            )}
            <button
              type="button"
              onClick={onStartLearning}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white shadow-[0_1px_2px_rgba(29,78,216,0.22)] transition hover:bg-[#1E40AF] sm:text-sm"
            >
              <span>{currentUser ? 'Launch Workspace' : 'Start Learning'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* 2.5-Second Choreographed Hero Section */}
      <section className="relative overflow-hidden pt-16 pb-20 sm:pt-24 sm:pb-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-14 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-6">
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
                className="inline-flex items-center gap-2 rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-3.5 py-1 text-xs font-semibold text-[#1D4ED8]"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Placement Interviews · University Internals &amp; Semester Finals</span>
              </motion.div>

              <h1 className="font-editorial mt-6 text-4xl font-medium tracking-tight text-[#111827] sm:text-5xl lg:text-[3.65rem] lg:leading-[1.08]">
                <motion.span
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.7, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="block"
                >
                  Stop guessing
                </motion.span>
                <motion.span
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.85, delay: 0.42, ease: [0.16, 1, 0.3, 1] }}
                  className="block italic text-[#1D4ED8]"
                >
                  what you don&apos;t know.
                </motion.span>
              </h1>

              <motion.p
                initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.75, delay: 0.72, ease: [0.16, 1, 0.3, 1] }}
                className="mt-5 max-w-xl text-base leading-relaxed text-[#4B5563] sm:text-[17px]"
              >
                Cognita unifies full-length placement interview simulation and slide-grounded exam
                preparation—diagnosing subtle misconceptions at the end of every test and adapting
                until you master every concept.
              </motion.p>

              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 0.98, ease: [0.16, 1, 0.3, 1] }}
                className="mt-8 flex flex-wrap items-center gap-3"
              >
                <button
                  type="button"
                  onClick={onStartLearning}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_1px_2px_rgba(29,78,216,0.25)] transition hover:bg-[#1E40AF]"
                >
                  <span>{currentUser ? 'Continue in Workspace' : 'Start Learning Free'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={onTrySampleLesson}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-6 py-3.5 text-sm font-semibold text-[#111827] shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-[#D1D5DB] hover:bg-[#F9FAFB]"
                >
                  <span>Try Sample Lesson</span>
                </button>
              </motion.div>

              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.8, delay: 1.3 }}
                className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#6B7280]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#047857]" />
                  Randomized A–D MCQs &amp; 5 question formats
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#047857]" />
                  End-of-test diagnostic grading &amp; citations
                </span>
              </motion.div>
            </div>

            <div className="lg:col-span-6">
              <HeroInteractiveVisual reduced={prefersReducedMotion} />
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-t border-[#E5E7EB] bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-widest text-[#1D4ED8]">
              How Cognita Works
            </span>
            <h2 className="font-editorial mt-2 text-3xl font-medium tracking-tight text-[#111827] sm:text-4xl">
              From passive reading to verifiable mastery
            </h2>
            <p className="mt-3 text-base text-[#4B5563]">
              A deliberate, three-stage assessment loop designed around active recall and targeted repair.
            </p>
          </div>

          <div className="mt-14 grid grid-cols-1 gap-6 md:grid-cols-3">
            {BENTO_STEPS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.step}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.42, delay: idx * 0.08 }}
                  className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-7 transition hover:border-[#D1D5DB] hover:bg-white hover:shadow-[0_8px_28px_-12px_rgba(15,23,42,0.08)]"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-xl border ${item.accent}`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="font-mono-num text-xs font-semibold text-[#6B7280]">
                        STEP {item.step}
                      </span>
                    </div>
                    <h3 className="font-display mt-6 text-lg font-bold text-[#111827]">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
                      {item.description}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Capabilities */}
      <section id="features" className="border-t border-[#E5E7EB] bg-[#F9FAFB] py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-[#1D4ED8]">
                Capabilities
              </span>
              <h2 className="font-editorial mt-2 text-3xl font-medium tracking-tight text-[#111827] sm:text-4xl">
                Precision tools for serious learners
              </h2>
            </div>
            <button
              type="button"
              onClick={onStartLearning}
              className="inline-flex items-center gap-2 self-start rounded-xl border border-[#E5E7EB] bg-white px-4 py-2.5 text-sm font-semibold text-[#1D4ED8] shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:bg-[#EFF6FF]"
            >
              <span>Create your free account</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURE_HIGHLIGHTS.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <motion.div
                  key={feat.title}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.38, delay: idx * 0.06 }}
                  className="cognita-card rounded-2xl p-6"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#DBEAFE] bg-[#EFF6FF] text-[#1D4ED8]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="font-display mt-4 text-base font-bold text-[#111827]">
                    {feat.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">{feat.text}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
