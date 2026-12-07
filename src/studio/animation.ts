// Keyframe animation. A keyframe is the page as it was saved at a moment (its size, text, pictures,
// the line's frame and its look); playing runs from one to the next. In between, what's in both moves:
// pictures and free text slide and resize, type sizes ease, the line's frame and opacity ease (and the
// line, laid out live from all that, follows), on the brand's easing curve. A picture in only one
// comes in (or goes out) as web-1's do, a mask opening from its bottom-left corner to the top right;
// text in only one rises in line by line, as web-1's does, and the line, shown in only one, draws out from its bottom-left end
// (or back into it). Choices that can't
// be in between (a style, a weight, what a block says) switch halfway.

import type { TextSlot } from '../logo/LogoArt';
import { ease as brandEase } from '../motion/ease';
import type { Rise } from '../logo/riseLines';
import { defaultFrame, imageRect, textPlace, type FreeText, type ImageBlock, type Rect, type Size, type Slot } from '../logo/layout';

/** the part of the design a keyframe holds */
export interface AnimState {
  blocks: Record<Slot, TextSlot>;
  texts: FreeText[];
  images: ImageBlock[];
  frame: ImageBlock | null;
  lineOpacity: number;
  lineShown: boolean;
  lineWeight: string;
  /** the type and line's colour, 'black' or 'white'; missing in keyframes made before it: black */
  ink?: string;
  /** the F/A monogram's line, 'compact' or 'stretched'; missing in keyframes made before it: compact */
  monogramLine?: string;
  /** the text unseen, to rise in later in its place: an animation's start, so the line can draw in
   * first, corner to corner, then ease over to its ends as the text comes in */
  textHidden?: boolean;
  /** the page's size; missing in keyframes made before it was animated (the page's own size then) */
  canvas?: Size;
}

export interface Keyframe {
  id: string;
  /** seconds from the start */
  time: number;
  state: AnimState;
  /** written by an animation preset and not changed since (another preset replaces it without asking) */
  preset?: boolean;
}

/** what the page shows between two keyframes: a state to draw, and where things are on the way */
export interface Pose {
  state: AnimState;
  imageRects: Record<string, Rect>;
  textPos: Record<string, { x: number; y: number }>;
  /** type size by block ('tip', 'foot', or a free block's id) */
  textSize: Record<string, number>;
  /** how far each thing has faded in, 0–1, by id (free text, 'tip', 'foot'): everything in both, 1 */
  alpha: Record<string, number>;
  /** how far each picture or text block coming in or going out is uncovered, 0–1, by id ('tip' and
   * 'foot' for the line's ends): as web-1's pictures, a mask opening out of its bottom-left corner to
   * the top right (and closing back into it) */
  mask: Record<string, number>;
  /** the blocks at the line's ends on in each keyframe, and how far (eased) it is from one to the
   * other: the line's layout eases between the two */
  ends: { a: Slot[]; b: Slot[]; k: number };
  /** each text block coming in or going out ('tip', 'foot', or a free block's id): line by line */
  rise: Record<string, Rise>;
  /** each picture's overlay darkness on the way, 0–100, by id */
  dim: Record<string, number>;
  frameRect: Rect;
  /** the line's opacity, 0–1 */
  lineOpacity: number;
  /** how much of the line is drawn, out from its bottom-left end, 0–1 */
  lineDrawn: number;
  /** how far the type and line have gone from black to white, 0–1 */
  ink: number;
  /** how far the F/A monogram has gone from compact to stretched, 0–1 */
  stretch: number;
  /** the page's size on the way */
  canvas: Size;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const lerpRect = (a: Rect, b: Rect, k: number): Rect => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) });
/** from one keyframe to the next on the brand's curve, cubic-bezier(0.16, 1, 0.3, 1): off quickly,
 * settling long into place */
const ease = brandEase;

export const sortKeys = (keys: Keyframe[]) => [...keys].sort((a, b) => a.time - b.time);
/** where the animation ends: the last keyframe */
export const endOf = (keys: Keyframe[]) => (keys.length ? Math.max(...keys.map((k) => k.time)) : 0);
/** looping, how long it takes to ease back from the last keyframe to the first: as long as the first
 * step, the gap between the first two (never under 0.3 s) */
