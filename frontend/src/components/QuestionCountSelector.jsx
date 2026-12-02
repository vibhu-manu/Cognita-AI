import React from 'react';
import { Minus, Plus } from 'lucide-react';

const PRESET_COUNTS = [3, 5, 8, 10];

export default function QuestionCountSelector({
  value,
  onChange,
  disabled = false,
  compact = false,
}) {
  const count = Math.min(15, Math.max(1, Number(value) || 4));

  const clampAndSet = (next) => {
    const parsed = Number(next);
    if (Number.isNaN(parsed)) return;
    onChange(Math.min(15, Math.max(1, Math.round(parsed))));
  };

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      {/* Quick Preset Pills */}
      <div className="inline-flex items-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-0.5">
        {PRESET_COUNTS.map((preset) => {
          const active = count === preset;
          return (
            <button
              key={preset}
              type="button"
              disabled={disabled}
              onClick={() => onChange(preset)}
              className={`font-mono-num rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'bg-white text-[#1D4ED8] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                  : 'text-[#6B7280] hover:text-[#111827]'
              } disabled:opacity-50`}
            >
              {preset}
            </button>
          );
        })}
      </div>

      {/* Interactive - / + Stepper & 1–15 Input */}
      <div
        className={`inline-flex items-center rounded-xl border border-[#E5E7EB] bg-white ${
          compact ? 'px-1.5 py-1' : 'px-2 py-1'
        } shadow-[0_1px_2px_rgba(15,23,42,0.03)]`}
      >
        <button
          type="button"
          disabled={disabled || count <= 1}
          onClick={() => clampAndSet(count - 1)}
          aria-label="Decrease question count"
          className="flex h-6 w-6 items-center justify-center rounded-md text-[#4B5563] transition hover:bg-[#F3F4F6] hover:text-[#111827] disabled:opacity-35"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <input
          type="number"
          min={1}
          max={15}
          disabled={disabled}
          value={count}
          onChange={(e) => clampAndSet(e.target.value)}
          aria-label="Custom question count (1 to 15)"
          className="font-mono-num w-8 appearance-none bg-transparent text-center text-xs font-bold text-[#111827] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />

        <button
          type="button"
          disabled={disabled || count >= 15}
          onClick={() => clampAndSet(count + 1)}
          aria-label="Increase question count"
          className="flex h-6 w-6 items-center justify-center rounded-md text-[#4B5563] transition hover:bg-[#F3F4F6] hover:text-[#111827] disabled:opacity-35"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        <span className="ml-1 pr-1 text-[11px] font-medium text-[#6B7280]">Qs</span>
      </div>
    </div>
  );
}
