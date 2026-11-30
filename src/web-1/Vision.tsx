import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import poster from './images/vision-timelapse-poster.webp';
import timelapse from './images/vision-timelapse.mp4';
import { SplitLines } from './reveal';

import { CopyEmail, EMAIL } from './CopyEmail';
import { NAV, goToTop, transitionTo } from './nav';
import {
  COVER_FROM,
  COVER_TO,
  FOOTER_FROM,
  FOOTER_GAP,
  FOOTER_SHARE,
  FOOTER_TO,
  ROOM_FROM,
  ROOM_TO,
  VISION_SCREENS,
} from './visionTimeline';

/** the closing comes in once the card has all but covered, and goes again once well back from it */
const CLOSE_IN = 0.98;
const CLOSE_OUT = 0.6;
/** the footer's type comes in once it has nearly grown, and goes once well back */
const FOOTER_IN = 0.85;
const FOOTER_OUT = 0.4;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** an even ease in and out: the scroll itself is the timing, so no front-loading */
const smooth = (t: number) => t * t * (3 - 2 * t);

/** a line of footer type in its own mask, `i`th in line */
function FootLn({ i, children }: { i: number; children: ReactNode }) {
  return (
    <span className="ln">
      <span className="ln-in" style={{ '--i': i } as CSSProperties}>
        {children}
      </span>
    </span>
  );
}

/**
 * Our Vision (Figma Web, frame MacBook Air - 43), and the page's close. A full screen of daylight
 * timelapse with a paper card (Figma's 590 × 377) bleeding off its bottom-left corner: the video grows
 * in, then the card, then its type line by line. The stage then pins, and as the page scrolls on the
 * card grows out of that corner until it covers the screen — and on that paper the closing comes in:
 * 06 Momentum is currency, laid out like the letterhead, with the contact on the right. Then, as the
 * philosophy does for 02 Approach, the close makes room and the footer grows in under it: the
 * timelapse on the bottom half of the screen, with the footer's type over it (see visionTimeline).
 *
 * The page snaps to its top (see snap.ts).
 */
