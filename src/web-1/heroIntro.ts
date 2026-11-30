// The landing's intro, played once on load (about 2s, all on the page's one ease, --ease) before the
// hero hands over to the scroll:
//   1. the logo comes in, in its own place at the foot of the hero line, which has no length yet;
//   2. the line draws on from just over it up to its tip, by the statement's place;
//   3. the statement and the nav come in line by line.
// Nothing goes out and comes back: the logo is in from the start and stays. The stage's data-intro
// says which step it's on; the CSS does the type, this draws the line. Scrolling waits until the
// statement starts coming in. It doesn't play for reduced motion, or if the page opens scrolled away
// from the top.

import { ease } from '../motion/ease';
import { arrivingAt } from './nav';

/** timings, ms */
const LOGO_IN = 420; // the logo coming in, before the line starts
const DRAW = 945; // the line drawing on
const ROW_IN = 945; // the statement and the nav coming in, before the intro lets go of the type

export interface IntroParts {
  stage: HTMLElement;
  /** the hero line (in its svg's box, bottom-left to top-right) */
  line: SVGLineElement;
}

/** whether the intro should play at all */
export const introWanted = () =>
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches && window.scrollY < 4 && !arrivingAt();

export function playIntro({ stage, line }: IntroParts) {
  const root = document.documentElement;
  const timers: number[] = [];
  let raf = 0;
  const later = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));
  const set = (step: string) => (stage.dataset.intro = step);

  // the line, drawn this far (0–1) from its foot (0, 100) toward its tip (100, 0)
  const draw = (t: number) => {
    line.setAttribute('x2', String(100 * t));
    line.setAttribute('y2', String(100 - 100 * t));
  };

  const unlock = () => (root.style.overflow = '');
  root.style.overflow = 'hidden';
  set('wait');
  draw(0);

  // 1. the logo comes in (the next frame, so its hidden lines are painted first). Its frames are kept
  // apart from the line's: in a background tab frames come late, after the timers below, and a late
  // one mustn't put the intro back a step
  let kickoff = requestAnimationFrame(() => {
    kickoff = requestAnimationFrame(() => {
      if (stage.dataset.intro === 'wait') set('logo');
    });
  });

  // 2. the line draws on, up from the logo
  later(LOGO_IN, () => {
    const start = performance.now();
    const frame = (now: number) => {
      const t = Math.min((now - start) / DRAW, 1);
      draw(ease(t));
      if (t < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  });

  // 3. the statement and the nav come in, and the page can scroll
  const atTip = LOGO_IN + DRAW;
  later(atTip, () => {
    // the line is drawn by frames, which a background tab doesn't get; the timers run regardless,
    // so make sure it's at its tip whatever happened
    cancelAnimationFrame(kickoff);
    cancelAnimationFrame(raf);
    draw(1);
    set('row');
    unlock();
  });
  later(atTip + ROW_IN, () => {
    delete stage.dataset.intro;
  });

  // the page moved away from the top while it played: on a reload, the browser puts the scroll back
  // where it was after the intro has started. Skip to the end, the hero as it is without the intro
  const finish = () => {
    timers.forEach(clearTimeout);
    cancelAnimationFrame(kickoff);
    cancelAnimationFrame(raf);
    window.removeEventListener('scroll', onScroll);
    unlock();
    delete stage.dataset.intro;
    draw(1);
  };
  const onScroll = () => {
    if (window.scrollY > 4) finish();
  };
  window.addEventListener('scroll', onScroll, { passive: true });

  return finish;
}
