// Layouts to start from, each one of web-1's: the page set up in one click (the line and its ends, the
// pictures, the type's colour), in columns, so it fits whatever size the page is. The statement and the
// logo already written are kept (each put at the end its layout wants it), and a picture already
// chosen is carried into the layout's picture.

import type { TextSlot } from '../logo/LogoArt';
import { GRID, grid, LINE_FRAME, type ImageBlock, type Size, type Slot } from '../logo/layout';

export type LayoutPreset = 'feature' | 'wide' | 'pair' | 'bleed';

export interface PresetResult {
  blocks: Record<Slot, TextSlot>;
  images: ImageBlock[];
  frame: ImageBlock | null;
  ink: 'black' | 'white';
}

/**
 * - Feature: a picture across the top right (from the fifth column of twelve, down half the page),
 *   bleeding off the top and the right; under it the line,
 *   from the bottom left up to the logo just below the picture's corner, the statement under the
 *   line's foot.
 * - Wide: the same with the picture right across the top, bleeding off the top and both sides, down
 *   just past the middle; the statement across eight columns of twelve.
 * - Pair: two pictures along the top, sharing an edge: a smaller one from the left edge across five
 *   columns of twelve, down two fifths of the page, and against it a taller one from there to the right
 *   edge, down three fifths; the line, logo and statement under the taller one, as Feature's.
 * - Full bleed: the hero's way round over a picture filling the page, darkened a little, the type and
 *   line white; the statement across the last five columns of twelve, at the top.
 */
export function layoutPreset(
  kind: LayoutPreset,
  size: Size,
  current: { blocks: Record<Slot, TextSlot>; images: ImageBlock[] },
  defaults: { statement: string; logo: string },
): PresetResult {
  const g = grid(size);
  // the words already written: the logo is the block that says it; the statement is the other one. Each
  // keeps its style and size but fits its text, the layout setting its width
  const norm = (t: string) => t.replace(/\s+/g, ' ').trim().toLowerCase();
  const on = (['tip', 'foot'] as Slot[]).map((s) => current.blocks[s]).filter((b) => b.on);
  const isLogo = (b: TextSlot) => norm(b.text) === norm(defaults.logo);
  const fresh = (text: string): TextSlot => ({ on: true, text, cols: null, style: 'statement' });
  const logo: TextSlot = { ...(on.find(isLogo) ?? fresh(defaults.logo)), on: true, cols: null };
  const statement: TextSlot = { ...(on.find((b) => !isLogo(b)) ?? fresh(defaults.statement)), on: true, cols: null };
  // the type a size up from the hero's: 23 px on a page 1080 wide, in step with the page's width
  const type = Math.max(12, Math.round((23 * size.w) / 1080));
  // the default statement's line break is the hero's; in these layouts it flows across its columns
  const flowing = (t: string) => (norm(t) === norm(defaults.statement) ? t.replace(/\s*\n\s*/g, ' ') : t);
  // the picture already on the page, if one has been chosen, goes into the layout's
  // (the first into the main one; a second, into a layout's second picture)
  const srcs = current.images.filter((i) => i.src).map((i) => i.src!);
  const picture = (img: Omit<ImageBlock, 'id' | 'src'>, nth = 0): ImageBlock => ({ id: crypto.randomUUID(), ...(srcs[nth] ? { src: srcs[nth] } : {}), ...img });

  if (kind === 'feature' || kind === 'wide' || kind === 'pair') {
    const wide = kind === 'wide';
    const pair = kind === 'pair';
    // Feature: the picture from the fifth column of twelve (as many of every twelve on a narrower
    // grid) to the right edge, down half the page. Wide: edge to edge, just past the middle.
    // The line's frame under it, a line gap clear
    // (Pair's taller picture from the sixth, the smaller one across the five before it)
    const col = wide ? 1 : Math.max(pair ? 2 : 1, Math.round((g.n * (pair ? 5 : 4)) / 12) + 1);
    const bottom = Math.round(size.h * (wide ? 0.527 : pair ? 0.6 : 0.5));
    // Pair's smaller picture, top left, flush against the main one (across the gutter between them)
    const second = pair ? [picture({ col: 1, span: col - 1, bleedL: true, bleedR: false, flushR: true, top: 0, bottom: Math.round(size.h * 0.4) }, 1)] : [];
    return {
      // the other way round: the logo at the tip, under the picture's corner; the statement under the
      // foot, across seven (or eight) columns of twelve
      blocks: {
        tip: { ...logo, size: type },
        foot: {
          ...statement,
          text: flowing(statement.text),
          size: type,
          cols: Math.max(2, Math.round((g.n * (wide ? 8 : 7)) / 12)),
        },
      },
      images: [...second, picture({ col, span: g.n - col + 1, bleedL: wide, bleedR: true, top: 0, bottom })],
      frame: { id: LINE_FRAME, col: 1, span: g.n, bleedL: false, bleedR: false, top: bottom + GRID.lineGap, bottom: size.h - GRID.margin },
      ink: 'black',
    };
  }
  return {
    blocks: {
      tip: { ...statement, text: flowing(statement.text), size: type, cols: Math.max(2, Math.round((g.n * 5) / 12)) },
      foot: { ...logo, size: type },
    },
    images: [picture({ col: 1, span: g.n, bleedL: true, bleedR: true, top: 0, bottom: size.h, background: true, dim: 25 })],
    frame: null,
    ink: 'white',
  };
}
