import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import CognitaLogo from './CognitaLogo';
import { api } from '../api';

function ConceptGraphIllustration() {
  const nodes = [
    { id: 'c1', x: 76, y: 68, label: 'Gradient Flow', state: 'mastered' },
    { id: 'c2', x: 230, y: 54, label: 'Chain Rule', state: 'mastered' },
    { id: 'c3', x: 162, y: 142, label: 'Step Size η', state: 'active' },
    { id: 'c4', x: 312, y: 136, label: 'Convergence', state: 'pending' },
    { id: 'c5', x: 96, y: 214, label: 'Loss Surface', state: 'mastered' },
    { id: 'c6', x: 256, y: 218, label: 'Saddle Points', state: 'active' },
  ];

  const edges = [
    ['c1', 'c3'],
    ['c2', 'c3'],
    ['c3', 'c4'],
    ['c5', 'c3'],
    ['c3', 'c6'],
    ['c2', 'c4'],
  ];

  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      <div className="flex items-center justify-between border-b border-[#F3F4F6] pb-3">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
          Live Knowledge Map
        </span>
        <span className="font-mono-num text-[11px] font-medium text-[#047857]">
          84% Readiness
        </span>
      </div>

      <svg viewBox="0 0 388 268" className="mt-2 h-56 w-full">
        {edges.map(([a, b], idx) => (
          <motion.line
            key={`${a}-${b}`}
            x1={byId[a].x}
            y1={byId[a].y}
            x2={byId[b].x}
            y2={byId[b].y}
            stroke="#CBD5E1"
            strokeWidth="1.5"
            strokeDasharray="4 4"
            initial={{ opacity: 0.3 }}
            animate={{ opacity: [0.35, 0.85, 0.35] }}
            transition={{ duration: 3.6, delay: idx * 0.25, repeat: Infinity }}
          />
        ))}

        {nodes.map((node, idx) => {
          const isMastered = node.state === 'mastered';
          const isActive = node.state === 'active';
          const fill = isMastered ? '#ECFDF5' : isActive ? '#EFF6FF' : '#F9FAFB';
          const stroke = isMastered ? '#047857' : isActive ? '#1D4ED8' : '#9CA3AF';
          const dotColor = isMastered ? '#047857' : isActive ? '#1D4ED8' : '#9CA3AF';

          return (
            <g key={node.id}>
              {isActive && (
                <motion.circle
                  cx={node.x}
                  cy={node.y}
                  r="22"
                  fill="#DBEAFE"
                  initial={{ scale: 0.85, opacity: 0.55 }}
                  animate={{ scale: [0.85, 1.35, 0.85], opacity: [0.55, 0, 0.55] }}
                  transition={{ duration: 2.8, delay: idx * 0.3, repeat: Infinity }}
                />
              )}
              <rect
                x={node.x - 52}
                y={node.y - 16}
                width="104"
                height="32"
                rx="10"
                fill={fill}
                stroke={stroke}
                strokeWidth="1.2"
              />
              <circle cx={node.x - 37} cy={node.y} r="3.5" fill={dotColor} />
              <text
                x={node.x + 5}
                y={node.y + 4}
                textAnchor="middle"
                className="fill-[#111827] text-[10.5px] font-semibold"
              >
                {node.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function AuthPage({
  initialMode = 'signin',
  onBackToLanding,
  onAuthenticated,
}) {
  const [mode, setMode] = useState(initialMode); // 'signin' | 'signup'
  const [step, setStep] = useState('credentials'); // 'credentials' | 'otp'

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(true);

  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [demoOtp, setDemoOtp] = useState(null);
  const [resendTimer, setResendTimer] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [infoMsg, setInfoMsg] = useState(null);

  const otpRefs = useRef([]);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (resendTimer <= 0) return undefined;
    const id = setInterval(() => {
      setResendTimer((t) => (t > 0 ? t - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [resendTimer]);

  const validateCredentials = () => {
    if (mode === 'signup' && fullName.trim().length < 2) {
      return 'Please enter your full name.';
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      return 'Please enter a valid email address.';
    }
    if (password.length < 6) {
      return 'Password must be at least 6 characters.';
    }
    return null;
  };

  const handleCredentialsSubmit = async (e) => {
    e.preventDefault();
    const validationErr = validateCredentials();
    if (validationErr) {
      setErrorMsg(validationErr);
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      if (mode === 'signup') {
        const res = await api.signup({
          full_name: fullName.trim(),
          email: email.trim(),
          password,
        });
        setDemoOtp(res.demo_otp || null);
        setInfoMsg(res.message);
        setOtpDigits(['', '', '', '', '', '']);
        setResendTimer(30);
        setStep('otp');
        setTimeout(() => otpRefs.current[0]?.focus(), 120);
      } else {
        const res = await api.login({
          email: email.trim(),
          password,
        });
        if (res.requires_otp) {
          setDemoOtp(res.demo_otp || null);
          setInfoMsg(res.message);
          setOtpDigits(['', '', '', '', '', '']);
          setResendTimer(30);
          setStep('otp');
          setTimeout(() => otpRefs.current[0]?.focus(), 120);
        } else if (res.token && res.user) {
          onAuthenticated(res.token, res.user, keepSignedIn);
        }
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const submitOtpCode = async (codeStr) => {
    if (codeStr.length !== 6) {
      setErrorMsg('Please enter all 6 digits of your verification code.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await api.verifyOtp({
        email: email.trim(),
        code: codeStr,
      });
      onAuthenticated(res.token, res.user, keepSignedIn);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtpChange = (index, rawVal) => {
    const digit = rawVal.replace(/\D/g, '').slice(-1);
    const next = [...otpDigits];
    next[index] = digit;
    setOtpDigits(next);
    setErrorMsg(null);

    if (digit && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (otpDigits[index]) {
        const next = [...otpDigits];
        next[index] = '';
        setOtpDigits(next);
      } else if (index > 0) {
        otpRefs.current[index - 1]?.focus();
        const next = [...otpDigits];
        next[index - 1] = '';
        setOtpDigits(next);
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    const pasted = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i += 1) {
      next[i] = pasted[i];
    }
    setOtpDigits(next);
    const focusIdx = Math.min(pasted.length, 5);
    otpRefs.current[focusIdx]?.focus();
  };

  const handleAutofillDemoOtp = () => {
    if (!demoOtp) return;
    const chars = String(demoOtp).slice(0, 6).split('');
    const filled = ['', '', '', '', '', ''].map((_, i) => chars[i] || '');
    setOtpDigits(filled);
    otpRefs.current[5]?.focus();
  };

  const handleResendOtp = async () => {
    if (resendTimer > 0) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await api.resendOtp({ email: email.trim() });
      setDemoOtp(res.demo_otp || null);
      setInfoMsg(res.message);
      setResendTimer(30);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const joinedOtp = otpDigits.join('');

  return (
    <div className="grid min-h-screen grid-cols-1 bg-[#F9FAFB] lg:grid-cols-12">
      {/* Left Editorial Branding Panel */}
      <div className="cognita-dot-matrix relative hidden flex-col justify-between border-r border-[#E5E7EB] bg-[#F9FAFB] p-12 lg:col-span-6 lg:flex">
        <div>
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex items-center gap-2 rounded-lg text-left focus:outline-none"
          >
            <CognitaLogo size="lg" />
          </button>

          <div className="mt-12 max-w-lg">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Personal Mastery Workspace
            </span>

            <h1 className="font-editorial mt-5 text-4xl font-medium leading-[1.15] tracking-tight text-[#111827] xl:text-[2.75rem]">
              Understand deeply. <br />
              <span className="italic text-[#1D4ED8]">Retain permanently.</span>
            </h1>

            <p className="mt-4 text-[15px] leading-relaxed text-[#4B5563]">
              Every learner profile maintains an evolving concept map—tracking mastery progression,
              surfacing subtle misconceptions, and tailoring practice to what you need next.
            </p>
          </div>

          <div className="mt-8 max-w-md">
            <ConceptGraphIllustration />
          </div>
        </div>

        <div className="flex items-center gap-6 text-xs text-[#6B7280]">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#047857]" />
            Persistent mastery history
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#047857]" />
            Passage-grounded feedback
          </span>
        </div>
      </div>

      {/* Right Authentication Form Panel */}
      <div className="flex flex-col justify-between bg-white px-6 py-8 sm:px-12 lg:col-span-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#4B5563] transition hover:bg-[#F9FAFB] hover:text-[#111827]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </button>

          <div className="lg:hidden">
            <CognitaLogo size="md" />
          </div>
        </div>

        <div className="mx-auto my-auto w-full max-w-md py-10">
          <AnimatePresence mode="wait">
            {step === 'credentials' ? (
              <motion.div
                key="auth-credentials"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
              >
                <h2 className="font-editorial text-3xl font-medium tracking-tight text-[#111827]">
                  {mode === 'signin' ? 'Welcome back' : 'Create your Cognita account'}
                </h2>
                <p className="mt-1.5 text-sm text-[#4B5563]">
                  {mode === 'signin'
                    ? 'Sign in to resume your study sessions and mastery tracking.'
                    : 'Start with a dedicated learner profile linked to your email.'}
                </p>

                {/* Sign In / Sign Up Switcher */}
                <div className="mt-6 grid grid-cols-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setErrorMsg(null);
                    }}
                    className={`rounded-lg py-2 text-xs font-semibold transition ${
                      mode === 'signin'
                        ? 'bg-white text-[#111827] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                        : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setErrorMsg(null);
                    }}
                    className={`rounded-lg py-2 text-xs font-semibold transition ${
                      mode === 'signup'
                        ? 'bg-white text-[#111827] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                        : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                <form onSubmit={handleCredentialsSubmit} className="mt-6 space-y-4">
                  {mode === 'signup' && (
                    <div>
                      <label className="block text-xs font-semibold text-[#111827]">
                        Full Name
                      </label>
                      <input
                        type="text"
                        placeholder="Aarav Sharma"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-sm text-[#111827] placeholder-[#9CA3AF] transition focus:border-[#1D4ED8] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#1D4ED8]/10"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-[#111827]">
                      Email Address
                    </label>
                    <input
                      type="email"
                      placeholder="you@university.edu"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-sm text-[#111827] placeholder-[#9CA3AF] transition focus:border-[#1D4ED8] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#1D4ED8]/10"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#111827]">
                      Password
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        placeholder="Minimum 6 characters"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] py-2.5 pl-3.5 pr-10 text-sm text-[#111827] placeholder-[#9CA3AF] transition focus:border-[#1D4ED8] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#1D4ED8]/10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-2.5 text-[#6B7280] hover:text-[#111827]"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2.5 pt-1 select-none">
                    <input
                      type="checkbox"
                      checked={keepSignedIn}
                      onChange={(e) => setKeepSignedIn(e.target.checked)}
                      className="h-4 w-4 rounded border-[#D1D5DB] accent-[#1D4ED8]"
                    />
                    <span className="text-xs font-medium text-[#4B5563]">
                      Keep me signed in on this device
                    </span>
                  </label>

                  {errorMsg && (
                    <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs font-medium text-[#BE123C]">
                      {errorMsg}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 py-3 text-sm font-semibold text-white shadow-[0_1px_2px_rgba(29,78,216,0.25)] transition hover:bg-[#1E40AF] disabled:opacity-55"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <span>
                          {mode === 'signin' ? 'Sign In to Workspace' : 'Continue & Send Code'}
                        </span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>
              </motion.div>
            ) : (
              <motion.div
                key="auth-otp"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.25 }}
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] text-[#1D4ED8]">
                  <Mail className="h-5 w-5" />
                </div>

                <h2 className="font-editorial mt-5 text-3xl font-medium tracking-tight text-[#111827]">
                  Check your email
                </h2>
                <p className="mt-1.5 text-sm text-[#4B5563]">
                  {infoMsg || `Enter the 6-digit verification code sent to ${email}.`}
                </p>

                {/* Demo Mode Instant OTP Pill (shown when SMTP is unconfigured) */}
                {demoOtp && (
                  <button
                    type="button"
                    onClick={handleAutofillDemoOtp}
                    className="mt-4 flex w-full items-center justify-between gap-2 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] px-3.5 py-2.5 text-left transition hover:border-[#93C5FD]"
                  >
                    <div className="flex items-center gap-2 text-xs text-[#1E40AF]">
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
                      <span>
                        Demo Mode: Your verification code is{' '}
                        <strong className="font-mono-num font-bold tracking-wider text-[#1D4ED8]">
                          {demoOtp}
                        </strong>
                      </span>
                    </div>
                    <span className="shrink-0 rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-[#1D4ED8] border border-[#DBEAFE]">
                      Autofill
                    </span>
                  </button>
                )}

                {/* 6 Individual OTP Boxes */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitOtpCode(joinedOtp);
                  }}
                  className="mt-6 space-y-5"
                >
                  <div className="flex items-center justify-between gap-2 sm:gap-3">
                    {otpDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          otpRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleOtpChange(idx, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                        onPaste={handleOtpPaste}
                        aria-label={`Verification digit ${idx + 1}`}
                        className="font-mono-num h-13 w-12 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] text-center text-xl font-semibold text-[#111827] transition focus:border-[#1D4ED8] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#1D4ED8]/15 sm:h-14 sm:w-14"
                      />
                    ))}
                  </div>

                  {errorMsg && (
                    <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs font-medium text-[#BE123C]">
                      {errorMsg}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || joinedOtp.length !== 6}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 py-3 text-sm font-semibold text-white shadow-[0_1px_2px_rgba(29,78,216,0.25)] transition hover:bg-[#1E40AF] disabled:opacity-55"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <span>Verify & Enter Workspace</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>

                <div className="mt-5 flex items-center justify-between text-xs text-[#6B7280]">
                  <button
                    type="button"
                    onClick={() => {
                      setStep('credentials');
                      setErrorMsg(null);
                    }}
                    className="font-medium text-[#4B5563] hover:text-[#111827]"
                  >
                    ← Change email
                  </button>

                  <button
                    type="button"
                    disabled={resendTimer > 0 || submitting}
                    onClick={handleResendOtp}
                    className="font-semibold text-[#1D4ED8] hover:text-[#1E40AF] disabled:text-[#9CA3AF]"
                  >
                    {resendTimer > 0 ? (
                      <span className="font-mono-num">Resend code in {resendTimer}s</span>
                    ) : (
                      'Resend verification code'
                    )}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <p className="text-center text-xs text-[#9CA3AF]">
          Cognita · Grounded Adaptive Learning Platform
        </p>
      </div>
    </div>
  );
}
