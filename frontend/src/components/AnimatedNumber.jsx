import React, { useEffect, useRef, useState } from 'react';
import { animate } from 'framer-motion';

export function formatMarksValue(val) {
  const num = Number(val || 0);
  return Number.isInteger(num) ? String(num) : num.toFixed(1);
}

export default function AnimatedNumber({
  value = 0,
  decimals = 0,
  smartDecimals = false,
  suffix = '',
  prefix = '',
  className = '',
}) {
  const numericTarget = Number.isFinite(Number(value)) ? Number(value) : 0;
  const [display, setDisplay] = useState(numericTarget);
  const prevRef = useRef(numericTarget);

  useEffect(() => {
    const from = prevRef.current;
    const to = numericTarget;
    if (from === to) {
      setDisplay(to);
      return undefined;
    }

    const controls = animate(from, to, {
      duration: 0.48,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(latest),
    });
    prevRef.current = to;
    return () => controls.stop();
  }, [numericTarget]);

  let formatted;
  if (smartDecimals) {
    const roundedHalf = Math.round(display * 2) / 2;
    formatted = Number.isInteger(roundedHalf)
      ? String(Math.round(roundedHalf))
      : roundedHalf.toFixed(1);
  } else {
    formatted = display.toFixed(decimals);
  }

  return (
    <span className={className}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
