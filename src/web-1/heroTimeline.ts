// The hero's scroll, as one timeline. Times are in screens scrolled; sizes come from the Figma frames
// (MacBook Air, 1280 × 832) as shares of the screen, so the whole sequence scales to any screen.
// The stage stays pinned for all of it, and lets go of the screen only when it's done.
//
// One picture frame, and every move is a single step:
//   1. The frame grows out of the screen's bottom-left corner into a band across its foot (the
//      door, edge to edge, the bottom 42%), and holds there a moment; then it grows on to cover the
//      screen. The hero type stays where it is throughout: the picture comes in behind it, and the
//      type (and its line) turns white where it's in front of it.
//   2. The hero type fades out. Its line doesn't: it stays in sight the whole way, white over the
//      picture as the type is, ink off it.
//   3. The frame scales straight down into the top-right corner, where the trees sit (4 columns,
//      flush to the top and right edges); then the trees grow out of its bottom-left corner over the
//      door — the same grow-from-the-corner as everything else, no crossfade. As the frame goes, the
//      line, uncovered, moves from the hero's place to the philosophy's.
//   4. "01 Philosophy" at the line's tip and the statement at its foot come in, line by line.
//   5. The philosophy makes room: its line collapses and its statement rides up to Figma frame 59's
//      place (ending at 626 of 832), while 02 Approach animates in below it — the diver growing out
//      of the screen's bottom-left corner, then its label and copy fading in. Then the page scrolls.
//
// Pictures never scale as they come in: they sit still at their full size and a mask opens over them
// out of a corner (see Cover), so the browser only repaints, which keeps the motion smooth.

import { rectTrack, track, type Key, type Rect } from '../motion/track';

/** how many screens of scrolling the whole sequence takes, before the page scrolls on */
export const SCREENS = 6.6;

/** when (in screens scrolled) the picture has grown to cover the whole screen — a place the page
 * snaps to (see snap.ts) */
export const FULL_AT = 2;

/** the band: the frame across the foot of the screen, its top at Figma's 484 of 832; reached at
 * BAND_AT screens and held until BAND_HOLD */
export const BAND_SHARE = 484 / 832;
const BAND_AT = 1;
const BAND_HOLD = 1.25;

/** where the hero type has faded out (the nav in it with it): the menu takes over from there */
export const HERO_GONE = 2.4;

/** where the philosophy is all in, before it starts making room for 02 Approach (a nav link's
 * target): its text is in at 4.8, and it rides up from 4.9 */
export const PHILOSOPHY_AT = 4.85;

/** where the philosophy's statement ends once it has made room (Figma frame 59: 626 of 832), and the
 * gap (30 of 1280) between it and 02 Approach below */
export const PHILOSOPHY_SHARE = 626 / 832;
export const philosophyGap = (W: number) => fluid(30, W, 18, 45);
/** where 02 Approach sits on the pinned stage: a gap under the made-room philosophy */
export const approachTop = (W: number, H: number) => H * PHILOSOPHY_SHARE + philosophyGap(W);

const NARROW = 760; // matches the CSS breakpoint

export interface Grid {
  margin: number;
  gutter: number;
  columns: number;
}

export interface Measured {
  /** the hero logo's height, px (the hero line's foot is a gutter over it) */
  logoH: number;
  /** the "01 Philosophy" label's width, and its and the statement's heights, px */
  labelW: number;
  labelH: number;
  bodyH: number;
}

export interface Point {
  x: number;
  y: number;
}

/** a photo filling a box the way object-fit: cover would, done with a translate and a scale of a
 * fixed-size layer (base w × h) instead of resizing it */
export interface Cover {
  x: number;
  y: number;
  scale: number;
}

export function cover(base: { w: number; h: number }, r: Rect): Cover {
  const scale = Math.max(r.w / base.w, r.h / base.h);
  return { x: r.x + r.w / 2 - (scale * base.w) / 2, y: r.y + r.h / 2 - (scale * base.h) / 2, scale };
}

export interface HeroFrame {
  /** the picture frame (the door's), and the door filling it */
  frame: Rect;
  door: Cover;
  /** the trees: their frame, opening out of the picture frame's bottom-left corner; the trees
   * filling it; and the box they settle in, which their layer is sized to */
  treesRect: Rect;
  trees: Cover;
  treesBox: Rect;
  /** the hero type: ink and the white copy over the frame */
  heroOpacity: number;
  /** whether the line is still the hero's own (drawn in its row, by the intro); as soon as the
   * picture starts coming in, the philosophy's line takes over in the same place (it has a white
   * copy for over the picture), and carries it on */
  heroLine: boolean;
  line: { from: Point; to: Point };
  /** the philosophy type coming in (0–1; its lines follow one after another) */
  textIn: number;
  /** where the label's top-left corner sits, px: the line's tip is a gutter to its left */
  label: Point;
  /** where the philosophy's statement ends, px from the top */
  room: number;
  /** 02 Approach: how far the diver has grown, and its label and copy coming in (0–1) */
  approachGrow: number;
  approachText: number;
}

