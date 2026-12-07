// Where the text blocks (the logo among them) and the line sit on the canvas, by the web-1 hero's rule.
//
// The canvas carries the web grid: 20px margins, 10px gutters, and 12, 8 or 4 columns by its width. The line runs from
// bottom left to top right, and each of its ends anchors a block by its top-left corner: the block
// sits to the right of the end, the line's tip a little more than a gutter (`lineGap`) to the left of
// the top block's top-left corner and level with it, its foot the same over the bottom block's. Each end holds a
// block of text or nothing; the logo is a block like any other, its text the name. An end with nothing
// at it runs to the canvas's corner, so the line always stretches across the whole space.

export interface Size {
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

/** the line's two ends: each holds a block of text (the logo is one: its text is the name) or nothing */
export type Slot = 'tip' | 'foot';
export const SLOTS: Slot[] = ['tip', 'foot'];

export const GRID = {
  margin: 20,
  gutter: 10,
  /** between the line's ends and the blocks they anchor: a touch more than a gutter, so the type has air */
  lineGap: 14,
};

/** how many columns the canvas gets for its width: 12 wide, 8 medium, 4 narrow */
export function columnCount(width: number) {
  if (width >= 1024) return 12;
  if (width >= 600) return 8;
  return 4;
}

/** the monogram keeps its own box rule */
export const TIP = { margin: 40, gap: 9 };

/** the canvas's columns, in design px */
export function grid(stage: Size) {
  const { margin, gutter } = GRID;
  const n = columnCount(stage.w);
  const col = (stage.w - 2 * margin - (n - 1) * gutter) / n;
  const pitch = col + gutter;
  const span = (k: number) => k * pitch - gutter;
  return {
    n,
    col,
    /** the width of `k` columns and the gutters between them */
    span,
    /** the left edge of column `i` (1-based) */
    left: (i: number) => margin + (i - 1) * pitch,
    /** a fresh block's width in columns: a third of 12, half of 8 or 4 */
    blockCols: n === 12 ? 4 : n / 2,
    /** a stored column count, kept within this grid */
    clamp: (k: number) => Math.min(Math.max(Math.round(k), 1), n),
    /** how many columns a box hanging from the left margin spans to reach nearest `x`: its right edge
     * on the column right edge nearest `x` */
    colsFromLeft: (x: number) => Math.min(Math.max(Math.round((x - margin + gutter) / pitch), 1), n),
    /** how many columns a box reaching to the right margin spans when its left edge is nearest `x`:
     * its left edge on the column left edge nearest `x` */
    colsFromRight: (x: number) => Math.min(Math.max(Math.round((stage.w - margin - x + gutter) / pitch), 1), n),
  };
}

export interface Box {
  x: number;
  y: number;
  w: number;
}

export interface TextBoxIn {
  /** its size as set: fitting its text, or at the columns its handle set */
  w: number;
  h: number;
}

export interface LogoLayout {
  /** each block shown, where it sits */
  boxes: Partial<Record<Slot, Box>>;
  line: { from: Point; to: Point };
}

/** how near (degrees) the line may come to flat or upright: closer, and it isn't drawn, and the blocks
 * at its ends line up instead (side by side, or one over the other) */
export const LINE_FLAT = 10;

/** a rectangle on the page, design px */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Where a corner of the free space ends up once the pictures have taken theirs: a corner inside a
 * picture (or within a gutter of it) moves out of it the shorter way, along the side it would sit on:
 * the bottom-left corner up over the picture or right past it, the top-right corner down under it or
 * left of it. Repeated, so a corner clears pictures that overlap.
 */
function clearCorner(corner: Point, pictures: Rect[], toward: 'bottom-left' | 'top-right'): Point {
  const gap = GRID.gutter;
  let p = { ...corner };
  for (let pass = 0; pass < 4; pass++) {
    const hit = pictures.find((r) => p.x > r.x - gap && p.x < r.x + r.w + gap && p.y > r.y - gap && p.y < r.y + r.h + gap);
    if (!hit) break;
    const options =
      toward === 'bottom-left'
        ? [
            { x: p.x, y: hit.y - gap },
            { x: hit.x + hit.w + gap, y: p.y },
          ]
        : [
            { x: p.x, y: hit.y + hit.h + gap },
            { x: hit.x - gap, y: p.y },
          ];
    p = options.reduce((a, b) => (Math.hypot(b.x - p.x, b.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? b : a));
  }
  return p;
}

/** the page inside its margins: where the line's layout sits unless it's been given a frame */
export const marginBox = (stage: Size): Rect => ({
  x: GRID.margin,
  y: GRID.margin,
  w: stage.w - 2 * GRID.margin,
  h: stage.h - 2 * GRID.margin,
});

/**
 * `blocks` are the blocks on, at their widths and heights; `pictures` what else is on the page and
 * keeps its space (pictures, free text); `frame` the box the line's layout keeps to, the page inside
 * its margins unless it's been moved or resized.
 * The pictures take their space first: the free space's bottom-left and top-right corners move out
 * of them, the blocks hang from those corners (the foot block from the bottom-left, the tip block to
 * the top-right), and the line runs between them, so it always stretches across the space left.
 * With `tipOver` (the F/A monogram) the tip block sits over the line's end instead of beside it: its
 * right side flush with the line's end and the line stopping a gap below it, so the block is on the
 * line's upper-left side, as the foot block is on its lower-right.
 */
export function layoutLogo(
  stage: Size,
  blocks: Partial<Record<Slot, TextBoxIn>>,
  pictures: Rect[] = [],
  frame: Rect = marginBox(stage),
  tipOver = false,
): LogoLayout {
  const { lineGap } = GRID;
  const boxes: Partial<Record<Slot, Box>> = {};
  const bottomLeft = clearCorner({ x: frame.x, y: frame.y + frame.h }, pictures, 'bottom-left');
  const topRight = clearCorner({ x: frame.x + frame.w, y: frame.y }, pictures, 'top-right');

  // text never reaches into the bleed: a block keeps inside the page's margins, wherever its corner is
  const inX = (x: number, w: number) => Math.min(Math.max(x, GRID.margin), Math.max(GRID.margin, stage.w - GRID.margin - w));
  const inY = (y: number, h: number) => Math.min(Math.max(y, GRID.margin), Math.max(GRID.margin, stage.h - GRID.margin - h));
  const foot = blocks.foot;
  if (foot) boxes.foot = { x: inX(bottomLeft.x, foot.w), y: inY(bottomLeft.y - foot.h, foot.h), w: foot.w };
  const top = blocks.tip;
  if (top) boxes.tip = { x: inX(topRight.x - top.w, top.w), y: inY(topRight.y, top.h), w: top.w };

  // the tip: the line gap left of the top block, level with its top; with nothing there, the
  // top-right corner of the space
  // (over the line, a gap below the block, at its right side)
  const tip = boxes.tip
    ? tipOver
      ? { x: Math.max(boxes.tip.x + boxes.tip.w, bottomLeft.x), y: boxes.tip.y + (top?.h ?? 0) + lineGap }
      : { x: Math.max(boxes.tip.x - lineGap, bottomLeft.x), y: boxes.tip.y }
    : { x: topRight.x, y: topRight.y };
  // the foot: the line gap over the bottom block, at its left; or the bottom-left corner of the space
  const footPt = boxes.foot ? { x: boxes.foot.x, y: boxes.foot.y - lineGap } : bottomLeft;
  // in a space too short for both, the line closes up flat rather than turning over
  const line = { from: { x: footPt.x, y: Math.max(footPt.y, tip.y) }, to: tip };

  // a line that would be within LINE_FLAT of flat or upright isn't drawn (see LogoArt); the blocks at
  // its ends line up instead: too flat (a wide page), side by side, their bottoms level with the foot
  // block's; too upright (a tall one), one over the other, the top block's left side over the foot's
  const lean = (Math.atan2(Math.abs(line.to.y - line.from.y), Math.abs(line.to.x - line.from.x)) * 180) / Math.PI;
  if (boxes.tip && boxes.foot && top && foot) {
    if (lean < LINE_FLAT) boxes.tip = { ...boxes.tip, y: inY(boxes.foot.y + foot.h - top.h, top.h) };
    else if (lean > 90 - LINE_FLAT) boxes.tip = { ...boxes.tip, x: inX(boxes.foot.x, top.w) };
  }

  return { boxes, line };
}

/**
 * F/A compact: F | A on one line in the middle of the line's frame, the line a short slash between
 * them, as tall as the letters and half as wide (each letter a small gap clear of it). Stretched, F/A
 * is laid out by layoutLogo (tipOver); in between, the two are eased from one to the other.
 */
export function compactMonogram(frame: Rect, f: TextBoxIn, a: TextBoxIn): LogoLayout {
  const gap = 5;
  const lineHeight = Math.max(f.h, a.h);
  const run = lineHeight * 0.5;
  const left = frame.x + (frame.w - (f.w + gap + run + gap + a.w)) / 2;
  const top = frame.y + (frame.h - lineHeight) / 2;
  const from = { x: left + f.w + gap, y: top + lineHeight };
  const to = { x: from.x + run, y: top };
  return {
    boxes: { tip: { x: left, y: top, w: f.w }, foot: { x: to.x + gap, y: from.y - a.h, w: a.w } },
    line: { from, to },
  };
}

// ---------------------------------------------------------------------------- image blocks
//
// Pictures as web-1 places them: across whole columns, and free to bleed off the page. A picture
// starting at column 1 can run on past the margin to the page's left edge, one ending at the last
// column to its right edge, and either can run off the top or the bottom. Its height is free, held to
// the margins and the page's edges when it comes near them.

export interface ImageBlock {
  id: string;
  /** the picture in it, by its key in the browser's picture store (see imageStore); none: a placeholder */
  src?: string;
  /** the first column it covers (1-based) and how many */
  col: number;
  span: number;
  /** running past the margin to the page's edge, on the left or the right (only from the outer columns) */
  bleedL: boolean;
  bleedR: boolean;
  /** running across the gutter beside it, on the left or the right, to sit flush against a picture on the
   * next column (as web-1's arches against the diver) */
  flushL?: boolean;
  flushR?: boolean;
  /** its top and bottom, design px; 0 and the page's height are its edges, so a picture there bleeds */
  top: number;
  bottom: number;
  /** behind everything, filling the whole page; its own place is kept for when it's a block again */
  background?: boolean;
  /** a black overlay over it, darkening it, 0–100 %; missing: none */
  dim?: number;
}

/** how near (design px) an edge of a picture must come to the margin or the page's edge to hold there */
export const IMAGE_SNAP = 10;

/** a picture's rectangle on the page, its columns kept within the page's grid */
export function imageRect(stage: Size, img: ImageBlock) {
  const g = grid(stage);
  // a background fills the page, bleeding off every side
  if (img.background) return { x: 0, y: 0, w: stage.w, h: stage.h, col: 1, span: g.n, bleedL: true, bleedR: true, flushL: false, flushR: false };
  const col = Math.min(Math.max(img.col, 1), g.n);
  const span = Math.min(Math.max(img.span, 1), g.n - col + 1);
  const bleedL = img.bleedL && col === 1;
  const bleedR = img.bleedR && col + span - 1 === g.n;
  const flushL = !!img.flushL && !bleedL && col > 1;
  const flushR = !!img.flushR && !bleedR && col + span - 1 < g.n;
  const x0 = bleedL ? 0 : g.left(col) - (flushL ? GRID.gutter : 0);
  const x1 = bleedR ? stage.w : g.left(col) + g.span(span) + (flushR ? GRID.gutter : 0);
  const top = Math.min(Math.max(img.top, 0), stage.h);
  const bottom = Math.min(Math.max(img.bottom, top + 1), stage.h);
  return { x: x0, y: top, w: x1 - x0, h: bottom - top, col, span, bleedL, bleedR, flushL, flushR };
}

/** a vertical position held to the page's edge or margin when near one, or to `also` (other pictures'
 * tops and bottoms, so one can sit flush on another) */
export function snapY(stage: Size, y: number, also: number[] = []) {
  const stops = [0, GRID.margin, stage.h - GRID.margin, stage.h, ...also];
  const near = stops.find((s) => Math.abs(s - y) <= IMAGE_SNAP);
  return near ?? Math.round(y);
}

/** the stops a picture's left side can take: the page's edge (bleeding), a column's left, or across
 * the gutter to the previous column's right (flush against a picture there) */
export function leftStops(stage: Size) {
  const g = grid(stage);
  return [
    { x: 0, col: 1, bleed: true, flush: false },
    ...Array.from({ length: g.n }, (_, i) => ({ x: g.left(i + 1), col: i + 1, bleed: false, flush: false })),
    ...Array.from({ length: g.n - 1 }, (_, i) => ({ x: g.left(i + 2) - GRID.gutter, col: i + 2, bleed: false, flush: true })),
  ];
}

/** and its right side: a column's right, across the gutter to the next column's left (flush), or the
 * page's edge (bleeding) */
export function rightStops(stage: Size) {
  const g = grid(stage);
  return [
    ...Array.from({ length: g.n }, (_, i) => ({ x: g.left(i + 1) + g.col, col: i + 1, bleed: false, flush: false })),
    ...Array.from({ length: g.n - 1 }, (_, i) => ({ x: g.left(i + 2), col: i + 1, bleed: false, flush: true })),
    { x: stage.w, col: g.n, bleed: true, flush: false },
  ];
}

export const nearestStop = <T extends { x: number }>(stops: T[], x: number) =>
  stops.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));

