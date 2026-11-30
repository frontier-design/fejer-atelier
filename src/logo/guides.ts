// Smart guides: while something is dragged, its top, middle or bottom is drawn to the same line on
// anything else on the page (pictures, text) or on the page itself (its margins, its middle), and a
// thin line shows each alignment it makes, across or down, as in Figma or Illustrator. Across the
// page things already sit on the grid's columns, so there the guides only show what lines up.

import { GRID, type Rect, type Size } from './layout';

/** a guide to draw, from one end to the other, design px */
export interface Guide {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export type EdgeY = 'top' | 'middle' | 'bottom';

const ys = (r: Rect) => ({ top: r.y, middle: r.y + r.h / 2, bottom: r.y + r.h });
const xs = (r: Rect) => [r.x, r.x + r.w / 2, r.x + r.w];

/** the page's own lines: its margins and its middle, across and down */
const pageYs = (page: Size) => [GRID.margin, page.h / 2, page.h - GRID.margin];
const pageXs = (page: Size) => [GRID.margin, page.w / 2, page.w - GRID.margin];

/**
 * How far to move a rectangle up or down so one of its `edges` lands on the nearest line of another
 * rectangle (its top, middle or bottom) or of the page, if one is within `within` design px; 0 if none.
 */
export function alignY(moving: Rect, others: Rect[], page: Size, edges: EdgeY[], within: number) {
  const mine = ys(moving);
  const lines = [...others.flatMap((o) => Object.values(ys(o))), ...pageYs(page)];
  let best = 0;
  let bestAbs = within + 1e-6;
  for (const e of edges) {
    for (const t of lines) {
      const d = t - mine[e];
      if (Math.abs(d) < bestAbs) {
        best = d;
        bestAbs = Math.abs(d);
      }
    }
  }
  return bestAbs <= within ? best : 0;
}

/** the guides a rectangle makes where it is: every line of it that lines up with another's, or the page's */
export function guidesFor(r: Rect, others: Rect[], page: Size): Guide[] {
  const out: Guide[] = [];
  const eq = (a: number, b: number) => Math.abs(a - b) < 0.5;
  const mineY = Object.values(ys(r));
  const mineX = xs(r);
  for (const o of others) {
    for (const y of mineY)
      if (Object.values(ys(o)).some((t) => eq(t, y)))
        out.push({ x1: Math.min(r.x, o.x), y1: y, x2: Math.max(r.x + r.w, o.x + o.w), y2: y });
    for (const x of mineX)
      if (xs(o).some((t) => eq(t, x))) out.push({ x1: x, y1: Math.min(r.y, o.y), x2: x, y2: Math.max(r.y + r.h, o.y + o.h) });
  }
  for (const y of mineY) if (pageYs(page).some((t) => eq(t, y))) out.push({ x1: 0, y1: y, x2: page.w, y2: y });
  for (const x of mineX) if (pageXs(page).some((t) => eq(t, x))) out.push({ x1: x, y1: 0, x2: x, y2: page.h });
  return out;
}
