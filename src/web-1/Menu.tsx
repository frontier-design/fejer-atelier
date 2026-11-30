import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { CopyEmail, EMAIL } from './CopyEmail';
import { HERO_GONE } from './heroTimeline';
import { useTone } from './menuTone';
import { NAV, transitionTo, type NavId } from './nav';

/** screens into the hero's timeline where its type (and the nav in it) has faded out, as the picture
 * covers the screen (see heroTimeline). From there the menu takes over */
const HERO_TYPE_GONE = HERO_GONE;
/** scrolling this far with the menu open closes it, px */
const SCROLL_CLOSES = 60;

/**
 * The menu, once the hero's own nav row has gone. Its button is the compact F/A monogram in the
 * top-left corner: F, the brand line as a short slash, A. Clicked, F and A drop out of sight and the
 * slash lays flat into a dash, to close with; and the menu grows out of the screen's top-left corner
 * behind it — a block like Our Vision's card, bleeding off the corner, ink with paper
 * type: the sections bottom left, the contact top right.
 */
export function Menu() {
  const [shown, setShown] = useState(false);
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const markRef = useRef<HTMLSpanElement>(null);
  const lineRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const firstRef = useRef<HTMLAnchorElement>(null);

  // ink or paper, whichever reads over what's behind the mark
  useTone(toggleRef, markRef);

  // the toggle comes in once the hero's nav has faded out (and the menu closes if it goes again)
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const hero = document.querySelector('.web-1 .hero');
      // a page without the hero (a project page) has no nav row of its own: the menu's there from
      // the start
      if (!hero) {
        setShown(true);
        return;
      }
      const top = hero.getBoundingClientRect().top + window.scrollY;
      const on = window.scrollY >= top + HERO_TYPE_GONE * window.innerHeight - 1;
      setShown(on);
      if (!on) setOpen(false);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  // the dash spans the whole mark: how far the slash stretches as it lays flat
  useLayoutEffect(() => {
    const mark = markRef.current!;
    const line = lineRef.current!;
    const measure = () => {
      const length = line.offsetWidth;
      if (length) mark.style.setProperty('--flat', String(mark.offsetWidth / length));
    };
    measure();
    void document.fonts.ready.then(measure);
  }, []);

  // open: Escape, a click outside it or scrolling on closes it. Focus goes to the first link, and back
  // to the button on closing (if it was in the menu)
  useEffect(() => {
    if (!open) return;
    const startY = window.scrollY;
    const focus = window.setTimeout(() => firstRef.current?.focus({ preventScroll: true }), 350);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panelRef.current?.contains(t) && !toggleRef.current?.contains(t)) setOpen(false);
    };
    const onScroll = () => {
      if (Math.abs(window.scrollY - startY) > SCROLL_CLOSES) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('scroll', onScroll, { passive: true });
    const panel = panelRef.current;
    return () => {
      clearTimeout(focus);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('scroll', onScroll);
      if (panel?.contains(document.activeElement)) toggleRef.current?.focus({ preventScroll: true });
    };
  }, [open]);

  const go = (id: NavId) => {
    setOpen(false);
    transitionTo(id);
  };

  return (
    <div className="web-1 menu-root" data-open={open ? 'true' : 'false'}>
      <div ref={panelRef} id="menu" className="menu" aria-hidden={!open}>
        <div className="menu-grow">
          <address className="menu-contact">
            <span className="ln">
              <span className="ln-in" style={{ '--i': 0 } as CSSProperties}>
                {open ? <CopyEmail email={EMAIL} /> : EMAIL}
              </span>
            </span>
            <span className="ln">
              <span className="ln-in" style={{ '--i': 1 } as CSSProperties}>
                2208 Dundas Street W.
              </span>
            </span>
            <span className="ln">
              <span className="ln-in" style={{ '--i': 2 } as CSSProperties}>
                Toronto, ON / CAN
              </span>
            </span>
          </address>

          <nav className="menu-list" aria-label="Sections">
            <ol>
              {NAV.map((item, k) => (
                <li key={item.id} className="ln">
                  <span className="ln-in" style={{ '--i': k + 1 } as CSSProperties}>
                    <a
                      ref={k === 0 ? firstRef : undefined}
                      href={`#${item.id}`}
                      tabIndex={open ? 0 : -1}
                      onClick={(e) => {
                        e.preventDefault();
                        go(item.id);
                      }}
                    >
                      <span className="menu-num">{item.num}</span>
                      {item.label}
                    </a>
                  </span>
                </li>
              ))}
            </ol>
          </nav>
        </div>
      </div>

      {/* the compact F/A: F, the line as a short slash, A */}
      <button
        ref={toggleRef}
        type="button"
        className="menu-toggle"
        data-shown={shown ? 'true' : 'false'}
        aria-expanded={open}
        aria-controls="menu"
        aria-label={open ? 'Close menu' : 'Open menu'}
        onClick={() => setOpen((o) => !o)}
      >
        <span ref={markRef} className="menu-mark" aria-hidden="true">
          <span className="ln">
            <span className="ln-in">F</span>
          </span>
          <span className="menu-slash">
            <span ref={lineRef} className="menu-slash-line" />
          </span>
          <span className="ln">
            <span className="ln-in">A</span>
          </span>
        </span>
      </button>
    </div>
  );
}
