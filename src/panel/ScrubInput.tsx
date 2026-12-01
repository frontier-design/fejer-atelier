import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { pointerDrag } from '../canvas/pointerDrag';
import { evalMath } from './math';
import './ScrubInput.css';

interface ScrubInputProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  /** shown after the number */
  unit?: string;
  /** several values that differ: shown as a dash until it's changed */
  mixed?: boolean;
  /** what a pixel of scrub or an arrow press moves it by, and what it's rounded to (1: whole numbers) */
  step?: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/**
 * A number to type or to drag: press on it and drag sideways to scrub the value (a step a pixel,
 * ten with Shift); click without dragging to type one. Up and down arrows step it while typing.
 */
export function ScrubInput({ label, value, onChange, min, max, unit, mixed = false, step = 1 }: ScrubInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const round = (v: number) => Math.round(v / step) * step;
  const decimals = step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step)));
  const show = (v: number) => v.toFixed(decimals);
  const set = (v: number) => onChange(clamp(round(v), min, max));
  const shownText = draft ?? (mixed ? '–' : show(value));

  const press = (down: ReactPointerEvent<HTMLDivElement>) => {
    // typing already: leave the pointer to the text
    if (down.button !== 0 || document.activeElement === inputRef.current) return;
    down.preventDefault();
    const start = value;
    pointerDrag(down, {
      threshold: 3,
      bodyClass: 'scrubbing',
      onMove: (d, e) => {
        setScrubbing(true);
        set(start + d.x * step * (e.shiftKey ? 10 : 1));
      },
      onEnd: (moved) => {
        setScrubbing(false);
        // a click, not a drag: type a value
        if (!moved) {
          inputRef.current?.focus();
          inputRef.current?.select();
        }
      },
    });
  };

  const commit = () => {
    if (draft === null) return;
    // a number, or a sum: 17*2, /2, +4…
    const v = evalMath(draft, value) ?? NaN;
    if (Number.isFinite(v)) set(v);
    setDraft(null);
  };

  return (
    <div className={`scrub${scrubbing ? ' is-scrubbing' : ''}`} onPointerDown={press} title="Drag to change, click to type">
      {label && <span className="scrub-label">{label}</span>}
      <input
        ref={inputRef}
        className="scrub-input"
        type="text"
        inputMode="decimal"
        aria-label={label || undefined}
        value={shownText}
        // as wide as what it shows, so 3.00 s or 100 % fits, not cut off at three characters
        style={{ width: `${Math.max(2, shownText.length)}ch` }}
        onFocus={() => setDraft(show(value))}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            commit();
            inputRef.current?.blur();
          } else if (e.key === 'Escape') {
            setDraft(null);
            inputRef.current?.blur();
          } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const base = parseFloat(draft ?? '') || value;
            const next = clamp(round(base + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)), min, max);
            setDraft(show(next));
            onChange(next);
          }
        }}
      />
      {unit && <span className="scrub-unit">{unit}</span>}
    </div>
  );
}
