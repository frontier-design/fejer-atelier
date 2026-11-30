// The snap: a few moments on the page catch the scroll as it reaches them — the hero's picture
// covering the screen, Our Vision filling it — so you land in them rather than sail past.
//
// Scrolling towards one, once it comes within CATCH of it, the page takes over: it locks the scroll
// (which also kills a trackpad's momentum, so a flick can't carry it through), glides the rest of the
// way on the page's one ease, holds a beat, and hands the scroll back. Leaving a moment is never
// caught: it's only armed again once the scroll has gone well clear of it (REARM). Stopping near one
// without reaching it (inside SETTLE) settles onto it too.
//
// Not with reduced motion, and not while the intro holds the page.

import { useEffect } from 'react';
import { ease } from '../motion/ease';

/** how close the scroll comes, heading towards a moment, before it's caught (share of the screen) */
const CATCH = 0.3;
/** stopping within this of a moment, without reaching it, settles onto it too (share of the screen) */
const SETTLE = 0.45;
/** how far the scroll has to go from a moment before it can catch again (share of the screen); more
 * than CATCH, so leaving one never gets pulled back into it */
const REARM = 0.6;
/** the glide onto it, and the beat it holds there before the scroll is handed back, ms */
const GLIDE_MS = 420;
const HOLD_MS = 280;
/** how long the scroll has to be still before it counts as having come to rest, ms */
const REST_MS = 140;
/** a step bigger than this (share of the screen) is a jump — a link to a section, say — not scrolling
 * through: it isn't caught */
const JUMP = 1.5;

/** a moment to snap to: a scroll position, or one with a longer hold of its own (ms), to read by */
export type SnapPoint = number | { at: number; hold: number };

const at = (p: SnapPoint) => (typeof p === 'number' ? p : p.at);
const holdOf = (p: SnapPoint) => (typeof p === 'number' ? HOLD_MS : p.hold);

/** snaps the page to the scroll positions `points` gives (read afresh each time, as layout moves) */
export function useSnap(points: () => SnapPoint[]) {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const root = document.documentElement;
    let last = window.scrollY;
    let busy = false;
    /** the moment the scroll was last brought to (or left from); not caught again until clear of it */
    let held: number | null = null;
    let rest = 0;
    let raf = 0;
    let hold = 0;

    const locked = () => root.style.overflow === 'hidden';

    const snapTo = (point: SnapPoint) => {
      const to = at(point);
      busy = true;
      held = to;
      clearTimeout(rest);
      // lock the scroll: this stops a trackpad's momentum dead, and the reader's input with it
      root.style.overflow = 'hidden';
      const from = window.scrollY;
      const start = performance.now();
      const frame = (now: number) => {
        const t = Math.min((now - start) / GLIDE_MS, 1);
        window.scrollTo(0, from + (to - from) * ease(t));
        if (t < 1) {
          raf = requestAnimationFrame(frame);
          return;
        }
        // hold a beat, then hand the scroll back
        hold = window.setTimeout(() => {
          root.style.overflow = '';
          last = window.scrollY;
          busy = false;
        }, holdOf(point));
      };
      raf = requestAnimationFrame(frame);
    };

    const settle = () => {
      if (busy || locked()) return;
      const y = window.scrollY;
      const range = window.innerHeight * SETTLE;
      let best: SnapPoint | null = null;
      for (const point of points()) {
        const p = at(point);
        // not the moment just left: leaving one slowly mustn't pull back into it
        if (p === held) continue;
        const d = Math.abs(p - y);
        if (d >= 1 && d <= range && (best === null || d < Math.abs(at(best) - y))) best = point;
      }
      if (best !== null) snapTo(best);
    };

    const onScroll = () => {
      if (busy || locked()) return;
      const y = window.scrollY;
      const H = window.innerHeight;
      const prev = last;
      last = y;

      // clear of the moment it was last at: it can catch again
      if (held !== null && Math.abs(y - held) > H * REARM) held = null;
      // a jump (a link to a section) lands where it was sent
      if (Math.abs(y - prev) > H * JUMP) return;

      // heading towards a moment and within reach of it, or gone past it in one step: catch
      const down = y > prev;
      for (const point of points()) {
        const p = at(point);
        // not one it's at, or was just at: the browser rounds the scroll (to half pixels, say), so a
        // scroll leaving a moment can start a fraction "before" it and read as having crossed it
        if (p === held || Math.abs(p - y) < 1 || Math.abs(p - prev) < 1) continue;
        const towards = down ? p > prev : p < prev;
        const crossed = down ? prev < p && y >= p : prev > p && y <= p;
        const near = Math.abs(p - y) <= H * CATCH;
        if (crossed || (towards && near)) {
          snapTo(point);
          return;
        }
      }

      // otherwise, if the scroll comes to rest near one, settle onto it
      clearTimeout(rest);
      rest = window.setTimeout(settle, REST_MS);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      clearTimeout(rest);
      clearTimeout(hold);
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      if (busy) root.style.overflow = '';
    };
  }, [points]);
}
