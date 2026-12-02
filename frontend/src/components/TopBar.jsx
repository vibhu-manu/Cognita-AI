import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutGrid,
  Briefcase,
  GraduationCap,
  BarChart3,
  ChevronDown,
  ShieldCheck,
  LogOut,
} from 'lucide-react';
import CognitaLogo from './CognitaLogo';

const TABS = [
  { id: 'hub', label: 'Home Hub', icon: LayoutGrid },
  { id: 'interview', label: 'Interview Prep', icon: Briefcase },
  { id: 'exam', label: 'Exam & Internals', icon: GraduationCap },
  { id: 'mastery', label: 'Progress & Mastery', icon: BarChart3 },
];

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function TopBar({
  activeTab,
  setActiveTab,
  onGoHome,
  currentUser,
  onSignOut,
  backendHealthy,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [statusHovered, setStatusHovered] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const displayName = currentUser?.full_name || 'Learner';
  const displayEmail = currentUser?.email || '';

  return (
    <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-white/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand Logo */}
        <button
          type="button"
          onClick={onGoHome}
          className="rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          title="Return to Cognita Landing Page"
        >
          <CognitaLogo size="md" showTagline />
        </button>

        {/* 4-Tab Spring Pill Navigation */}
        <nav className="order-3 flex w-full items-center justify-center gap-1 overflow-x-auto rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-1 md:order-2 md:w-auto">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex flex-1 items-center justify-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm md:flex-initial ${
                  active ? 'text-[#111827]' : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="activeNavPill"
                    transition={{ type: 'spring', stiffness: 460, damping: 35 }}
                    className="absolute inset-0 rounded-lg border border-[#E5E7EB] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06)]"
                  />
                )}
                <Icon
                  className={`relative z-10 h-4 w-4 shrink-0 ${
                    active ? 'text-[#1D4ED8]' : 'text-[#6B7280]'
                  }`}
                />
                <span className="relative z-10 whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Status Dot with Custom "Online" / "Offline" Hover Tooltip + User Menu */}
        <div ref={menuRef} className="relative order-2 flex items-center gap-3 md:order-3">
          <div
            className="relative flex items-center justify-center p-1.5"
            title={backendHealthy ? 'Online' : 'Offline'}
            onMouseEnter={() => setStatusHovered(true)}
            onMouseLeave={() => setStatusHovered(false)}
          >
            <span
              className={`h-2.5 w-2.5 rounded-full transition-colors ${
                backendHealthy
                  ? 'bg-[#047857] ring-4 ring-[#ECFDF5]'
                  : 'bg-[#BE123C] ring-4 ring-[#FFF1F2]'
              }`}
            />

            <AnimatePresence>
              {statusHovered && (
                <motion.div
                  initial={{ opacity: 0, y: 4, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 2, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  className={`pointer-events-none absolute top-full mt-1.5 z-50 flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold text-white shadow-md ${
                    backendHealthy ? 'bg-[#111827]' : 'bg-[#BE123C]'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      backendHealthy ? 'bg-[#34D399]' : 'bg-white'
                    }`}
                  />
                  <span>{backendHealthy ? 'Online' : 'Offline'}</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-[#D1D5DB] hover:bg-[#F9FAFB]"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-full border border-[#DBEAFE] bg-[#EFF6FF] text-xs font-bold text-[#1D4ED8]">
              {getInitials(displayName)}
            </div>
            <div className="hidden sm:block">
              <div className="text-xs font-semibold leading-tight text-[#111827]">
                {displayName}
              </div>
              {displayEmail && (
                <div className="max-w-[140px] truncate text-[10px] text-[#6B7280]">
                  {displayEmail}
                </div>
              )}
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-[#6B7280]" />
          </button>

          <AnimatePresence>
            {menuOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.98 }}
                transition={{ duration: 0.16 }}
                className="absolute right-0 top-12 z-40 w-64 rounded-2xl border border-[#E5E7EB] bg-white p-3 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.12)]"
              >
                <div className="border-b border-[#F3F4F6] pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-[#111827]">
                      {displayName}
                    </span>
                    {currentUser?.is_verified && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#047857]">
                        <ShieldCheck className="h-3 w-3" />
                        Verified
                      </span>
                    )}
                  </div>
                  {displayEmail && (
                    <p className="mt-0.5 truncate text-xs text-[#6B7280]">{displayEmail}</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onSignOut();
                  }}
                  className="mt-2 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[#BE123C] transition hover:bg-[#FFF1F2]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
