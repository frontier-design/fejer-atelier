// Drives the team timeline from the scroll, the way heroScroll drives the hero: the animation glides
// to where the scroll is rather than jumping, and everything is written straight to CSS variables and
// SVG attributes, so React never re-renders while it plays.
//
// The stage is pinned centred on the screen (never closer to the top than the grid's margin) for
// TEAM_SCREENS of scrolling, then lets go. Before that, as it comes up the screen, the conveyor fills:
// the first photo grows out of the bottom-left corner into the big slot, the first name and bio come
// in (see teamTimeline).

import { readGrid } from './heroScroll';
import { TEAM_SCREENS, slotAt, stillAt, teamSlots, teamStep, textIn, type TeamSlots } from './teamTimeline';

const GLIDE = 0.12; // as the hero's
const NARROW = 760; // matches the CSS breakpoint

export interface TeamParts {
  section: HTMLElement;
  stage: HTMLElement;
  /** the photos' area, and a layer per member in it */
  area: HTMLElement;
  photos: HTMLElement[];
  /** each member's name and bio */
  texts: HTMLElement[];
  /** the line that takes the small slot once nobody is left to come in */
  line: SVGLineElement;
}

export function followTeam({ section, stage, area, photos, texts, line }: TeamParts) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let H = window.innerHeight;
  let pinTop = 0;
  let slots: TeamSlots = teamSlots(1, 1, 0, 0, 1);

  const px = (v: number) => `${v}px`;
  const layout = () => {
    H = window.innerHeight;
    const { margin, gutter, columns } = readGrid(stage);
    const column = (stage.clientWidth - 2 * margin - (columns - 1) * gutter) / columns;
    // the area runs from the left edge to the big slot's last column (see the CSS): desktop, the big
    // slot on columns 3–7; phones, on 5–12
    const narrow = window.innerWidth < NARROW;
    const bigColumns = narrow ? 8 : 5;
    // where it pins: as if the photos were Figma's 511 × 500, centred on the screen…
    const natural = teamSlots(area.clientWidth, column, gutter, margin, bigColumns);
    area.style.height = px(natural.height);
    pinTop = Math.max(margin, (H - stage.offsetHeight) / 2);
    stage.style.top = px(pinTop);
    // …then the photos run on from there down to the foot of the screen, the big one a tall frame
    // (never shorter than Figma's)
    const tall = Math.max(natural.height, H - pinTop - area.offsetTop);
    // the closing line's foot sits a gutter off the baseline, as its tip stops a gutter short of the
    // big photo
    slots = teamSlots(area.clientWidth, column, gutter, margin, bigColumns, tall, gutter);
    area.style.height = px(slots.height);
    area.style.setProperty('--base-w', px(slots.big.w));
    area.style.setProperty('--base-h', px(slots.big.h));
    line.setAttribute('x1', String(slots.line.from.x));
    line.setAttribute('y1', String(slots.line.from.y));
    line.setAttribute('x2', String(slots.line.to.x));
    line.setAttribute('y2', String(slots.line.to.y));
    const stageH = stage.offsetHeight;
    // the timeline's length, plus the room under the pinned stage: so it can play to its end even
    // when nothing follows it on the page (with something after, that's a short hold at the end)
    section.style.height = px(stageH + TEAM_SCREENS * H + Math.max(0, H - pinTop - stageH));
  };

  // how far the section has come up the screen, px: 0 when its top is at the foot of the screen
  const target = () => H - section.getBoundingClientRect().top;

  const render = (risen: number) => {
    // screens scrolled since the stage pinned (negative while it's coming up the screen)
    const s = teamStep(Math.min((risen - (H - pinTop)) / H, TEAM_SCREENS));

    photos.forEach((el, k) => {
      const r = slotAt(slots, k - s);
      // the slot is a mask over the photo, which sits at its full size (see stillAt)
      const c = stillAt(slots, k - s);
      const st = el.style;
      st.setProperty('--x', px(r.x));
      st.setProperty('--y', px(r.y));
      st.setProperty('--w', px(r.w));
      st.setProperty('--h', px(r.h));
      st.setProperty('--cx', px(c.x));
      st.setProperty('--cy', px(c.y));
      st.setProperty('--cs', '1');
      el.dataset.shown = r.w < 0.5 || r.h < 0.5 ? 'off' : 'on';
    });
    texts.forEach((el, k) => {
      const p = textIn(k, texts.length, s);
      el.style.setProperty('--p', String(p));
      el.dataset.shown = p < 0.001 ? 'off' : 'on';
    });
    // the line comes into the small slot over the last step, where a photo would have
    area.style.setProperty('--draw', String(Math.min(Math.max(s - (photos.length - 2), 0), 1)));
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
    if (Math.abs(goal - shown) < 0.1) shown = goal;
    render(shown);
    raf = shown === goal ? 0 : requestAnimationFrame(step);
    if (!raf) last = 0;
  };
  const wake = () => {
    if (!raf) raf = requestAnimationFrame(step);
  };
  const onResize = () => {
    layout();
    shown = target();
    render(shown);
  };

  render(shown);
  void document.fonts.ready.then(onResize);
  // the bios re-break as the width changes, which changes the stage's height
  const resizes = new ResizeObserver(onResize);
  texts.forEach((t) => resizes.observe(t));
  window.addEventListener('scroll', wake, { passive: true });
  window.addEventListener('resize', onResize);
  return () => {
    cancelAnimationFrame(raf);
    resizes.disconnect();
    window.removeEventListener('scroll', wake);
    window.removeEventListener('resize', onResize);
    section.style.height = '';
    stage.style.top = '';
    area.style.height = '';
  };
}