/** a fresh picture where the page was right-clicked: from the column under the pointer, a block's
 * width of columns, 4 : 3, bleeding where it reaches an outer column */
export function newImage(stage: Size, at: Point, id: string): ImageBlock {
  const g = grid(stage);
  const col = Math.min(Math.max(Math.floor((at.x - GRID.margin + GRID.gutter / 2) / (g.col + GRID.gutter)) + 1, 1), g.n);
  const span = Math.min(g.blockCols, g.n - col + 1);
  const w = g.span(span);
  const top = snapY(stage, at.y);
  return {
    id,
    col,
    span,
    bleedL: col === 1,
    bleedR: col + span - 1 === g.n,
    top,
    bottom: Math.min(stage.h, Math.round(top + (w * 3) / 4)),
  };
}

/** the line's layout in a frame of its own: the same geometry as a picture's (whole columns, a free
 * height), its corners where the line and its end blocks sit */
export const LINE_FRAME = 'line-frame';
export function defaultFrame(stage: Size): ImageBlock {
  return { id: LINE_FRAME, col: 1, span: grid(stage).n, bleedL: false, bleedR: false, top: GRID.margin, bottom: stage.h - GRID.margin };
}

// ---------------------------------------------------------------------------- free text

/** what a new text block says until it's written: a sentence of placeholder, so it's never empty */
export const PLACEHOLDER_TEXT = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit.';