const at = (screens: number) => screens / SCREENS;
const keys = (...ks: [number, number][]): Key[] => ks.map(([s, v]) => [at(s), v]);
/** a size from the 1280-wide frame, scaled to this screen */
const fluid = (px: number, W: number, min: number, max: number) => Math.min(Math.max((px * W) / 1280, min), max);

/** the stage at a point in the timeline (0–1), on a W × H screen */
export function heroFrame(progress: number, W: number, H: number, grid: Grid, m: Measured): HeroFrame {
  const { margin, gutter, columns } = grid;
  const t = progress;
  const column = (W - 2 * margin - (columns - 1) * gutter) / columns;

  // the frame: from the screen's bottom-left corner, to a band across its foot, to the whole screen,
  // to the trees' place top-right — the last 4 columns and the margin, flush to the top and right
  // edges (Figma 860, 0, 420 × 365; wider on phones)
  const corner: Rect = { x: 0, y: H, w: 0, h: 0 };
  const bandTop = H * BAND_SHARE;
  const band: Rect = { x: 0, y: bandTop, w: W, h: H - bandTop };
  const full: Rect = { x: 0, y: 0, w: W, h: H };
  const treesX = W < NARROW ? W * 0.4 : margin + (columns - 4) * (column + gutter);
  const treesBox: Rect = { x: treesX, y: 0, w: W - treesX, h: (W - treesX) * (365 / 420) };
  const frame = rectTrack(
    [
      [at(0), corner],
      [at(BAND_AT), band],
      [at(BAND_HOLD), band],
      [at(FULL_AT), full],
      [at(3.6), treesBox],
    ],
    t,
  );
  // the trees grow out of the frame's bottom-left corner until they fill it
  const grow = track(keys([3.1, 0], [4.2, 1]), t);
  const treesRect: Rect = { x: frame.x, y: frame.y + frame.h * (1 - grow), w: frame.w * grow, h: frame.h * grow };

  // the statement's foot: on the bottom margin, then up to its made-room place
  const room = track(keys([4.9, H - margin], [5.7, H * PHILOSOPHY_SHARE]), t);

  // the label: on the top margin, at the last column it fits in clear of the trees; on phones, where
  // the trees take most of the width, under the trees at their left edge
  const colStart = (i: number) => margin + i * (column + gutter);
  let label: Point;
  if (W < NARROW) label = { x: treesX, y: treesBox.h + gutter };
  else {
    let i = columns - 1;
    while (i > 1 && colStart(i) + m.labelW > treesX - gutter) i--;
    label = { x: colStart(i), y: margin };
  }
  // the line, top-left to top-left as everywhere. At first it's the hero's: its foot a gutter over
  // the logo, its tip a gutter short of the statement (the hero row's line,
  // over columns 1–8, 1–6 on phones). As the frame moves off it, it moves on to the philosophy's:
  // its foot a gutter over the statement's top-left corner (riding up with it later), its tip a
  // gutter to the left of the label's, level with its top
  const heroFoot = { x: margin, y: H - margin - m.logoH - gutter };
  const heroTip = { x: colStart(W < NARROW ? 6 : 8) - gutter, y: margin };
  const foot = { x: margin, y: room - m.bodyH - gutter };
  const tip = { x: label.x - gutter, y: Math.min(label.y, foot.y) };
  const move = track(keys([FULL_AT, 0], [3.6, 1]), t);
  const lerp = (a: Point, b: Point) => ({ x: a.x + (b.x - a.x) * move, y: a.y + (b.y - a.y) * move });
  const from = lerp(heroFoot, foot);
  const to = lerp(heroTip, tip);

  return {
    frame,
    // growing in, a picture sits still at the size it will fill and its frame opens over it, a mask
    // out of the corner; only once it's in does it move with its frame
    door: cover({ w: W, h: H }, t < at(FULL_AT) ? full : frame),
    treesRect,
    trees: cover(treesBox, frame),
    treesBox,
    heroOpacity: track(keys([1.8, 1], [2.4, 0]), t),
    heroLine: frame.w < 0.5,
    line: { from, to },
    textIn: track(keys([3.9, 0], [4.8, 1]), t),
    label,
    room,
    approachGrow: track(keys([5.0, 0], [6.1, 1]), t),
    approachText: track(keys([5.6, 0], [6.5, 1]), t),
  };
}
