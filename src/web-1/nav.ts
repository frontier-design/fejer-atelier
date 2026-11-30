// Where each nav link takes the page. Philosophy, Approach and the team play out on pinned stages, so
// an anchor can't find them: each link has the scroll position where its section is fully shown
// instead. The page jumps there (a jump, so the snap leaves it be — see snap.ts), and the section's
// own arrival plays as usual.

import { PHILOSOPHY_AT, SCREENS } from './heroTimeline';
import { CONTACT_AT } from './visionTimeline';

/** the nav, in page order: what each link says, the section it goes to, and that section's number */
export const NAV = [
  { label: 'Philosophy', id: 'philosophy', num: '01' },
  { label: 'Approach', id: 'approach', num: '02' },
  { label: 'Services', id: 'services', num: '03' },
  { label: 'Team', id: 'team', num: '04' },
  { label: 'Vision', id: 'vision', num: '05' },
  { label: 'Contact', id: 'contact', num: '06' },
] as const;

export type NavId = (typeof NAV)[number]['id'];

/** screens into the team's pinned timeline where the first member has settled in the big slot (see
 * teamTimeline: settled from 0.5 to 0.7) */
const TEAM_SETTLED = 0.6;

const pageTop = (el: Element) => el.getBoundingClientRect().top + window.scrollY;

/** the scroll position a nav link goes to, or null if its section isn't on the page */
export function navTarget(id: NavId): number | null {
  const H = window.innerHeight;
  const hero = document.querySelector('.web-1 .hero');
  switch (id) {
    case 'philosophy':
      return hero ? pageTop(hero) + PHILOSOPHY_AT * H : null;
    case 'approach':
      // the end of the hero's timeline: 02 Approach has come in, and the stage lets go
      return hero ? pageTop(hero) + SCREENS * H : null;
    case 'team': {
      const team = document.getElementById('team');
      const stage = team?.querySelector<HTMLElement>('.team-stage');
      if (!team || !stage) return null;
      // pinned once the section's top is the stage's pin height from the screen's top
      return pageTop(team) - (parseFloat(stage.style.top) || 0) + TEAM_SETTLED * H;
    }
    case 'contact': {
      // the close, on Our Vision's pinned stage: the paper covering the screen, before the footer
      const el = document.getElementById('vision');
      return el ? pageTop(el) + CONTACT_AT * H : null;
    }
    case 'services': {
      // its label sits at its very top: leave it the grid's margin of room above
      const el = document.getElementById(id);
      const margin = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--grid-margin')) || 20;
      return el ? pageTop(el) - margin : null;
    }
    default: {
      // a whole screen (Our Vision): its top on the screen's
      const el = document.getElementById(id);
      return el ? pageTop(el) : null;
    }
  }
}

/** back to the top of the page */
export function goToTop() {
  window.scrollTo({ top: 0, behavior: 'instant' });
}

/** how long what's on screen takes to play out, and the section to play in, ms (see transition.css) */
const LEAVE_MS = 650;
const ENTER_MS = 1900;
let moving = false;

/**
 * Goes to a nav link's section the long way round: what's on screen plays its arrival backwards, the
 * page jumps while it's empty, and the section plays in. With reduced motion, it just goes.
 */
export function transitionTo(id: NavId) {
  const page = document.querySelector<HTMLElement>('main.web-1');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // a section that isn't on this page (from a project page): to the home page, at that section. What's
  // on screen still plays out first
  if (navTarget(id) === null) {
    const away = () => window.location.assign(`${HOME}#${id}`);
    if (!page || reduced) away();
    else if (!moving) {
      moving = true;
      page.dataset.leaving = '';
      window.setTimeout(away, LEAVE_MS);
    }
    return;
  }
  if (!page || reduced) {
    goTo(id);
    return;
  }
  if (moving) return;
  moving = true;
  const root = document.documentElement;
  // hold the page still while it moves (this also keeps the snap out of it)
  root.style.overflow = 'hidden';
  delete page.dataset.entering;
  page.dataset.leaving = '';
  window.setTimeout(() => {
    goTo(id);
    // let the scroll-driven stages catch up with the new place (they update on the next frame),
    // then play everything back in from where it went out
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        page.dataset.entering = '';
        delete page.dataset.leaving;
        root.style.overflow = '';
        moving = false;
        window.setTimeout(() => {
          if (!moving) delete page.dataset.entering;
        }, ENTER_MS);
      }),
    );
  }, LEAVE_MS);
}

/** the page the nav's sections are on */
const HOME = '/web-1';

/** the section a link from another page asked for (/web-1#team), if any */
export function arrivingAt(): NavId | null {
  const id = window.location.hash.slice(1);
  return NAV.find((item) => item.id === id)?.id ?? null;
}

/**
 * Arriving from another page at a section (see transitionTo): once the page has laid out, it goes
 * there and plays the section in, as a nav link on the page would. The hash is dropped after, so a
 * reload starts from the top as usual.
 */
export function arrive(id: NavId) {
  const page = document.querySelector<HTMLElement>('main.web-1');
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      goTo(id);
      window.history.replaceState(null, '', HOME);
      if (!page || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      page.dataset.entering = '';
      window.setTimeout(() => {
        if (!moving) delete page.dataset.entering;
      }, ENTER_MS);
    }),
  );
}

/** goes to a nav link's section */
export function goTo(id: NavId) {
  const y = navTarget(id);
  if (y !== null) window.scrollTo({ top: y, behavior: 'instant' });
}