/** a block of text placed anywhere on the page: from a column's left edge, at a height */
export interface FreeText {
  id: string;
  col: number;
  top: number;
  text: string;
  style?: 'statement' | 'body';
  size?: number;
  /** its width in columns, or null to fit its text */
  cols: number | null;
  /** long words broken across lines with a hyphen */
  hyphens?: boolean;
}

/** a fresh text block where the page was right-clicked: from the column under the pointer */
export function newText(stage: Size, at: Point, id: string): FreeText {
  const g = grid(stage);
  const col = Math.min(Math.max(Math.floor((at.x - GRID.margin + GRID.gutter / 2) / (g.col + GRID.gutter)) + 1, 1), g.n);
  return { id, col, top: snapY(stage, at.y), text: PLACEHOLDER_TEXT, style: 'statement', size: 17, cols: null };
}

/** a free text block's place: its column's left edge (kept on the grid) and its top */
export function textPlace(stage: Size, t: FreeText) {
  const g = grid(stage);
  const col = Math.min(Math.max(t.col, 1), g.n);
  return { col, x: g.left(col), y: Math.min(Math.max(t.top, 0), stage.h) };
}

/**
 * The line as drawn: the parts of it outside everything it would cross (pictures, free text), each
 * kept a line gap away, so it breaks off before a block and picks up again after it.
 */
