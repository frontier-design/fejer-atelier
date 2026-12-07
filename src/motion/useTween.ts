import { useEffect, useRef, useState } from 'react';
import { EASE_MS, ease } from './ease';

/** a number that eases toward its target whenever the target changes, starting from wherever it
 * is (so a change mid-flight turns around smoothly) */
export function useTween(target: number, ms = EASE_MS, jumpKey?: unknown) {
  const [value, setValue] = useState(target);
  const current = useRef(target);
  // a new `jumpKey` (another board, say): straight to the target, nothing eased
  const key = useRef(jumpKey);

  useEffect(() => {
    if (key.current !== jumpKey) {
      key.current = jumpKey;
      current.current = target;
      setValue(target);
      return;
    }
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
  }, [target, ms, jumpKey]);

  return value;
}
