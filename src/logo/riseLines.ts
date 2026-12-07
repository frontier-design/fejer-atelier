// Text coming in (or going out) in an animation, as web-1's does (SplitLines): line by line, each line
// rising out of its own mask a beat after the one above, on the brand's curve. Driven by the
// animation's time rather than a CSS transition, so scrubbing, playing and the video all show the
// same frame.

import { ease } from '../motion/ease';

/** web-1's timings (.split[data-reveal='lines']): each line rises over 1.1 s and fades in over
 * 0.8 s, 70 ms after the one above */
const RISE = 1.1;
const FADE = 0.8;
const STAGGER = 0.07;

/** a block coming in or going out over a stretch of the animation */
export interface Rise {
  /** seconds into the stretch, and how long it is */
  elapsed: number;
  length: number;
  /** going out: from the start of the stretch (as the line moves away), each line sinking back into
   * its mask, top line first */
  out: boolean;
  /** coming in: seconds to wait first (while the line eases over to make room for it) */
  delay?: number;
}

/**
 * Where line `i` of `n` is: `y` how far it has risen into place and `o` how far it has faded in, both
 * 0–1. The lines keep web-1's timings when the stretch has room for them; a shorter one closes them
 * up, so the last line is always in place by its end.
 */
export function lineAt(i: number, n: number, rise: Rise) {
  const wait = rise.out ? 0 : (rise.delay ?? 0);
  const len = Math.max(rise.length - wait, 0.001);
  const stagger = n > 1 ? Math.min(STAGGER, (len * 0.4) / (n - 1)) : 0;
  const d = Math.min(RISE, len - stagger * (n - 1));
  const s = rise.elapsed - wait - i * stagger;
  const clamp = (v: number) => Math.min(Math.max(v, 0), 1);
  const y = ease(clamp(s / d));
  const o = ease(clamp(s / ((d * FADE) / RISE)));
  return rise.out ? { y: 1 - y, o: 1 - o } : { y, o };
}

/**
 * The lines a text element is set in, as the browser broke them: its characters grouped by the row
 * they sit on. Where a word is broken across two lines (hyphenation), the line it breaks from ends
 * in a hyphen, as drawn.
 */
export function measureLines(el: HTMLElement): string[] {
  const lines: string[] = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let row = Number.NaN;
  let rowH = 0;
  let cur = '';
  let prev = '';
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const text = node.data;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (/\s/.test(ch)) {
        cur += ch === '\n' ? '' : ' ';
        prev = ' ';
        continue;
      }
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const r = range.getClientRects()[0];
      if (!r) continue;
      if (Number.isNaN(row)) {
        row = r.top;
        rowH = r.height;
      } else if (r.top > row + rowH / 2) {
        // a new row: a word broken across it ends the last row in a hyphen
        const broken = /\p{L}/u.test(prev) && /\p{L}/u.test(ch);
        lines.push(cur.trim() + (broken ? '-' : ''));
        cur = '';
        row = r.top;
        rowH = r.height;
      }
      cur += ch;
      prev = ch;
    }
  }
  if (cur.trim() || !lines.length) lines.push(cur.trim());
  return lines;
}
