// The menu button's colour: our ink or our paper, whichever reads against what's behind it.
//
// It looks at what's under the mark: the open menu's ink block, or a picture, or the page's paper.
// Over a picture or video it samples the actual pixels under the mark (through the picture's fit,
// crop and movement) and goes paper on dark, ink on light — so a misty sky gets ink and a dark frame
// paper. Rechecked as the page scrolls, and every so often for the videos, whose frames change.

import { useEffect, type RefObject } from 'react';

export type Tone = 'ink' | 'paper';

/** brighter than this (0–1) behind the mark, and it goes ink */
const LIGHT = 0.5;
/** at most this often while scrolling, and this often regardless (for the videos), ms */
const THROTTLE_MS = 80;
/** the black overlay over a project page's cover photo (as in project.css) */
const PROJECT_OVERLAY = 0.35;
const IDLE_MS = 500;

const sampler = document.createElement('canvas');
sampler.width = sampler.height = 6;
const ctx = sampler.getContext('2d', { willReadFrequently: true });

/** a share 0–1 from one value of object-position ("50%", "left", "40%") */
const share = (v: string | undefined) => {
  if (!v || v === 'center') return 0.5;
  if (v === 'left' || v === 'top') return 0;
  if (v === 'right' || v === 'bottom') return 1;
  return v.endsWith('%') ? parseFloat(v) / 100 : 0.5;
};

/** how light the media is under a box on screen (0–1), or null if it can't tell yet */
function lightness(media: HTMLImageElement | HTMLVideoElement, box: DOMRect): number | null {
  if (!ctx) return null;
  const nw = media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth;
  const nh = media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight;
  if (!nw || !nh) return null;
  if (media instanceof HTMLVideoElement && media.readyState < 2) return null;
  // where the media's pixels land on screen: object-fit cover, at its object-position, through
  // whatever moves it (only translate and scale, so its box is still upright)
  const r = media.getBoundingClientRect();
  const s = Math.max(r.width / nw, r.height / nh);
  const [px, py] = getComputedStyle(media).objectPosition.split(' ');
  const left = r.left + (r.width - nw * s) * share(px);
  const top = r.top + (r.height - nh * s) * share(py);
  try {
    ctx.drawImage(media, (box.left - left) / s, (box.top - top) / s, box.width / s, box.height / s, 0, 0, 6, 6);
    const d = ctx.getImageData(0, 0, 6, 6).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    let l = sum / (d.length / 4) / 255;
    // the hero's and the footer's videos sit under a 20% black overlay
    if (media.closest('.hero-door, .footer-grow')) l *= 0.8;
    // a project's cover, under its own (see project.css)
    if (media.closest('.project-cover')) l *= 1 - PROJECT_OVERLAY;
    return l;
  } catch {
    return null;
  }
}

/** how light an element's own background colour is (0–1), or null if it has none to speak of */
function backgroundLightness(el: Element): number | null {
  const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
  if (!m) return null;
  const [r, g, b, a = 1] = m.map(Number);
  if (a < 0.5) return null;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/** what's behind the box: the first thing under it, top down, that has a colour of its own */
function toneBehind(box: DOMRect, skip: Element): Tone {
  // open, the mark sits on the menu's ink block from the moment it starts to grow
  if (document.querySelector('.menu-root[data-open="true"]')) return 'paper';
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  // the pictures' layers don't take the mouse, so hit testing passes through them: let it find
  // them for this one look
  const root = document.documentElement;
  root.classList.add('tone-probe');
  const stack = document.elementsFromPoint(x, y);
  root.classList.remove('tone-probe');
  for (const el of stack) {
    if (skip.contains(el)) continue;
    if (el instanceof HTMLImageElement || el instanceof HTMLVideoElement) {
      const l = lightness(el, box);
      // a picture not in yet: the videos wait on a dark ground (#3a3631), the photos on the paper
      if (l === null) return el instanceof HTMLVideoElement ? 'paper' : 'ink';
      return l > LIGHT ? 'ink' : 'paper';
    }
    // anything with a ground of its own (the paper growing over Our Vision, the menu's ink, the
    // team's grey placeholders, the page itself): by how light that is
    const ground = backgroundLightness(el);
    if (ground !== null) return ground > LIGHT ? 'ink' : 'paper';
  }
  return 'ink';
}

/** keeps `button`'s data-tone set to whichever of ink and paper reads over what's behind `mark` */
export function useTone(button: RefObject<HTMLElement | null>, mark: RefObject<HTMLElement | null>) {
  useEffect(() => {
    let last = 0;
    let timer = 0;
    const check = () => {
      timer = 0;
      last = performance.now();
      const b = button.current;
      const m = mark.current;
      if (!b || !m || b.dataset.shown !== 'true') return;
      b.dataset.tone = toneBehind(m.getBoundingClientRect(), b);
    };
    const soon = () => {
      if (timer) return;
      timer = window.setTimeout(check, Math.max(0, THROTTLE_MS - (performance.now() - last)));
    };
    const idle = window.setInterval(check, IDLE_MS);
    // and at once when the menu opens or closes, or the button comes or goes
    const watch = new MutationObserver(check);
    const menu = button.current?.closest('.menu-root');
    if (menu) watch.observe(menu, { attributes: true, attributeFilter: ['data-open'] });
    if (button.current) watch.observe(button.current, { attributes: true, attributeFilter: ['data-shown'] });
    window.addEventListener('scroll', soon, { passive: true });
    window.addEventListener('resize', soon);
    check();
    return () => {
      clearTimeout(timer);
      clearInterval(idle);
      watch.disconnect();
      window.removeEventListener('scroll', soon);
      window.removeEventListener('resize', soon);
    };
  }, [button, mark]);
}
