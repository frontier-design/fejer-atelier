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

/**
 * `blocks` are the blocks on, at their widths and heights. The foot block hangs from the left margin;
 * the tip block reaches to the right margin, so widening it moves its left edge (and the tip with it).
 */
export function layoutLogo(stage: Size, blocks: Partial<Record<Slot, TextBoxIn>>): LogoLayout {
  const { margin, lineGap } = GRID;
  const boxes: Partial<Record<Slot, Box>> = {};

  for (const slot of SLOTS) {
    const t = blocks[slot];
    if (!t) continue;
    const w = t.w;
    const x = slot === 'foot' ? margin : stage.w - margin - w;
    const y = slot === 'tip' ? margin : stage.h - margin - t.h;
    boxes[slot] = { x, y, w };
  }

  // the tip: the line gap left of the top block; with nothing there, the line stretches the whole way,
  // to the top-right corner
  const tip = { x: boxes.tip ? Math.max(boxes.tip.x - lineGap, margin) : stage.w - margin, y: margin };
  // the foot: the line gap over the bottom block, or on the bottom-left corner when there's none
  const footY = boxes.foot ? boxes.foot.y - lineGap : stage.h - margin;
  // in a canvas too short for both, the line closes up flat rather than turning over
  const line = { from: { x: margin, y: Math.max(footY, tip.y) }, to: tip };

  return { boxes, line };
}
