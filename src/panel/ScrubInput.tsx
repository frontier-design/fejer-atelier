import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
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
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/**
 * A number to type or to drag: press on it and drag sideways to scrub the value (a step a pixel,
 * ten with Shift); click without dragging to type one. Up and down arrows step it while typing.
 */
export function ScrubInput({ label, value, onChange, min, max, unit, mixed = false }: ScrubInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const set = (v: number) => onChange(clamp(Math.round(v), min, max));

  const press = (down: ReactPointerEvent<HTMLDivElement>) => {
    // typing already: leave the pointer to the text
    if (down.button !== 0 || document.activeElement === inputRef.current) return;
    down.preventDefault();
    const el = down.currentTarget;
    el.setPointerCapture(down.pointerId);
    const start = value;
    let moved = false;
    const move = (e: PointerEvent) => {
      const dx = e.clientX - down.clientX;
      if (!moved && Math.abs(dx) < 3) return;
      if (!moved) {
        moved = true;
        setScrubbing(true);
        document.body.classList.add('scrubbing');
      }
      set(start + dx * (e.shiftKey ? 10 : 1));
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      setScrubbing(false);
      document.body.classList.remove('scrubbing');
      // a click, not a drag: type a value
      if (!moved) {
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  const commit = () => {
    if (draft === null) return;
    const v = parseFloat(draft);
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
        inputMode="numeric"
        aria-label={label || undefined}
        value={draft ?? (mixed ? '–' : String(value))}
        onFocus={() => setDraft(String(value))}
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
            const next = clamp(Math.round(base + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1)), min, max);
            setDraft(String(next));
            onChange(next);
          }
        }}
      />
      {unit && <span className="scrub-unit">{unit}</span>}
    </div>
  );
}
