import React from 'react';
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  useReducedMotion,
} from 'framer-motion';
import {
  Briefcase,
  GraduationCap,
  ArrowRight,
  Brain,
  Code2,
  Mic,
  FileText,
  Sparkles,
  BarChart3,
  CheckCircle2,
} from 'lucide-react';

function TiltElevationCard({ children, delay = 0, reduced = false }) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 260, damping: 24 });
  const springY = useSpring(y, { stiffness: 260, damping: 24 });

  const rotateX = useTransform(springY, [-0.5, 0.5], [2.4, -2.4]);
  const rotateY = useTransform(springX, [-0.5, 0.5], [-2.4, 2.4]);

  const handleMouseMove = (e) => {
    if (reduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    x.set(px);
    y.set(py);
  };

  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.65, delay, ease: [0.16, 1, 0.3, 1] }}
      style={
        reduced
          ? undefined
          : {
              rotateX,
              rotateY,
              transformPerspective: 1100,
            }
      }
      whileHover={reduced ? undefined : { y: -4 }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="cognita-card-interactive flex flex-col justify-between rounded-3xl p-7 sm:p-8"
    >
      {children}
    </motion.div>
  );
}

function HubNeuralRibbonSVG({ reduced }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 360 150"
      className="pointer-events-none hidden h-36 w-80 shrink-0 lg:block"
    >
      <path
        d="M 26 112 C 110 30, 210 130, 330 38"
        fill="none"
        stroke="#E5E7EB"
        strokeWidth="2"
        strokeDasharray="4 4"
      />
      <motion.path
        d="M 26 112 C 110 30, 210 130, 330 38"
        fill="none"
        stroke="#1D4ED8"
        strokeWidth="2.5"
        strokeLinecap="round"
        initial={reduced ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: reduced ? 0 : 2.1, ease: [0.16, 1, 0.3, 1] }}
      />
      <motion.path
        d="M 26 42 C 130 116, 220 26, 330 106"
        fill="none"
        stroke="#047857"
        strokeWidth="2"
        strokeLinecap="round"
        initial={reduced ? false : { pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 0.7 }}
        transition={{ duration: reduced ? 0 : 2.3, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
      />

      {[
        { cx: 26, cy: 112, c: '#1D4ED8', d: 0.1 },
        { cx: 176, cy: 76, c: '#1D4ED8', d: 0.85 },
        { cx: 330, cy: 38, c: '#047857', d: 1.55 },
        { cx: 330, cy: 106, c: '#047857', d: 1.85 },
      ].map((pt, i) => (
        <motion.g
          key={i}
          initial={reduced ? false : { scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.45, delay: pt.d }}
        >
          <circle cx={pt.cx} cy={pt.cy} r="11" fill={pt.c} fillOpacity="0.12" />
          <circle cx={pt.cx} cy={pt.cy} r="4.5" fill="#FFFFFF" stroke={pt.c} strokeWidth="2.5" />
        </motion.g>
      ))}
    </svg>
  );
}

