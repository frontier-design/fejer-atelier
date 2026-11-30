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

/**
 * `blocks` are the blocks on, at their widths and heights; `pictures` the picture blocks on the page.
 * The pictures take their space first: the free space's bottom-left and top-right corners move out
 * of them, the blocks hang from those corners (the foot block from the bottom-left, the tip block to
 * the top-right), and the line runs between them, so it always stretches across the space left.
 */
export function layoutLogo(stage: Size, blocks: Partial<Record<Slot, TextBoxIn>>, pictures: Rect[] = []): LogoLayout {
  const { margin, lineGap } = GRID;
  const boxes: Partial<Record<Slot, Box>> = {};
  const bottomLeft = clearCorner({ x: margin, y: stage.h - margin }, pictures, 'bottom-left');
  const topRight = clearCorner({ x: stage.w - margin, y: margin }, pictures, 'top-right');

  const foot = blocks.foot;
  if (foot) boxes.foot = { x: bottomLeft.x, y: bottomLeft.y - foot.h, w: foot.w };
  const top = blocks.tip;
  if (top) boxes.tip = { x: topRight.x - top.w, y: topRight.y, w: top.w };

  // the tip: the line gap left of the top block; with nothing there, the top-right corner of the space
  const tip = { x: boxes.tip ? Math.max(boxes.tip.x - lineGap, bottomLeft.x) : topRight.x, y: topRight.y };
  // the foot: the line gap over the bottom block, or the bottom-left corner of the space
  const footY = boxes.foot ? boxes.foot.y - lineGap : bottomLeft.y;
  // in a space too short for both, the line closes up flat rather than turning over
  const line = { from: { x: bottomLeft.x, y: Math.max(footY, tip.y) }, to: tip };

  return { boxes, line };
}

// ---------------------------------------------------------------------------- image blocks
//
// Pictures as web-1 places them: across whole columns, and free to bleed off the page. A picture
// starting at column 1 can run on past the margin to the page's left edge, one ending at the last
// column to its right edge, and either can run off the top or the bottom. Its height is free, held to
// the margins and the page's edges when it comes near them.

export interface ImageBlock {
  id: string;
  /** the first column it covers (1-based) and how many */
  col: number;
  span: number;
  /** running past the margin to the page's edge, on the left or the right (only from the outer columns) */
  bleedL: boolean;
  bleedR: boolean;
  /** its top and bottom, design px; 0 and the page's height are its edges, so a picture there bleeds */
  top: number;
  bottom: number;
}

/** how near (design px) an edge of a picture must come to the margin or the page's edge to hold there */
export const IMAGE_SNAP = 10;

/** a picture's rectangle on the page, its columns kept within the page's grid */
export function imageRect(stage: Size, img: ImageBlock) {
  const g = grid(stage);
  const col = Math.min(Math.max(img.col, 1), g.n);
  const span = Math.min(Math.max(img.span, 1), g.n - col + 1);
  const bleedL = img.bleedL && col === 1;
  const bleedR = img.bleedR && col + span - 1 === g.n;
  const x0 = bleedL ? 0 : g.left(col);
  const x1 = bleedR ? stage.w : g.left(col) + g.span(span);
  const top = Math.min(Math.max(img.top, 0), stage.h);
  const bottom = Math.min(Math.max(img.bottom, top + 1), stage.h);
  return { x: x0, y: top, w: x1 - x0, h: bottom - top, col, span, bleedL, bleedR };
}

/** a vertical position held to the page's edge or margin when near one */
export function snapY(stage: Size, y: number) {
  const stops = [0, GRID.margin, stage.h - GRID.margin, stage.h];
  const near = stops.find((s) => Math.abs(s - y) <= IMAGE_SNAP);
  return near ?? Math.round(y);
}

/** the column edge stops a picture's left side can take: the page's edge (bleeding), or a column's left */
export function leftStops(stage: Size) {
  const g = grid(stage);
  return [{ x: 0, col: 1, bleed: true }, ...Array.from({ length: g.n }, (_, i) => ({ x: g.left(i + 1), col: i + 1, bleed: false }))];
}

/** and its right side: a column's right, or the page's edge (bleeding) */
export function rightStops(stage: Size) {
  const g = grid(stage);
  return [
    ...Array.from({ length: g.n }, (_, i) => ({ x: g.left(i + 1) + g.col, col: i + 1, bleed: false })),
    { x: stage.w, col: g.n, bleed: true },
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