export const returnOf = (keys: Keyframe[]) => {
  const ks = sortKeys(keys);
  return ks.length < 2 ? 0 : Math.max(0.3, ks[1].time - ks[0].time);
};
/** where one round of the animation ends: the last keyframe, or looping, back at the first */
export const cycleEnd = (keys: Keyframe[], loop: boolean) => endOf(keys) + (loop ? returnOf(keys) : 0);

/** the largest page any keyframe has, to frame the animation in (`fallback` for those without one) */
export function largestCanvas(keys: Keyframe[], fallback: Size): Size {
  return keys.reduce(
    (m, k) => ({ w: Math.max(m.w, k.state.canvas?.w ?? fallback.w), h: Math.max(m.h, k.state.canvas?.h ?? fallback.h) }),
    { w: 0, h: 0 },
  );
}

/** the page at `t` seconds; `size` stands in for keyframes that don't hold one. Looping, past the
 * last keyframe the page eases back to the first, so the loop comes round smoothly */
export function poseAt(keys: Keyframe[], t: number, size: Size, loop = false): Pose | null {
  const ks = sortKeys(keys);
  if (!ks.length) return null;
  const end = ks[ks.length - 1].time;
  const back = returnOf(ks);
  if (loop && ks.length > 1 && t > end) {
    const raw = Math.min((t - end) / back, 1);
    return between(ks[ks.length - 1].state, ks[0].state, ease(raw), size, { elapsed: t - end, length: back });
  }
  let a = ks[0];
  let b = ks[0];
  if (t >= ks[ks.length - 1].time) a = b = ks[ks.length - 1];
  else if (t > ks[0].time) {
    const i = ks.findIndex((k) => k.time > t);
    a = ks[i - 1];
    b = ks[i];
  }
  const raw = b.time > a.time ? (t - a.time) / (b.time - a.time) : 0;
  return between(a.state, b.state, ease(Math.min(Math.max(raw, 0), 1)), size, {
    elapsed: Math.min(Math.max(t - a.time, 0), b.time - a.time),
    length: b.time - a.time,
  });
}

