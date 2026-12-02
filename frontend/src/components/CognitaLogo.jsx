import React from 'react';

export default function CognitaLogo({ size = 'md', showTagline = false }) {
  const boxSize = size === 'lg' ? 'h-10 w-10' : 'h-8 w-8';
  const textSize = size === 'lg' ? 'text-xl' : 'text-[17px]';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`relative flex ${boxSize} items-center justify-center rounded-lg bg-[#1D4ED8] shadow-[0_1px_2px_rgba(29,78,216,0.28)]`}
      >
        <svg
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-4 w-4 text-white"
        >
          <path
            d="M14 4.2C8.588 4.2 4.2 8.588 4.2 14c0 5.412 4.388 9.8 9.8 9.8 2.9 0 5.506-1.26 7.3-3.26"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M14 9.2a4.8 4.8 0 1 0 4.4 6.72"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeOpacity="0.88"
          />
          <circle cx="20.4" cy="8.6" r="2.3" fill="#BFDBFE" />
        </svg>
      </div>
      <div className="flex flex-col text-left">
        <span className={`font-display ${textSize} font-bold tracking-tight text-[#111827] leading-none`}>
          Cognita
        </span>
        {showTagline && (
          <span className="mt-0.5 text-[11px] font-medium text-[#6B7280]">
            Adaptive Mastery
          </span>
        )}
      </div>
    </div>
  );
}
