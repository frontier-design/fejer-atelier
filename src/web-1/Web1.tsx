import { useEffect, useRef } from 'react';
import { arrive, arrivingAt } from './nav';
import { GridOverlay } from './GridOverlay';
import { Hero } from './Hero';
import { Menu } from './Menu';
import { useParallax, useReveal } from './reveal';
import { Sections } from './Sections';
import { FULL_AT } from './heroTimeline';
import { useSnap, type SnapPoint } from './snap';
import './menu.css';
import './sections.css';
import './transition.css';
import './web-1.css';

/** how long the page holds on Our Vision once it lands there, so its card can come in and be read, ms */
const VISION_HOLD_MS = 1400;

/** where the page snaps to: the hero's picture covering the whole screen, and Our Vision filling it
 * (held there a while: its card is to be read) */
function snapPoints(): SnapPoint[] {
  const top = (el: Element | null) => (el ? el.getBoundingClientRect().top + window.scrollY : null);
  const points: SnapPoint[] = [];
  const hero = top(document.querySelector('.web-1 .hero'));
  if (hero !== null) points.push(hero + FULL_AT * window.innerHeight);
  const vision = top(document.getElementById('vision'));
  if (vision !== null) points.push({ at: vision, hold: VISION_HOLD_MS });
  return points;
}

/** the first website mockup */
export function Web1() {
  const mainRef = useRef<HTMLElement>(null);
  const sectionsRef = useRef<HTMLDivElement>(null);
  // pictures, lines and text marked to reveal do so as they come into view, anywhere on the page,
  // and pictures drift a little inside their frames as it scrolls
  useReveal(mainRef);
  useParallax(mainRef);
  // and the page settles, briefly, onto a couple of moments when the scroll comes to rest near them
  useSnap(snapPoints);

  // arriving from another page's menu (a project page) at one of the sections: go there
  useEffect(() => {
    const id = arrivingAt();
    if (id) arrive(id);
  }, []);

  return (
    <>
      <main ref={mainRef} className="web-1">
        <Hero nextRef={sectionsRef} />
        <Sections rootRef={sectionsRef} />
      </main>
      <Menu />
      <GridOverlay />
    </>
  );
}