/** two keyframes `k` of the way (eased) from one to the other, `seg` the time between them */
function between(A: AnimState, B: AnimState, k: number, fallback: Size, seg: { elapsed: number; length: number }): Pose {
  // each keyframe laid out on its own page, then eased from one to the other
  const sa = A.canvas ?? fallback;
  const sb = B.canvas ?? fallback;
  const canvas = { w: Math.round(lerp(sa.w, sb.w, k)), h: Math.round(lerp(sa.h, sb.h, k)) };
  const pick = <T>(x: T, y: T) => (k < 0.5 ? x : y);
  const alpha: Record<string, number> = {};
  const mask: Record<string, number> = {};
  const dim: Record<string, number> = {};
  const rise: Record<string, Rise> = {};
  const imageRects: Record<string, Rect> = {};
  const textPos: Record<string, { x: number; y: number }> = {};
  const textSize: Record<string, number> = {};

  // pictures: by id; one in both moves, one in only one fades
  const ids = [...new Set([...A.images, ...B.images].map((i) => i.id))];
  const images = ids.map((id) => {
    const ia = A.images.find((i) => i.id === id);
    const ib = B.images.find((i) => i.id === id);
    if (ia && ib) {
      imageRects[id] = lerpRect(imageRect(sa, ia), imageRect(sb, ib), k);
      dim[id] = lerp(ia.dim ?? 0, ib.dim ?? 0, k);
      alpha[id] = 1;
      return pick(ia, ib);
    }
    const only = (ia ?? ib)!;
    imageRects[id] = imageRect(ia ? sa : sb, only);
    // coming in, it's uncovered from its bottom-left corner; going out, covered back into it
    mask[id] = ia ? 1 - k : k;
    return only;
  });

  // free text: the same
  const tids = [...new Set([...A.texts, ...B.texts].map((t) => t.id))];
  const texts = tids.map((id) => {
    const ta = A.texts.find((t) => t.id === id);
    const tb = B.texts.find((t) => t.id === id);
    if (ta && tb) {
      const pa = textPlace(sa, ta);
      const pb = textPlace(sb, tb);
      textPos[id] = { x: lerp(pa.x, pb.x, k), y: lerp(pa.y, pb.y, k) };
      textSize[id] = lerp(ta.size ?? 17, tb.size ?? 17, k);
      alpha[id] = 1;
      return pick(ta, tb);
    }
    const only = (ta ?? tb)!;
    const p = textPlace(ta ? sa : sb, only);
    textPos[id] = { x: p.x, y: p.y };
    textSize[id] = only.size ?? 17;
    alpha[id] = 1;
    rise[id] = { ...seg, out: !!ta };
    return only;
  });

  // the blocks at the line's ends: on in either, fading where they're on in only one
  const blocks = { ...A.blocks };
  for (const s of ['tip', 'foot'] as Slot[]) {
    const ba = A.blocks[s];
    const bb = B.blocks[s];
    // one coming in or going out is the one that's on, its text and width, throughout; one on in both
    // switches what can't be in between halfway
    blocks[s] = ba.on !== bb.on ? { ...(ba.on ? ba : bb), on: true } : { ...pick(ba, bb), on: ba.on };
    alpha[s] = ba.on || bb.on ? 1 : 0;
    if (ba.on !== bb.on) rise[s] = { ...seg, out: ba.on };
    textSize[s] = ba.on && bb.on ? lerp(ba.size ?? 17, bb.size ?? 17, k) : ((ba.on ? ba : bb).size ?? 17);
  }

  // text kept in its place but unseen (textHidden) comes in or goes out as if it had been added or taken
  // away: every block seen on only one side rises in (or out) line by line, in place; one seen on
  // neither is laid out but not shown
  const seenA = (on: boolean) => on && !A.textHidden;
  const seenB = (on: boolean) => on && !B.textHidden;
  const texture: [string, boolean, boolean][] = [
    ...tids.map((id) => [id, A.texts.some((t) => t.id === id), B.texts.some((t) => t.id === id)] as [string, boolean, boolean]),
    ...(['tip', 'foot'] as Slot[]).map((s) => [s, A.blocks[s].on, B.blocks[s].on] as [string, boolean, boolean]),
  ];
  // when blocks at the line's ends come in, the line eases over to make room for them: their text
  // waits a beat (about a quarter of the way), so the line has nearly settled before it rises
  const endsChange = (['tip', 'foot'] as Slot[]).some((s) => seenA(A.blocks[s].on) !== seenB(B.blocks[s].on));
  const wait = endsChange ? Math.min(0.4, seg.length * 0.3) : 0;
  for (const [id, inA, inB] of texture) {
    const a = seenA(inA);
    const b = seenB(inB);
    if (a === b) {
      delete rise[id];
      if (!a && (inA || inB)) alpha[id] = 0;
    } else {
      rise[id] = { ...seg, out: a, delay: wait };
      alpha[id] = 1;
    }
  }

  const fa = imageRect(sa, A.frame ?? defaultFrame(sa));
  const fb = imageRect(sb, B.frame ?? defaultFrame(sb));
  // the line is on or off (its opacity is no longer a setting)
  const op = (s: AnimState) => (s.lineShown ? 1 : 0);
  // the line coming in draws out from its bottom-left end at its full opacity, and going out draws
  // back into it; one there throughout eases its opacity
  const oa = op(A);
  const ob = op(B);
  const appears = oa === 0 && ob > 0;
  const goes = oa > 0 && ob === 0;
  return {
    state: { ...pick(A, B), blocks, texts, images },
    imageRects,
    textPos,
    textSize,
    alpha,
    mask,
    // the line is laid out to the blocks that are seen: with the text hidden it runs corner to corner,
    // and eases over to its ends as the text rises in
    ends: {
      a: (['tip', 'foot'] as Slot[]).filter((s) => seenA(A.blocks[s].on)),
      b: (['tip', 'foot'] as Slot[]).filter((s) => seenB(B.blocks[s].on)),
      k,
    },
    rise,
    dim,
    frameRect: lerpRect(fa, fb, k),
    lineOpacity: appears ? ob : goes ? oa : lerp(oa, ob, k),
    lineDrawn: appears ? k : goes ? 1 - k : 1,
    ink: lerp(A.ink === 'white' ? 1 : 0, B.ink === 'white' ? 1 : 0, k),
    // a keyframe made before it was kept takes the other's
    stretch: lerp(
      (A.monogramLine ?? B.monogramLine) === 'stretched' ? 1 : 0,
      (B.monogramLine ?? A.monogramLine) === 'stretched' ? 1 : 0,
      k,
    ),
    canvas,
  };
}
