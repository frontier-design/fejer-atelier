// The team's scroll, as one timeline (Figma Web – Transition, frame app-2: 1280 wide, here mirrored so
// it moves the way the page's line runs: up from the bottom left). The stage stays pinned while it
// plays, then the page scrolls on.
//
// The photos ride a conveyor of slots, all sitting on one baseline. As everywhere on the page,
// pictures that meet sit flush, and they run off the screen's edge:
//   tiny  — nothing yet, in the screen's bottom-left corner
//   small — off the left edge to column 2; as tall as 2 columns at Figma's 200 × 235
//   big   — flush against it, columns 3–7 (Figma 511 × 500); its member's name and bio on the right
//   gone  — shrunk away into the big slot's bottom-right corner
// Everything moves along the line, left to right and up: the next photo's slot opens out of the corner
// into the small slot, the small one grows up and on into the big slot, and the big one closes away
// into its far corner. The slots are masks: the photos themselves never scale (see stillAt). Arriving is the same move: the first photo grows out of the corner, through the
// small slot into the big one, the next following it in. Three members, so two steps after that; on
// the last nothing is left to come in, and the line draws across the small slot instead.

import { track, type Key, type Rect } from '../motion/track';

/** how many screens of scrolling the sequence takes while the stage is pinned */
export const TEAM_SCREENS = 3;

/** the conveyor (-2: nothing in yet; 0: the first member in; then a step per member), keyed to
 * screens scrolled since the stage pinned — negative while it's still coming up the screen */
const STEP_KEYS: Key[] = [
  [-0.6, -2], // arriving: the photos fill in as it comes up the screen…
  [0.5, 0], // …and settle once it's pinned
  [0.7, 0],
  [1.6, 1],
  [1.9, 1],
  [2.8, 2],
  [3, 2],
];

/** how far the conveyor has moved (-2 → 2) after `screens` scrolled since the stage pinned */
export const teamStep = (screens: number) => track(STEP_KEYS, screens);

export interface TeamSlots {
  big: Rect;
  small: Rect;
  tiny: Rect;
  gone: Rect;
  /** the line that takes the small slot at the end: on the grid, not bleeding, from the left margin
   * at the foot up to a gutter short of the big photo's top-left corner */
  line: { from: { x: number; y: number }; to: { x: number; y: number } };
  /** the photos' area: as wide as given, as tall as the big slot */
  height: number;
}

/**
 * The slots inside the photos' area, which runs from the screen's left edge to the big slot's last
 * column, `width` wide. The big slot takes the last `bigColumns` grid columns (each `column` wide);
 * the small one is flush against it, off the edge. Proportions from Figma: big 511 × 500 (or
 * `height` tall, when it runs on to the foot of the screen), small 200 × 235 over 2 columns. The
 * closing line's foot sits `footGap` above the baseline.
 */
export function teamSlots(
  width: number,
  column: number,
  gutter: number,
  margin: number,
  bigColumns: number,
  height?: number,
  footGap = 0,
): TeamSlots {
  const bigW = bigColumns * column + (bigColumns - 1) * gutter;
  const bigH = height ?? bigW * (500 / 511);
  const bigX = width - bigW;
  const smallH = Math.min((2 * column + gutter) * (235 / 200), bigH);
  return {
    big: { x: bigX, y: 0, w: bigW, h: bigH },
    small: { x: 0, y: bigH - smallH, w: bigX, h: smallH },
    tiny: { x: 0, y: bigH, w: 0, h: 0 },
    gone: { x: width, y: bigH, w: 0, h: 0 },
    // the page's line rule, top-left to top-left: from the left margin, its foot a gap above the
    // baseline, up to a gutter short of the big photo's top-left corner, level with its top
    line: {
      from: { x: margin, y: bigH - footGap },
      to: { x: bigX - gutter, y: 0 },
    },
    height: bigH,
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpRect = (a: Rect, b: Rect, t: number): Rect => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  w: lerp(a.w, b.w, t),
  h: lerp(a.h, b.h, t),
});

/** where a photo sits at a place on the conveyor: -1 gone, 0 big, 1 small, 2 tiny (and between) */
export function slotAt(slots: TeamSlots, place: number): Rect {
  const order = [slots.gone, slots.big, slots.small, slots.tiny];
  const p = Math.min(Math.max(place, -1), 2) + 1;
  const i = Math.min(Math.floor(p), 2);
  return lerpRect(order[i], order[i + 1], p - i);
}

/**
 * Where a photo's layer (the big slot's size, never scaled) sits at a place on the conveyor, so its
 * slot is a mask moving over it rather than the photo resizing. Coming in (tiny to small) it sits
 * still, centred on the small slot, as the slot opens over it out of the corner; from small to big it
 * slides, in step with the slot, to fill the big slot exactly; going (big to gone) it sits still as
 * the slot closes into the far corner.
 */
export function stillAt(slots: TeamSlots, place: number): { x: number; y: number } {
  const { big, small } = slots;
  const atSmall = { x: small.x + small.w / 2 - big.w / 2, y: small.y + small.h / 2 - big.h / 2 };
  const t = Math.min(Math.max(place, 0), 1);
  return { x: lerp(big.x, atSmall.x, t), y: lerp(big.y, atSmall.y, t) };
}

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);

/**
 * How far member `k`'s name and bio are in (0–1) at conveyor step `s`. Each comes in over the second
 * half of the step that brings its photo into the big slot (the first one's as the section arrives),
 * and goes out over the first half of the step that takes it away. The last stays.
 */
export function textIn(k: number, count: number, s: number): number {
  const inn = clamp01((s - (k - 1) - 0.5) / 0.5);
  const out = k === count - 1 ? 1 : 1 - clamp01((s - k) / 0.45);
  return Math.min(inn, out);
}
