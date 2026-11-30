import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { introWanted, playIntro } from './heroIntro';
import { SCREENS, followScroll } from './heroScroll';
import timelapsePoster from './images/vision-timelapse-poster.webp';
import timelapse from './images/vision-timelapse.mp4';
import trees900 from './images/trees-900.webp';
import trees1600 from './images/trees-1600.webp';
import { NAV, transitionTo } from './nav';
import { SplitLines } from './reveal';
import { Approach } from './Sections';

/** a line of type in its own mask, `i`th in line, so the intro can bring it in */
function Ln({ i, children }: { i: number; children: ReactNode }) {
  return (
    <span className="ln">
      <span className="ln-in" style={{ '--i': i } as CSSProperties}>
        {children}
      </span>
    </span>
  );
}

/** the hero's type, on the grid of the screen over the band; drawn twice, in ink and (where the door
 * is behind it) in white. The statement top right, the logo bottom left, the nav under the statement
 * on the bottom margin, and (in ink) the line from the logo's top-left corner to the statement's.
 * Every line of type is masked, for the intro: the logo first, then the statement, then the nav */
function HeroRow({ light = false, line }: { light?: boolean; line?: ReactNode }) {
  // the white copy is for the eye only: assistive tech and the tab order see the ink one
  const hidden = light ? { tabIndex: -1 } : {};
  return (
    <header className="hero-row web-grid">
      {line}
      <a className="hero-logo split" href="/web-1" {...hidden}>
        <Ln i={0}>Fejér</Ln>
        <Ln i={1}>Atelier</Ln>
      </a>
      <SplitLines
        className="hero-statement"
        from={1}
        text="Behind every weightless guest experience, a synchronized collective is actively delivering the extraordinary."
      />
      <nav className="hero-nav" aria-label={light ? undefined : 'Main'}>
        {NAV.map((item, k) => (
          <a
            key={item.id}
            className="split"
            href={`#${item.id}`}
            onClick={(e) => {
              // the sections on pinned stages have no fixed place for an anchor: go to where each
              // is fully shown (see nav.ts)
              e.preventDefault();
              transitionTo(item.id);
            }}
            {...hidden}
          >
            <Ln i={2 + k}>{item.label}</Ln>
          </a>
        ))}
      </nav>
    </header>
  );
}

/**
 * The landing hero and the philosophy section after it, on one pinned stage that plays out as you
 * scroll (the timeline is in heroTimeline). Layers, bottom to top: ink type and its line, and the
 * philosophy's line, which carries it on; the picture frame (trees under the door); white type cut to
 * the frame; the philosophy type; and 02 Approach, which animates in at the end before the stage lets
 * go.
 */
export function Hero({ nextRef }: { nextRef: RefObject<HTMLElement | null> }) {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<SVGLineElement>(null);
  const lineLightRef = useRef<SVGLineElement>(null);
  const labelRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLElement>(null);
  const approachRef = useRef<HTMLElement>(null);
  const heroLineRef = useRef<SVGLineElement>(null);
  const doorVideoRef = useRef<HTMLVideoElement>(null);

  // the video in the door's place plays while the hero is on screen; with reduced motion it stays on
  // its poster
  useEffect(() => {
    const video = doorVideoRef.current;
    const section = sectionRef.current;
    if (!video || !section || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) void video.play().catch(() => {});
      else video.pause();
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  // the intro, decided before the first paint so the row never flashes up first
  useLayoutEffect(() => {
    if (!introWanted()) return;
    return playIntro({
      stage: stageRef.current!,
      line: heroLineRef.current!,
    });
  }, []);

  useEffect(
    () =>
      followScroll({
        section: sectionRef.current!,
        stage: stageRef.current!,
        line: lineRef.current!,
        lineLight: lineLightRef.current!,
        label: labelRef.current!,
        body: bodyRef.current!,
        approach: approachRef.current!,
        next: nextRef.current!,
      }),
    [nextRef],
  );

  return (
    <section
      ref={sectionRef}
      className="hero"
      aria-label="Fejér Atelier"
      style={{ '--hero-screens': SCREENS + 1 } as CSSProperties}
    >
      <div ref={stageRef} className="hero-stage" data-picture="off">
        <div className="hero-layer hero-layer-ink">
          <HeroRow
            line={
              <div className="hero-line" aria-hidden="true">
                <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                  <line ref={heroLineRef} x1="0" y1="100" x2="100" y2="0" />
                </svg>
              </div>
            }
          />
        </div>

        {/* the philosophy's line, under the picture: it's the hero's line carried on, covered by the
            picture and uncovered again as the frame moves off it (see heroTimeline) */}
        <svg className="philosophy-line" aria-hidden="true">
          <line ref={lineRef} />
        </svg>

        {/* one frame, clipped to its box: the door (with its overlay), then the trees growing over it
            out of the frame's bottom-left corner. Both move by translate and scale only. */}
        <div className="hero-picture">
          <div className="hero-door">
            <video
              ref={doorVideoRef}
              src={timelapse}
              poster={timelapsePoster}
              muted
              loop
              playsInline
              preload="auto"
              aria-hidden="true"
            />
          </div>
          <div className="hero-trees">
            <img
              src={trees1600}
              srcSet={`${trees900} 900w, ${trees1600} 1600w`}
              sizes="(max-width: 759px) 60vw, 34vw"
              alt="Pine trees leaning into a pale, misty sky"
            />
          </div>
        </div>

        <div className="hero-layer hero-layer-light" aria-hidden="true">
          <HeroRow light />
        </div>

        {/* and its white copy, cut to the picture's frame, as the white type: the line stays in sight
            over the picture rather than going out under it */}
        <svg className="philosophy-line philosophy-line-light" aria-hidden="true">
          <line ref={lineLightRef} />
        </svg>

        <div className="philosophy" id="philosophy">
          <SplitLines textRef={labelRef} className="philosophy-label" lines={['01', 'Philosophy']} />
          <SplitLines
            textRef={bodyRef}
            className="philosophy-body"
            text="Successful architecture is quantum. It’s two equally important things at once. It’s a machine for operational excellence for the operator and portal to effortless ease for the guest."
          />
        </div>
        <div className="hero-approach">
          <Approach approachRef={approachRef} />
        </div>
      </div>
    </section>
  );
}