export default function DomainHub({
  currentUser,
  documentsCount = 0,
  onSelectInterviewRound,
  onOpenExamPrep,
  onOpenMastery,
}) {
  const prefersReducedMotion = useReducedMotion();
  const firstName = (currentUser?.full_name || 'Learner').trim().split(/\s+/)[0];

  return (
    <div className="space-y-10">
      {/* Dedicated Animated Domain Hub Hero Banner (2.4s smooth entrance + neural arc) */}
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className="cognita-card relative overflow-hidden rounded-3xl px-6 py-9 sm:px-10 sm:py-11"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-gradient-to-bl from-[#EFF6FF] via-[#ECFDF5]/60 to-transparent blur-3xl"
        />

        <div className="relative flex items-center justify-between gap-8">
          <div className="max-w-2xl">
            <motion.span
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Cognita Workspace Hub</span>
            </motion.span>

            <motion.h1
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="font-editorial mt-4 text-3xl font-medium tracking-tight text-[#111827] sm:text-4xl lg:text-[2.65rem] lg:leading-[1.12]"
            >
              Welcome back, {firstName}. <br />
              <span className="italic text-[#1D4ED8]">Choose your preparation studio.</span>
            </motion.h1>

            <motion.p
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="mt-3.5 text-sm leading-relaxed text-[#4B5563] sm:text-base"
            >
              Move seamlessly between placement interview rounds and university exam
              preparation—backed by end-of-test evaluation, randomized MCQs, and longitudinal
              mastery tracking.
            </motion.p>
          </div>

          <HubNeuralRibbonSVG reduced={prefersReducedMotion} />
        </div>
      </motion.section>

      {/* Two Primary Flagship Domain Cards with 3D Tilt & Hover Elevation */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Domain A: Interview Preparation */}
        <TiltElevationCard delay={0.2} reduced={prefersReducedMotion}>
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#DBEAFE] bg-[#EFF6FF] text-[#1D4ED8]">
                <Briefcase className="h-6 w-6" />
              </div>
              <span className="rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8]">
                3 Placement Rounds
              </span>
            </div>

            <h2 className="font-editorial mt-6 text-2xl font-medium tracking-tight text-[#111827] sm:text-3xl">
              Interview Preparation
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
              Full-length campus &amp; industry placement simulation across quantitative aptitude,
              code-capable technical rounds, and speak-or-type HR coaching.
            </p>

            {/* 3 Round Preview Rows */}
            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                onClick={() => onSelectInterviewRound('aptitude')}
                className="flex w-full items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3 text-left transition hover:border-[#BFDBFE] hover:bg-[#EFF6FF]/60"
              >
                <div className="flex items-center gap-3">
                  <Brain className="h-4 w-4 text-[#1D4ED8]" />
                  <div>
                    <div className="text-xs font-bold text-[#111827]">
                      1. Aptitude &amp; Reasoning Round
                    </div>
                    <div className="text-[11px] text-[#6B7280]">
                      15–30 fresh non-repeating quantitative, logical &amp; verbal questions
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-[#6B7280]" />
              </button>

              <button
                type="button"
                onClick={() => onSelectInterviewRound('technical')}
                className="flex w-full items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3 text-left transition hover:border-[#BFDBFE] hover:bg-[#EFF6FF]/60"
              >
                <div className="flex items-center gap-3">
                  <Code2 className="h-4 w-4 text-[#047857]" />
                  <div>
                    <div className="text-xs font-bold text-[#111827]">2. Technical Core Round</div>
                    <div className="text-[11px] text-[#6B7280]">
                      15+ MCQs, Code Output &amp; Scenarios across NLP, DSA, OS, Java, ML, AI, CN &amp; SQL
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-[#6B7280]" />
              </button>

              <button
                type="button"
                onClick={() => onSelectInterviewRound('hr')}
                className="flex w-full items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3 text-left transition hover:border-[#BFDBFE] hover:bg-[#EFF6FF]/60"
              >
                <div className="flex items-center gap-3">
                  <Mic className="h-4 w-4 text-[#B45309]" />
                  <div>
                    <div className="text-xs font-bold text-[#111827]">
                      3. HR Confidence Coach (Speak OR Type)
                    </div>
                    <div className="text-[11px] text-[#6B7280]">
                      Optional mic dictation or written response · Confidence, Clarity &amp; STAR
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-[#6B7280]" />
              </button>
            </div>
          </div>

          <div className="mt-7 border-t border-[#F3F4F6] pt-4">
            <button
              type="button"
              onClick={() => onSelectInterviewRound('aptitude')}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-3 text-sm font-semibold text-white shadow-[0_1px_2px_rgba(29,78,216,0.22)] transition hover:bg-[#1E40AF]"
            >
              <span>Enter Interview Prep Studio</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </TiltElevationCard>

        {/* Domain B: Final Exam & Internals Prep */}
        <TiltElevationCard delay={0.32} reduced={prefersReducedMotion}>
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]">
                <GraduationCap className="h-6 w-6" />
              </div>
              <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#047857]">
                {documentsCount > 0 ? `${documentsCount} Saved Materials` : 'Slides, PDFs & AI Topics'}
              </span>
            </div>

            <h2 className="font-editorial mt-6 text-2xl font-medium tracking-tight text-[#111827] sm:text-3xl">
              Final Exam &amp; Internals Prep
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
              Turn lecture decks, textbook chapters, or any AI-suggested syllabus sub-topic into
              concept cards and end-of-paper assessments.
            </p>

            <div className="mt-6 space-y-3 rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
              <div className="flex items-start gap-2.5 text-xs text-[#4B5563]">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                <span>
                  <strong className="font-semibold text-[#111827]">
                    PPTX, PDF &amp; Notes Upload:
                  </strong>{' '}
                  Extracts slide/page-cited Key Concept Cards automatically.
                </span>
              </div>
              <div className="flex items-start gap-2.5 text-xs text-[#4B5563]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                <span>
                  <strong className="font-semibold text-[#111827]">
                    AI Topic Generator:
                  </strong>{' '}
                  Enter any broad course to generate 8–10 clickable sub-topic pills in &lt;2s.
                </span>
              </div>
              <div className="flex items-start gap-2.5 text-xs text-[#4B5563]">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                <span>
                  <strong className="font-semibold text-[#111827]">
                    5 Question Types &amp; End-of-Test Grading:
                  </strong>{' '}
                  MCQ, Short Descriptive, Scenario, Fill-in-Blank &amp; Code Output with AI marks.
                </span>
              </div>
            </div>
          </div>

          <div className="mt-7 border-t border-[#F3F4F6] pt-4">
            <button
              type="button"
              onClick={onOpenExamPrep}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#111827] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#1D4ED8]"
            >
              <span>Enter Exam &amp; Internals Studio</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </TiltElevationCard>
      </div>

      {/* Bottom Longitudinal Analytics Callout */}
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.45 }}
        className="cognita-card flex flex-col items-start justify-between gap-4 rounded-2xl p-6 sm:flex-row sm:items-center"
      >
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] text-[#1D4ED8]">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-sm font-bold text-[#111827]">
              Unified Mastery &amp; Downloadable Study Reports
            </h3>
            <p className="text-xs text-[#6B7280]">
              Every test updates your concept readiness chart, recurring misconception tracker, and downloadable HTML report.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenMastery}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-semibold text-[#111827] transition hover:bg-[#F9FAFB]"
        >
          <span>View Progress &amp; Mastery</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </motion.div>
    </div>
  );
}
