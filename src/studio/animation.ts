// Keyframe animation. A keyframe is the page as it was saved at a moment (its size, text, pictures,
// the line's frame and its look); playing runs from one to the next. In between, what's in both moves:
// pictures and free text slide and resize, type sizes ease, the line's frame and opacity ease (and the
// line, laid out live from all that, follows), on the brand's easing curve; what's in only one fades
// in or out. Choices that can't
// be in between (a style, a weight, what a block says) switch halfway.

import type { TextSlot } from '../logo/LogoArt';
import { ease as brandEase } from '../motion/ease';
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
  /** the page's size; missing in keyframes made before it was animated (the page's own size then) */
  canvas?: Size;
}

export interface Keyframe {
  id: string;
  /** seconds from the start */
  time: number;
  state: AnimState;
}

/** what the page shows between two keyframes: a state to draw, and where things are on the way */
export interface Pose {
  state: AnimState;
  imageRects: Record<string, Rect>;
  textPos: Record<string, { x: number; y: number }>;
  /** type size by block ('tip', 'foot', or a free block's id) */
  textSize: Record<string, number>;
  /** how far each thing has faded in, 0–1, by id (pictures, free text, 'tip', 'foot') */
  alpha: Record<string, number>;
  frameRect: Rect;
  /** the line's opacity, 0–1 */
  lineOpacity: number;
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
    return between(ks[ks.length - 1].state, ks[0].state, ease(raw), size);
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
  return between(a.state, b.state, ease(Math.min(Math.max(raw, 0), 1)), size);
}

function between(A: AnimState, B: AnimState, k: number, fallback: Size): Pose {
  // each keyframe laid out on its own page, then eased from one to the other
  const sa = A.canvas ?? fallback;
  const sb = B.canvas ?? fallback;
  const canvas = { w: Math.round(lerp(sa.w, sb.w, k)), h: Math.round(lerp(sa.h, sb.h, k)) };
  const pick = <T>(x: T, y: T) => (k < 0.5 ? x : y);
  const alpha: Record<string, number> = {};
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
      alpha[id] = 1;
      return pick(ia, ib);
    }
    const only = (ia ?? ib)!;
    imageRects[id] = imageRect(ia ? sa : sb, only);
    alpha[id] = ia ? 1 - k : k;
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
    alpha[id] = ta ? 1 - k : k;
    return only;
  });

  // the blocks at the line's ends: on in either, fading where they're on in only one
  const blocks = { ...A.blocks };
  for (const s of ['tip', 'foot'] as Slot[]) {
    const ba = A.blocks[s];
    const bb = B.blocks[s];
    blocks[s] = { ...pick(ba, bb), on: ba.on || bb.on };
    alpha[s] = ba.on && bb.on ? 1 : ba.on ? 1 - k : bb.on ? k : 0;
    textSize[s] = ba.on && bb.on ? lerp(ba.size ?? 17, bb.size ?? 17, k) : ((ba.on ? ba : bb).size ?? 17);
  }

  const fa = imageRect(sa, A.frame ?? defaultFrame(sa));
  const fb = imageRect(sb, B.frame ?? defaultFrame(sb));
  const op = (s: AnimState) => (s.lineShown ? s.lineOpacity / 100 : 0);
  return {
    state: { ...pick(A, B), blocks, texts, images },
    imageRects,
    textPos,
    textSize,
    alpha,
    frameRect: lerpRect(fa, fb, k),
    lineOpacity: lerp(op(A), op(B), k),
    canvas,
  };
}
