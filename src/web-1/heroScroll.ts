// Drives the hero timeline from the scroll. The animation doesn't jump to wherever the scrollbar is:
// it glides there, closing most of the distance in a fraction of a second, which smooths over the
// steps a mouse wheel scrolls in. Everything is written straight to CSS variables and SVG
// attributes, so React never re-renders while it plays.
//
// 02 Approach sits on the pinned stage too, a gap under where the philosophy ends up, and animates in
// there while the stage is still pinned. When the timeline is done the stage lets go, and the
// approach scrolls on with the page; what follows it is pushed down by however far it reaches below
// the stage.

import { SCREENS, approachTop, heroFrame, type Grid, type Measured } from './heroTimeline';

/** how quickly the animation catches up with the scroll: the time to close ~63% of the gap, s */
const GLIDE = 0.12;

export interface HeroParts {
  section: HTMLElement;
  stage: HTMLElement;
  line: SVGLineElement;
  /** the line's white copy, cut to the picture's frame */
  lineLight: SVGLineElement;
  label: HTMLElement;
  body: HTMLElement;
  /** 02 Approach, on the stage */
  approach: HTMLElement;
  /** what follows the hero in the page */
  next: HTMLElement;
}

/** the grid's margin, gutter and column count, read from the CSS so the two never disagree */
export function readGrid(el: HTMLElement): Grid {
  const cs = getComputedStyle(el);
  const px = (name: string, fallback: number) => parseFloat(cs.getPropertyValue(name)) || fallback;
  return { margin: px('--grid-margin', 20), gutter: px('--grid-gutter', 10), columns: px('--grid-columns', 12) };
}

export function followScroll({ section, stage, line, lineLight, label, body, approach, next }: HeroParts) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let grid = readGrid(stage);
  let measured: Measured = { logoH: 0, labelW: 0, labelH: 0, bodyH: 0 };
  let W = stage.clientWidth;
  let H = stage.clientHeight;

  const px = (v: number) => `${v}px`;
  const layout = () => {
    grid = readGrid(stage);
    const logo = stage.querySelector<HTMLElement>('.hero-layer-ink .hero-logo');
    measured = {
      logoH: logo?.offsetHeight ?? 0,
      labelW: label.offsetWidth,
      labelH: label.offsetHeight,
      bodyH: body.offsetHeight,
    };
    W = stage.clientWidth;
    H = stage.clientHeight;
    const top = approachTop(W, H);
    // the timeline's screens, then one more: the stage lets go when the timeline is done
    section.style.height = px((SCREENS + 1) * H);
    stage.style.setProperty('--approach-top', px(top));
    // the diver grows out of the screen's bottom-left corner: its origin is where the screen cuts it
    stage.style.setProperty('--approach-origin-y', px(H - top));
    // make way for however far the approach reaches below the stage
    next.style.marginTop = px(Math.max(0, top + approach.offsetHeight - H));
  };

  const target = () => Math.min(Math.max(-section.getBoundingClientRect().top / (SCREENS * H), 0), 1);

  const render = (progress: number) => {
    const f = heroFrame(progress, W, H, grid, measured);
    const s = stage.style;
    s.setProperty('--pic-x', px(f.frame.x));
    s.setProperty('--pic-y', px(f.frame.y));
    s.setProperty('--pic-w', px(f.frame.w));
    s.setProperty('--pic-h', px(f.frame.h));
    s.setProperty('--door-x', px(f.door.x));
    s.setProperty('--door-y', px(f.door.y));
    s.setProperty('--door-s', String(f.door.scale));
    s.setProperty('--trees-x', px(f.treesRect.x));
    s.setProperty('--trees-y', px(f.treesRect.y));
    s.setProperty('--trees-w', px(f.treesRect.w));
    s.setProperty('--trees-h', px(f.treesRect.h));
    s.setProperty('--trees-tx', px(f.trees.x));
    s.setProperty('--trees-ty', px(f.trees.y));
    s.setProperty('--trees-s', String(f.trees.scale));
    s.setProperty('--trees-box-w', px(f.treesBox.w));
    s.setProperty('--trees-box-h', px(f.treesBox.h));
    s.setProperty('--hero-opacity', String(f.heroOpacity));
    s.setProperty('--text-in', String(f.textIn));
    s.setProperty('--label-x', px(f.label.x));
    s.setProperty('--label-y', px(f.label.y));
    s.setProperty('--philosophy-room', px(f.room));
    s.setProperty('--approach-grow', String(f.approachGrow));
    s.setProperty('--approach-text', String(f.approachText));
    for (const l of [line, lineLight]) {
      l.setAttribute('x1', String(f.line.from.x));
      l.setAttribute('y1', String(f.line.from.y));
      l.setAttribute('x2', String(f.line.to.x));
      l.setAttribute('y2', String(f.line.to.y));
    }
    stage.dataset.picture = f.frame.w < 0.5 ? 'off' : 'on';
    // once the trees fill the frame, the door under them is done
    stage.dataset.door = f.treesRect.w >= f.frame.w - 0.5 && f.treesRect.w > 0 ? 'off' : 'on';
    stage.dataset.hero = f.heroOpacity < 0.01 ? 'off' : 'on';
    // the one line: the hero row's own until the band holds, then the philosophy's
    stage.dataset.line = f.heroLine ? 'hero' : 'philosophy';
    stage.dataset.approach = f.approachGrow < 0.001 ? 'off' : 'on';
  };

  layout();
  let shown = target();
  let raf = 0;
  let last = 0;
  const step = (now: number) => {
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 1 / 60;
    last = now;
    const goal = target();
    shown = reduced.matches ? goal : goal + (shown - goal) * Math.exp(-dt / GLIDE);
    if (Math.abs(goal - shown) < 1e-4) shown = goal;
    render(shown);
    raf = shown === goal ? 0 : requestAnimationFrame(step);
    if (!raf) last = 0;
  };
  const wake = () => {
    if (!raf) raf = requestAnimationFrame(step);
  };
  const onResize = () => {
    layout();
    render(shown);
    wake();
  };

  render(shown);
  // the type's size settles once the font has loaded
  void document.fonts.ready.then(onResize);
  const resizes = new ResizeObserver(onResize);
  resizes.observe(approach);
  window.addEventListener('scroll', wake, { passive: true });
  window.addEventListener('resize', onResize);
  return () => {
    cancelAnimationFrame(raf);
    resizes.disconnect();
    window.removeEventListener('scroll', wake);
    window.removeEventListener('resize', onResize);
    section.style.height = '';
    next.style.marginTop = '';
  };
}

export { SCREENS };