export function Vision() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const footerRef = useRef<HTMLElement>(null);
  const footerVideoRef = useRef<HTMLVideoElement>(null);

  // the video only loads and plays while it's on screen and not covered; with reduced motion it stays
  // on its poster
  useEffect(() => {
    const video = videoRef.current;
    if (!video || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) void video.play().catch(() => {});
      else video.pause();
    });
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  // the cover: how far the card has grown over the screen, from the scroll through the pin
  useEffect(() => {
    const section = sectionRef.current!;
    const stage = stageRef.current!;
    const close = closeRef.current!;
    const video = videoRef.current!;
    const footer = footerRef.current!;
    const footerVideo = footerVideoRef.current!;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let coveredPause = false;
    const update = () => {
      raf = 0;
      const H = window.innerHeight;
      const s = -section.getBoundingClientRect().top / H;
      const cover = smooth(clamp01((s - COVER_FROM) / (COVER_TO - COVER_FROM)));
      stage.style.setProperty('--cover', cover.toFixed(4));
      stage.classList.toggle('is-covering', cover > 0);

      // the close making room, and the footer growing in under it
      const W = window.innerWidth;
      const u = Math.min(1.5, Math.max(0.75, W / 1280));
      const margin = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--grid-margin')) || 20;
      const room = smooth(clamp01((s - ROOM_FROM) / (ROOM_TO - ROOM_FROM)));
      // the close's foot (its statement on the bottom margin) rides up to a gap over the footer
      const madeRoom = H * (1 - FOOTER_SHARE) - FOOTER_GAP * u + margin;
      stage.style.setProperty('--close-room', `${(H + (madeRoom - H) * room).toFixed(1)}px`);
      const grow = smooth(clamp01((s - FOOTER_FROM) / (FOOTER_TO - FOOTER_FROM)));
      stage.style.setProperty('--footer-grow', grow.toFixed(4));
      footer.dataset.shown = grow > 0 ? 'on' : 'off';
      if (grow >= FOOTER_IN) footer.classList.add('is-in');
      else if (grow < FOOTER_OUT) footer.classList.remove('is-in');
      if (!still) {
        if (grow > 0 && footerVideo.paused) void footerVideo.play().catch(() => {});
        else if (grow === 0 && !footerVideo.paused) footerVideo.pause();
      }
      if (cover >= CLOSE_IN) close.classList.add('is-in');
      else if (cover < CLOSE_OUT) close.classList.remove('is-in');
      // covered: the video has nothing to show, so it rests until the card gives way again
      if (cover >= 1 && !video.paused) {
        video.pause();
        coveredPause = true;
      } else if (cover < 1 && coveredPause) {
        coveredPause = false;
        void video.play().catch(() => {});
      }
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

  return (
    <section
      ref={sectionRef}
      className="vision"
      id="vision"
      aria-label="Our vision"
      style={{ '--vision-screens': VISION_SCREENS + 1 } as CSSProperties}
    >
      <div ref={stageRef} className="vision-stage">
        <figure className="picture vision-video" data-reveal="grow">
          <div className="picture-grow">
            <video
              ref={videoRef}
              src={timelapse}
              poster={poster}
              muted
              loop
              playsInline
              preload="none"
              aria-hidden="true"
              data-parallax=""
            />
          </div>
        </figure>

        {/* the paper: the card's box at first, growing out of the bottom-left corner over the screen */}
        <div className="vision-paper" aria-hidden="true" />

        {/* the card's type, in the card's box; it gives way as the card starts to grow */}
        <div className="vision-card" data-reveal="grow">
          <SplitLines className="vision-label" lines={['05', 'Our Vision']} />
          <SplitLines
            className="vision-text"
            text="Local architects, design architects, operators and specialist consultants. We bring them together so the business, the design and the guest journey work as one, without paying twice."
          />
        </div>

        {/* 06, the close, laid out like the letterhead in landscape: the label at the line's tip, the
            line across six columns, the statement under its foot, the contact on the right */}
        <div ref={closeRef} className="vision-close bleed-grid" aria-label="Momentum is currency">
          <SplitLines className="close-label" lines={['06', 'Momentum is currency.']} />
          <div className="draw-line close-line" aria-hidden="true">
            <svg>
              <line x1="0" y1="100%" x2="100%" y2="0" pathLength={1} />
            </svg>
          </div>
          <SplitLines
            className="close-statement"
            from={2}
            lines={[
              "We're interested only in building. Building momentum, building consensus, and",
              'building lasting value for your business and your guest. Forward into business',
              'success, operational excellence and weightless experience.',
            ]}
          />
          {/* the contact, a line to each: the call, a beat of space, then email, address and sign-off */}
          <address className="close-contact split">
            <span className="ln">
              <span className="ln-in" style={{ '--i': 0 } as CSSProperties}>
                Begin the approach.
              </span>
            </span>
            <span className="ln close-contact-gap">
              <span className="ln-in" style={{ '--i': 1 } as CSSProperties}>
                <CopyEmail email={EMAIL} />
              </span>
            </span>
            <span className="ln">
              <span className="ln-in" style={{ '--i': 2 } as CSSProperties}>
                2208 Dundas Street W., Toronto
              </span>
            </span>
            <span className="ln">
              <span className="ln-in" style={{ '--i': 3 } as CSSProperties}>
                Fejér / Atelier — Forward / Arrival
              </span>
            </span>
          </address>
        </div>

        {/* the footer: half the screen, growing out of its bottom-left corner as the close makes room,
            the timelapse under the footer's type in white */}
        <footer ref={footerRef} className="vision-footer" data-shown="off">
          <div className="footer-grow">
            <video
              ref={footerVideoRef}
              src={timelapse}
              poster={poster}
              muted
              loop
              playsInline
              preload="none"
              aria-hidden="true"
            />
          </div>
          <div className="footer-type bleed-grid">
            <p className="footer-logo split">
              <FootLn i={0}>Fejér</FootLn>
              <FootLn i={1}>Atelier</FootLn>
            </p>
            <nav className="footer-nav split" aria-label="Footer">
              {NAV.map((item, k) => (
                <FootLn key={item.id} i={1 + k}>
                  <a
                    href={`#${item.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      transitionTo(item.id);
                    }}
                  >
                    {item.label}
                  </a>
                </FootLn>
              ))}
            </nav>
            <address className="footer-contact split">
              <FootLn i={2}>
                <CopyEmail email={EMAIL} />
              </FootLn>
              <FootLn i={3}>2208 Dundas Street W.</FootLn>
              <FootLn i={4}>Toronto, ON / CAN</FootLn>
            </address>
            <div className="footer-social split">
              {/* placeholders until the studio's accounts are set */}
              <FootLn i={3}>
                <a href="#" onClick={(e) => e.preventDefault()}>
                  Instagram
                </a>
              </FootLn>
              <FootLn i={4}>
                <a href="#" onClick={(e) => e.preventDefault()}>
                  LinkedIn
                </a>
              </FootLn>
            </div>
            <p className="footer-copy split">
              <FootLn i={5}>© {new Date().getFullYear()} Fejér Atelier</FootLn>
            </p>
            <p className="footer-sign split">
              <FootLn i={6}>Forward / Arrival</FootLn>
            </p>
            <p className="footer-top split">
              <FootLn i={7}>
                <a
                  href="#"
                  onClick={(e) => {
                    e.preventDefault();
                    goToTop();
                  }}
                >
                  Back to top
                </a>
              </FootLn>
            </p>
          </div>
        </footer>
      </div>
    </section>
  );
}
