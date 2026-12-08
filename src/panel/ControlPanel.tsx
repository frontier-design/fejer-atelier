import { useEffect, useId, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { pointerDrag } from '../canvas/pointerDrag';
import { usePersistentState } from '../hooks/usePersistentState';
import type { Point } from '../logo/layout';
import { HistoryIcon } from './icons';
import { ScrubInput } from './ScrubInput';
import './ControlPanel.css';

/** the panel keeps at least this much of itself inside the window, px */
const EDGE = 8;

const isPoint = (v: unknown): v is Point =>
  typeof v === 'object' && v !== null && Number.isFinite((v as Point).x) && Number.isFinite((v as Point).y);

/** a small frosted panel floating over the workspace; drag it anywhere but its controls */
export function ControlPanel({ children, header }: { children: ReactNode; header?: ReactNode }) {
  const [pos, setPos] = usePersistentState<Point>('fejer-brand.panel', { x: 16, y: 16 }, isPoint);
  const panelRef = useRef<HTMLDivElement>(null);

  const keepInside = (p: Point): Point => {
    const el = panelRef.current;
    const w = el?.offsetWidth ?? 0;
    const h = el?.offsetHeight ?? 0;
    return {
      x: Math.min(Math.max(p.x, EDGE), Math.max(EDGE, window.innerWidth - w - EDGE)),
      y: Math.min(Math.max(p.y, EDGE), Math.max(EDGE, window.innerHeight - h - EDGE)),
    };
  };

  // back inside when the window shrinks under it
  useEffect(() => {
    const onResize = () => setPos((p) => keepInside(p));
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const startDrag = (down: ReactPointerEvent<HTMLDivElement>) => {
    if (down.button !== 0 || (down.target as Element).closest('button, input, select, .scrub')) return;
    const el = down.currentTarget;
    const from = pos;
    el.classList.add('is-dragging');
    pointerDrag(down, {
      onMove: (d) => setPos(keepInside({ x: from.x + d.x, y: from.y + d.y })),
      onEnd: () => el.classList.remove('is-dragging'),
    });
  };

  return (
    <div
      ref={panelRef}
      className="control-panel"
      role="region"
      aria-label="Controls"
      style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}
      onPointerDown={startDrag}
    >
      <div className="cp-head">
        <div className="cp-grip" aria-hidden="true" />
        {header && <div className="cp-head-tools">{header}</div>}
      </div>
      <div className="cp-rows">{children}</div>
    </div>
  );
}

interface SegmentedRowProps<T extends string> {
  label: string;
  /** each choice: its value, what it shows (words or an icon), and for an icon, its name */
  options: readonly (readonly [T, ReactNode] | readonly [T, ReactNode, string])[];
  value: T;
  onChange: (value: T) => void;
}

/** a labelled row of mutually exclusive choices */
export function SegmentedRow<T extends string>({ label, options, value, onChange }: SegmentedRowProps<T>) {
  const id = useId();
  return (
    <>
      <span className="cp-label" id={id}>
        {label}
      </span>
      <div className="cp-segs" role="radiogroup" aria-labelledby={id}>
        {options.map(([v, shown, name]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            aria-label={name}
            title={name}
            className={`${value === v ? 'on' : ''}${name ? ' cp-seg-icon' : ''}`.trim() || undefined}
            onClick={() => onChange(v)}
          >
            {shown}
          </button>
        ))}
      </div>
    </>
  );
}



const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** undo and redo, as icon buttons with their shortcuts in their tooltips */
export function HistoryButtons({ onUndo, onRedo, canUndo, canRedo, className = 'cp-history' }: { onUndo: () => void; onRedo: () => void; canUndo: boolean; canRedo: boolean; className?: string }) {
  return (
    <div className={className}>
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Undo"
          title={isMac ? 'Undo (⌘Z)' : 'Undo (Ctrl+Z)'}
        >
          <HistoryIcon />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label="Redo"
          title={isMac ? 'Redo (⇧⌘Z)' : 'Redo (Ctrl+Y)'}
        >
          <HistoryIcon redo />
        </button>
    </div>
  );
}

interface SelectRowProps<T extends string> {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
}

/** a labelled drop-down of choices */
export function SelectRow<T extends string>({ label, options, value, onChange }: SelectRowProps<T>) {
  const id = useId();
  return (
    <>
      <label className="cp-label" htmlFor={id}>
        {label}
      </label>
      <select id={id} className="cp-select" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </>
  );
}

/** a heading over a group of rows */
export function PanelSection({ title }: { title: string }) {
  return <p className="cp-section">{title}</p>;
}

/** a labelled number to drag or type (see ScrubInput); `before` goes ahead of it, as a toggle */
export function ScrubRow({
  before,
  ...props
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  unit?: string;
  before?: ReactNode;
}) {
  return (
    <>
      <span className="cp-label">{props.label}</span>
      <div className="cp-scrub">
        {before}
        <ScrubInput {...props} label="" />
      </div>
    </>
  );
}

/** a small icon button that's on or off, its tooltip saying what a click does */
export function IconToggle({ on, onChange, icon, title }: { on: boolean; onChange: (on: boolean) => void; icon: ReactNode; title: string }) {
  return (
    <button type="button" className="cp-icon" aria-pressed={on} aria-label={title} title={title} onClick={() => onChange(!on)}>
      {icon}
    </button>
  );
}

/** a labelled on/off icon button */
export function IconToggleRow(props: { label: string; on: boolean; onChange: (on: boolean) => void; icon: ReactNode; title: string }) {
  const { label, ...toggle } = props;
  return (
    <>
      <span className="cp-label">{label}</span>
      <div className="cp-scrub">
        <IconToggle {...toggle} />
      </div>
    </>
  );
}
