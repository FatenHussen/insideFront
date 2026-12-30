import { useEffect, useRef, useState } from 'react';
import { fmtNumber } from '@/lib/format';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A whole number that counts to its value on load, and from the old value when it changes. */
export function CountUp({ value, duration = 700 }: { value: number; duration?: number }) {
  const [shown, setShown] = useState(() => (still() ? value : 0));
  const from = useRef(shown);

  useEffect(() => {
    const start = from.current;
    if (start === value || still()) { from.current = value; setShown(value); return; }
    let frame = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const next = Math.round(start + (value - start) * (1 - (1 - p) ** 4));
      from.current = next;
      setShown(next);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);

  // Assistive tech gets the final value, not the frames in between.
  return <><span aria-hidden>{fmtNumber(shown)}</span><span className="sr-only">{fmtNumber(value)}</span></>;
}
