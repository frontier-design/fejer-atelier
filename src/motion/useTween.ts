import { useEffect, useRef, useState } from 'react';
import { EASE_MS, ease } from './ease';

/** a number that eases toward its target whenever the target changes, starting from wherever it
 * is (so a change mid-flight turns around smoothly) */
export function useTween(target: number, ms = EASE_MS) {
  const [value, setValue] = useState(target);
  const current = useRef(target);

  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min((now - t0) / ms, 1);
      current.current = from + (target - from) * ease(k);
      setValue(current.current);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);

  return value;
}
