// Animations to start from: the keyframes written for the page as it is, so nobody has to build them
// on the timeline. Each ends on the page itself and holds there a moment; on the way, things come in
// as they do on web-1: pictures open out of their bottom-left corner, the line draws up from its foot,
// text rises line by line in its place, F/A stretches.

import type { AnimState, Keyframe } from './animation';

export type MotionPreset = 'intro' | 'line' | 'text' | 'photos' | 'stretch';

/** how long the page holds on its last frame before the animation ends (or loops), seconds */
const HOLD = 1.6;

const key = (time: number, state: AnimState): Keyframe => ({ id: crypto.randomUUID(), time, state, preset: true });

/**
 * The keyframes for a preset, ending on `page`. Text that comes in is unseen at first but already in
 * its place, so the line is laid out to it throughout and nothing moves when it arrives: it rises in,
 * line by line, as web-1's does.
 * - Full intro: the pictures open, then the line draws up from its foot, then the text rises in.
 * - Line: the line draws in.
 * - Text: every block of text rises in.
 * - Photos: the pictures open.
 * - Stretch (F/A): from compact to stretched.
 */
export function motionKeys(kind: MotionPreset, page: AnimState): Keyframe[] {
  const textOff = (s: AnimState): AnimState => ({ ...s, textHidden: true });
  const lineOff = (s: AnimState): AnimState => ({ ...s, lineShown: false });
  const photosOff = (s: AnimState): AnimState => ({ ...s, images: [] });
  const shown = { ...page, textHidden: false };
  const end = (t: number) => [key(t, shown), key(t + HOLD, shown)];

  switch (kind) {
    case 'intro': {
      // (with no pictures on the page, it starts with the line)
      const pictures = page.images.length ? [key(0, photosOff(lineOff(textOff(page))))] : [];
      const t = pictures.length ? 1 : 0;
      return [...pictures, key(t, lineOff(textOff(page))), key(t + 1.2, textOff(shown)), ...end(t + 2.6)];
    }
    case 'line':
      return [key(0, lineOff(shown)), ...end(1.4)];
    case 'text':
      return [key(0, textOff(page)), ...end(1.4)];
    case 'photos':
      return [key(0, photosOff(shown)), ...end(1.4)];
    case 'stretch':
      return [key(0, { ...shown, monogramLine: 'compact' }), ...end(1.4).map((k) => ({ ...k, state: { ...k.state, monogramLine: 'stretched' } }))];
  }
}