export function lineSegments(line: { from: Point; to: Point }, blocks: Rect[], drawn = 1) {
  const gap = GRID.lineGap;
  let parts: { a: number; b: number }[] = [{ a: 0, b: 1 }];
  const dx = line.to.x - line.from.x;
  const dy = line.to.y - line.from.y;
  for (const r of blocks) {
    if (r.w <= 0 || r.h <= 0) continue;
    // where the line enters and leaves the block (grown by the gap), as shares of its length
    let t0 = 0;
    let t1 = 1;
    let misses = false;
    const edges: [number, number][] = [
      [-dx, line.from.x - (r.x - gap)],
      [dx, r.x + r.w + gap - line.from.x],
      [-dy, line.from.y - (r.y - gap)],
      [dy, r.y + r.h + gap - line.from.y],
    ];
    for (const [p, q] of edges) {
      if (p === 0) {
        if (q < 0) misses = true;
        continue;
      }
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
    }
    if (misses || t0 >= t1) continue;
    parts = parts.flatMap((s) => {
      if (t1 <= s.a || t0 >= s.b) return [s];
      const out = [];
      if (t0 > s.a) out.push({ a: s.a, b: t0 });
      if (t1 < s.b) out.push({ a: t1, b: s.b });
      return out;
    });
  }
  // an animation drawing it in: only as far from its bottom-left end as it's got
  if (drawn < 1) parts = parts.map((s) => ({ a: s.a, b: Math.min(s.b, drawn) }));
  const at = (t: number) => ({ x: line.from.x + dx * t, y: line.from.y + dy * t });
  return parts.filter((s) => s.b - s.a > 1e-3).map((s) => ({ from: at(s.a), to: at(s.b) }));
}
