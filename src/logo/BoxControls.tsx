import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Point, Slot } from './layout';
import { TYPE_SIZE_MAX, TYPE_SIZE_MIN, type TextStyle } from './LogoArt';
import { ScrubInput } from '../panel/ScrubInput';
import { BackgroundIcon, ClearIcon, FitIcon, HyphenIcon, ResetIcon, TrashIcon, UploadIcon } from '../panel/icons';

const STYLES: [TextStyle, string][] = [
  ['statement', 'Display'],
  ['body', 'Text'],
];

/** between a block and its panel, and the panel and the window's edges, screen px */
const PANEL_GAP = 8;

/**
 * The selected blocks' small panel; what's changed in it changes in every one of them. It's drawn over
 * everything, outside the canvas, so nothing clips it: for one block, under it at the tip and over it
 * at the foot; for several, centred between them, a route running from each to it. Kept inside the
 * window.
 */
export function BoxPanel({
  slot,
  slots,
  canFit,
  sizeMixed,
  cols,
  onAuto,
  onRemove,
  above,
  textStyle,
  onTextStyle,
  textSize,
  onTextSize,
  hyphens,
  onHyphens,
}: {
  /** the block it sits by: 'tip', 'foot', or a free block's id */
  slot: string;
  /** every selected block: with more than one, lines run from each to the panel */
  slots: string[];
  /** whether any of them has a width set, to fit back to its text */
  canFit: boolean;
  /** the blocks' sizes differ: the size shows as mixed */
  sizeMixed: boolean;
  /** its width in columns, or null while it fits its text (or with more than one) */
  cols: number | null;
  onAuto: () => void;
  /** none: the blocks can't be removed (the monogram's letters), and the bin isn't shown */
  onRemove?: () => void;
  /** the panel sits over the block, not under it (one at the bottom of the page) */
  above?: boolean;
  /** null when the blocks' styles differ */
  textStyle: TextStyle | null;
  onTextStyle: (style: TextStyle) => void;
  textSize: number;
  onTextSize: (size: number) => void;
  /** whether long words break with a hyphen (all of them, with several selected) */
  hyphens: boolean;
  onHyphens: (on: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const linesRef = useRef<SVGSVGElement>(null);
  const many = slots.length > 1;

  // follows the selected block on the screen: placed after every render, and as the window changes
  useLayoutEffect(() => {
    const place = () => {
      const panel = ref.current;
      const block = document.querySelector(`.board.is-active .text-box[data-slot="${slot}"]`);
      if (!panel || !block) return;
      const r = block.getBoundingClientRect();
      const keepX = (x: number) => Math.min(Math.max(x, PANEL_GAP), window.innerWidth - panel.offsetWidth - PANEL_GAP);
      const keepY = (y: number) => Math.min(Math.max(y, PANEL_GAP), window.innerHeight - panel.offsetHeight - PANEL_GAP);
      let x: number;
      let y: number;
      if (many) {
        // several: centred on the middle between them, so each route is about as long as the other
        const cs = slots
          .map((s) => document.querySelector(`.board.is-active .text-box[data-slot="${s}"]`)?.getBoundingClientRect())
          .filter((b): b is DOMRect => !!b)
          .map(centre);
        const mx = cs.reduce((a, c) => a + c.x, 0) / cs.length;
        const my = cs.reduce((a, c) => a + c.y, 0) / cs.length;
        x = keepX(mx - panel.offsetWidth / 2);
        y = keepY(my - panel.offsetHeight / 2);
      } else {
        x = keepX(r.left);
        // over the block at the line's foot (it sits on the bottom), under any other
        y = (above ?? slot === 'foot') ? r.top - PANEL_GAP - panel.offsetHeight : r.bottom + PANEL_GAP;
      }
      panel.style.transform = `translate(${x}px, ${y}px)`;

      // the lines: from the near side of each selected block to the near side of the panel
      const svg = linesRef.current;
      if (!svg) return;
      const p = { left: x, top: y, right: x + panel.offsetWidth, bottom: y + panel.offsetHeight };
      slots.forEach((s, i) => {
        const b = document.querySelector(`.board.is-active .text-box[data-slot="${s}"]`)?.getBoundingClientRect();
        const route = svg.children[i] as SVGPathElement | undefined;
        if (!b || !route) return;
        route.setAttribute('d', subway(nearest(b, centre(p)), nearest(p, centre(b))));
      });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  });

  return createPortal(
    <>
      {many && (
        <svg ref={linesRef} className="box-panel-links" aria-hidden="true">
          {slots.map((s) => (
            <path key={s} />
          ))}
        </svg>
      )}
    <div ref={ref} className="box-panel" role="toolbar" aria-label={many ? `${slots.length} text blocks` : 'Text block'}>
      <div className="box-panel-segs" role="radiogroup" aria-label="Style">
        {STYLES.map(([v, label]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={textStyle === v}
            className={textStyle === v ? 'on' : undefined}
            onClick={() => onTextStyle(v)}
          >
            {label}
          </button>
        ))}
      </div>
      <ScrubInput
        label="Size"
        value={textSize}
        mixed={sizeMixed}
        onChange={onTextSize}
        min={TYPE_SIZE_MIN}
        max={TYPE_SIZE_MAX}
        unit="px"
      />
      <button
        type="button"
        className="box-panel-icon"
        aria-pressed={hyphens}
        onClick={() => onHyphens(!hyphens)}
        aria-label="Hyphenate"
        title={hyphens ? 'Hyphenation on: long words break with a hyphen' : 'Hyphenation off'}
      >
        <HyphenIcon />
      </button>
      <span className="box-panel-label">
        {many ? `${slots.length} selected` : cols === null ? 'Fits text' : `${cols} ${cols === 1 ? 'column' : 'columns'}`}
      </span>
      {canFit && (
        <button type="button" className="box-panel-icon" onClick={onAuto} aria-label="Fit to the text" title="Fit to the text">
          <FitIcon />
        </button>
      )}
      {onRemove && (
        <button type="button" className="box-panel-icon" onClick={onRemove} aria-label="Remove" title="Remove (Delete)">
          <TrashIcon />
        </button>
      )}
    </div>
    </>,
    document.body,
  );
}

type Rect = { left: number; top: number; right: number; bottom: number };
type Pt = { x: number; y: number };

/** how round a route's bends are, screen px */
const BEND = 10;

/**
 * A route as a transit map draws one: straight along the longer way, a 45° run for the shorter, then
 * straight again, the bends rounded. Out of the block and into the panel along the same axis.
 */
function subway(a: Pt, b: Pt) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  const vertical = Math.abs(dy) >= Math.abs(dx);
  const long = vertical ? Math.abs(dy) : Math.abs(dx);
  const short = vertical ? Math.abs(dx) : Math.abs(dy);
  // the straight legs either side of the diagonal share what the diagonal doesn't cover
  const leg = (long - short) / 2;
  const p1 = vertical ? { x: a.x, y: a.y + sy * leg } : { x: a.x + sx * leg, y: a.y };
  const p2 = vertical ? { x: b.x, y: b.y - sy * leg } : { x: b.x - sx * leg, y: b.y };
  return rounded([a, p1, p2, b], BEND);
}

/** a polyline with its corners rounded off by up to `r` */
function rounded(pts: Pt[], r: number) {
  const dist = (p: Pt, q: Pt) => Math.hypot(q.x - p.x, q.y - p.y);
  const toward = (p: Pt, q: Pt, d: number) => {
    const len = dist(p, q) || 1;
    return { x: p.x + ((q.x - p.x) * d) / len, y: p.y + ((q.y - p.y) * d) / len };
  };
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [prev, at, next] = [pts[i - 1], pts[i], pts[i + 1]];
    const k = Math.min(r, dist(prev, at) / 2, dist(at, next) / 2);
    const inPt = toward(at, prev, k);
    const outPt = toward(at, next, k);
    d += `L${inPt.x} ${inPt.y}Q${at.x} ${at.y} ${outPt.x} ${outPt.y}`;
  }
  const last = pts[pts.length - 1];
  return d + `L${last.x} ${last.y}`;
}
const centre = (r: Rect) => ({ x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 });
/** the point of a box nearest a point outside it */
const nearest = (r: Rect, p: Pt) => ({
  x: Math.min(Math.max(p.x, r.left), r.right),
  y: Math.min(Math.max(p.y, r.top), r.bottom),
});

/**
 * At an end of the line with nothing there: hovering it shows two buttons, one adding an empty text
 * block, one adding the logo, level with the end on the side away from the line.
 */
export function AddBlock({ slot, at, onAddText, onAddLogo }: { slot: Slot; at: Point; onAddText: () => void; onAddLogo: () => void }) {
  // drawn over the board, not inside the page (which clips what crosses its edge), so the buttons can
  // stand out past it: placed at the line's end, the page's scale applied by hand
  const anchor = useRef<HTMLSpanElement>(null);
  const [host, setHost] = useState<{ el: HTMLElement; scale: number } | null>(null);
  useLayoutEffect(() => {
    const art = anchor.current?.closest<HTMLElement>('.art');
    const board = art?.parentElement;
    if (!art || !board) return;
    const scale = board.offsetWidth / art.offsetWidth || 1;
    if (host?.el !== board || Math.abs((host?.scale ?? 0) - scale) > 1e-6) setHost({ el: board, scale });
  });
  return (
    <>
      <span ref={anchor} hidden />
      {host &&
        createPortal(
          <div className={`add-text add-text-${slot}`} style={{ transform: `translate(${at.x * host.scale}px, ${at.y * host.scale}px)` }}>
            <div className="add-text-buttons">
              <button type="button" onClick={onAddText}>
                + Text
              </button>
              <button type="button" onClick={onAddLogo}>
                + Logo
              </button>
            </div>
          </div>,
          host.el,
        )}
    </>
  );
}

/** a selected picture's panel: how it sits, and the bin. Under the picture, or over it near the bottom */
export function ImagePanel({
  id,
  label,
  hasPicture,
  background,
  onBackground,
  dim,
  onDim,
  onChoose,
  onClear,
  onRemove,
}: {
  id: string;
  label: string;
  hasPicture: boolean;
  /** filling the page behind everything */
  background: boolean;
  onBackground: (on: boolean) => void;
  /** the black overlay darkening it, 0–100 % */
  dim: number;
  onDim: (dim: number) => void;
  onChoose: () => void;
  onClear: () => void;
  onRemove: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const place = () => {
      const panel = ref.current;
      const block = document.querySelector(`.board.is-active .image-block[data-image="${id}"]`);
      if (!panel || !block) return;
      const r = block.getBoundingClientRect();
      const x = Math.min(Math.max(r.left, PANEL_GAP), window.innerWidth - panel.offsetWidth - PANEL_GAP);
      const below = r.bottom + PANEL_GAP + panel.offsetHeight < window.innerHeight - PANEL_GAP;
      const y = below ? r.bottom + PANEL_GAP : Math.max(r.top - PANEL_GAP - panel.offsetHeight, PANEL_GAP);
      panel.style.transform = `translate(${x}px, ${y}px)`;
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  });

  return createPortal(
    <div ref={ref} className="box-panel image-panel" role="toolbar" aria-label="Picture">
      <span className="box-panel-label">{label}</span>
      <button
        type="button"
        className="box-panel-icon"
        aria-pressed={background}
        onClick={() => onBackground(!background)}
        aria-label="Background"
        title={background ? 'Background: fills the page, behind everything. Click to make it a block again' : 'Make it the background: fill the page, behind everything'}
      >
        <BackgroundIcon />
      </button>
      <ScrubInput label="Overlay" value={dim} onChange={onDim} min={0} max={100} unit="%" />
      <button
        type="button"
        className="box-panel-icon"
        onClick={onChoose}
        aria-label={hasPicture ? 'Replace the picture' : 'Add a picture'}
        title={hasPicture ? 'Replace the picture (or paste one, ⌘V)' : 'Add a picture (or paste one, ⌘V)'}
      >
        <UploadIcon />
      </button>
      {hasPicture && (
        <button type="button" className="box-panel-icon" onClick={onClear} aria-label="Take the picture out" title="Take the picture out">
          <ClearIcon />
        </button>
      )}
      <button type="button" className="box-panel-icon" onClick={onRemove} aria-label="Remove" title="Remove (Delete)">
        <TrashIcon />
      </button>
    </div>,
    document.body,
  );
}

/** the line's frame, picked: what it spans, and a way back to the whole page */
export function FramePanel({ label, canReset, onReset }: { label: string; canReset: boolean; onReset: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const place = () => {
      const panel = ref.current;
      const frame = document.querySelector('.board.is-active .line-frame-outline');
      if (!panel || !frame) return;
      const r = frame.getBoundingClientRect();
      // inside the frame's top-left corner, where it's out of the line's way
      const x = Math.min(Math.max(r.left + PANEL_GAP, PANEL_GAP), window.innerWidth - panel.offsetWidth - PANEL_GAP);
      const y = Math.min(Math.max(r.top + PANEL_GAP, PANEL_GAP), window.innerHeight - panel.offsetHeight - PANEL_GAP);
      panel.style.transform = `translate(${x}px, ${y}px)`;
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  });
  return createPortal(
    <div ref={ref} className="box-panel frame-panel" role="toolbar" aria-label="Line layout">
      <span className="box-panel-label">{label}</span>
      {canReset && (
        <button type="button" className="box-panel-icon" onClick={onReset} aria-label="Back to the whole page" title="Back to the whole page">
          <ResetIcon />
        </button>
      )}
    </div>,
    document.body,
  );
}
