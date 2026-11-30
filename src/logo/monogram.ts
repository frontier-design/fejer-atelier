// The F/A monogram. The slash is the brand line itself — the same 1px hairline as everywhere else,
// never a "/" glyph — so it can stretch.
//
// Compact, it is a short line between the letters: F | A, centred on the canvas.
// Stretched, it follows the wordmark's tip rule at both ends of the line's box: F sits in the
// top-right corner, right edges flush with the line's end, and the line stops a gap below it;
// A sits in the bottom-left corner, left edges flush with the line's start, and the line starts
// a gap above it. In between, the line's ends and the letters ease from one to the other.
//
// One rule holds on every frame, so the line never crosses a letter: F stays wholly on the line's
// upper-left side and A wholly on its lower-right side, each at least MONOGRAM.clearance away.
// Where easing would bring a letter closer, it's nudged straight out from the line.

import { TIP, type Point, type Size } from './layout';

export type MonogramLine = 'compact' | 'stretched';

export const MONOGRAM = {
  /** the compact line's horizontal run, as a share of the letters' line height */
  slashRun: 0.5,
  /** space between a letter and the compact line, measured across, design px */
  compactGap: 5,
  /** the least a letter ever sits from the line, measured square to it, design px */
  clearance: 3,
};

export interface MonogramLayout {
  from: Point; // the line's bottom end
  to: Point; // its top end
  f: Point;
  a: Point;
}

interface Pose {
  from: Point;
  to: Point;
  f: Point;
  a: Point;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpPoint = (p: Point, q: Point, t: number): Point => ({ x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t) });

/** F | A on one line, centred; each letter a gap clear of the line */
function compact(canvas: Size, f: Size, a: Size): Pose {
  const lineHeight = Math.max(f.h, a.h);
  const run = lineHeight * MONOGRAM.slashRun;
  const gap = MONOGRAM.compactGap;
  const left = (canvas.w - (f.w + gap + run + gap + a.w)) / 2;
  const top = (canvas.h - lineHeight) / 2;
  const from = { x: left + f.w + gap, y: top + lineHeight };
  const to = { x: from.x + run, y: top };
  return { from, to, f: { x: left, y: top }, a: { x: to.x + gap, y: from.y - a.h } };
}

/** the tip rule at both ends of the line's box */
function stretched(canvas: Size, f: Size, a: Size): Pose {
  const box = { x0: TIP.margin, y0: TIP.margin, x1: canvas.w - TIP.margin, y1: canvas.h - TIP.margin };
  const fPos = { x: Math.max(box.x1 - f.w, box.x0), y: box.y0 };
  const aPos = { x: box.x0, y: box.y1 - a.h };
  const toY = box.y0 + f.h + TIP.gap;
  const fromY = Math.max(box.y1 - a.h - TIP.gap, toY); // in a box too short, the line closes up
  return { from: { x: box.x0, y: fromY }, to: { x: box.x1, y: toY }, f: fPos, a: aPos };
}

/**
 * Keep a letter's box wholly on one side of the line through `from` and `to`, at least
 * MONOGRAM.clearance away: side 1 is the upper-left side, -1 the lower-right. Returns where the
 * box should be, nudged square out from the line only if it was too close.
 */
export function clearOf(from: Point, to: Point, at: Point, size: Size, side: 1 | -1): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return at;
  // the unit normal pointing to the letter's side (the line runs up and to the right)
  const nx = (side * dy) / len;
  const ny = (side * -dx) / len;
  const corners = [
    [at.x, at.y],
    [at.x + size.w, at.y],
    [at.x, at.y + size.h],
    [at.x + size.w, at.y + size.h],
  ];
  const nearest = Math.min(...corners.map(([x, y]) => (x - from.x) * nx + (y - from.y) * ny));
  const push = MONOGRAM.clearance - nearest;
  return push > 0 ? { x: at.x + nx * push, y: at.y + ny * push } : at;
}

/** the monogram on a canvas; stretch runs from 0 (compact) to 1 (stretched) */
export function layoutMonogram(stretch: number, canvas: Size, f: Size, a: Size): MonogramLayout {
  const p = compact(canvas, f, a);
  const q = stretched(canvas, f, a);
  const from = lerpPoint(p.from, q.from, stretch);
  const to = lerpPoint(p.to, q.to, stretch);
  return {
    from,
    to,
    f: clearOf(from, to, lerpPoint(p.f, q.f, stretch), f, 1),
    a: clearOf(from, to, lerpPoint(p.a, q.a, stretch), a, -1),
  };
}

/** one of the monogram's letters, as the studio keeps it: what it says, its style and its size */
export interface MonogramLetter {
  text: string;
  style?: 'statement' | 'body';
  size?: number;
  hyphens?: boolean;
}

export type MonogramLetterKey = 'f' | 'a';

export const DEFAULT_LETTERS: Record<MonogramLetterKey, MonogramLetter> = {
  f: { text: 'F', style: 'statement', size: 17 },
  a: { text: 'A', style: 'statement', size: 17 },
};
