// Layouts to start from, each one of web-1's: the page set up in one click (the line and its ends, the
// pictures, the type's colour), in columns, so it fits whatever size the page is. Whatever's written at
// the line's ends is kept, and a picture already chosen is carried into the layout's picture.

import type { TextSlot } from '../logo/LogoArt';
import { GRID, grid, LINE_FRAME, type ImageBlock, type Size, type Slot } from '../logo/layout';

export type LayoutPreset = 'statement' | 'bleed' | 'split';

export interface PresetResult {
  blocks: Record<Slot, TextSlot>;
  images: ImageBlock[];
  frame: ImageBlock | null;
  ink: 'black' | 'white';
}

/**
 * - Statement: web-1's hero. The line corner to corner, the statement at its tip, the logo at its foot,
 *   nothing else.
 * - Full bleed: the same over a picture filling the page, darkened a little, the type and line white.
 * - Split: a picture down the left half, bleeding off the page's edges, as web-1's diver; the line
 *   and its ends across the right half.
 */
export function layoutPreset(
  kind: LayoutPreset,
  size: Size,
  current: { blocks: Record<Slot, TextSlot>; images: ImageBlock[] },
  defaults: { statement: string; logo: string },
): PresetResult {
  const g = grid(size);
  const keep = (s: Slot, text: string): TextSlot => {
    const b = current.blocks[s];
    // what's written there already (fitting its text, each layout setting its own width), or the
    // layout's own words
    return b.on ? { ...b, cols: null } : { on: true, text, cols: null, style: 'statement' };
  };
  const blocks = { tip: keep('tip', defaults.statement), foot: keep('foot', defaults.logo) };
  // the picture already on the page, if one has been chosen, goes into the layout's
  const src = current.images.find((i) => i.src)?.src;
  const picture = (img: Omit<ImageBlock, 'id' | 'src'>): ImageBlock => ({ id: crypto.randomUUID(), ...(src ? { src } : {}), ...img });

  if (kind === 'statement') return { blocks, images: [], frame: null, ink: 'black' };
  if (kind === 'bleed') {
    return {
      blocks,
      images: [picture({ col: 1, span: g.n, bleedL: true, bleedR: true, top: 0, bottom: size.h, background: true, dim: 25 })],
      frame: null,
      ink: 'white',
    };
  }
  const half = Math.max(1, Math.floor(g.n / 2));
  // the statement kept to half of the right half, so the line has room beside it
  const tipCols = Math.max(2, Math.floor((g.n - half) / 2));
  return {
    blocks: { ...blocks, tip: { ...blocks.tip, cols: blocks.tip.cols === null ? tipCols : Math.min(blocks.tip.cols, tipCols) } },
    images: [picture({ col: 1, span: half, bleedL: true, bleedR: false, top: 0, bottom: size.h })],
    frame: { id: LINE_FRAME, col: half + 1, span: g.n - half, bleedL: false, bleedR: false, top: GRID.margin, bottom: size.h - GRID.margin },
    ink: 'black',
  };
}

/** a small drawing of each layout, for its button */
export function PresetThumb({ kind }: { kind: LayoutPreset }) {
  const ink = kind === 'bleed' ? '#fff' : 'currentColor';
  return (
    <svg width="22" height="28" viewBox="0 0 22 28" aria-hidden="true">
      <rect x="0.5" y="0.5" width="21" height="27" rx="2" fill={kind === 'bleed' ? 'currentColor' : 'none'} fillOpacity={kind === 'bleed' ? 0.55 : 1} stroke="currentColor" strokeOpacity="0.35" />
      {kind === 'split' && <rect x="0.5" y="0.5" width="10.5" height="27" rx="2" fill="currentColor" fillOpacity="0.3" />}
      {kind === 'split' ? (
        <>
          <path d="M12.5 24 18.5 7.5" stroke={ink} strokeWidth="0.9" />
          <path d="M19 4h1.5M19 5.5h1.5M12.5 25.5h2" stroke={ink} strokeWidth="0.9" />
        </>
      ) : (
        <>
          <path d="M3 24 15.5 7.5" stroke={ink} strokeWidth="0.9" />
          <path d="M16 4h3.5M16 5.5h3.5M3 25.5h2.5" stroke={ink} strokeWidth="0.9" />
        </>
      )}
    </svg>
  );
}
