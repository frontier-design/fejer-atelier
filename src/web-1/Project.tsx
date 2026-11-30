import {
  useEffect,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type RefObject,
} from "react";
import { FooterType } from "./Footer";
import { GridOverlay } from "./GridOverlay";
import arches834 from "./images/arches-834.webp";
import diver1270 from "./images/diver-1270.webp";
import diver1905 from "./images/diver-1905.webp";
import arches1251 from "./images/arches-1251.webp";
import lounge1600 from "./images/lounge-1600.webp";
import lounge3000 from "./images/lounge-3000.webp";
import path664 from "./images/path-664.webp";
import path996 from "./images/path-996.webp";
import pool1270 from "./images/pool-1270.webp";
import pool1905 from "./images/pool-1905.webp";
import reception700 from "./images/reception-700.webp";
import reception1080 from "./images/reception-1080.webp";
import sea814 from "./images/sea-814.webp";
import sea1221 from "./images/sea-1221.webp";
import stairs854 from "./images/stairs-854.webp";
import stairs1281 from "./images/stairs-1281.webp";
import poster from "./images/vision-timelapse-poster.webp";
import timelapse from "./images/vision-timelapse.mp4";
import { Menu } from "./Menu";
import { Picture, SplitLines, useParallax, useReveal } from "./reveal";
import "./menu.css";
import "./sections.css";
import "./web-1.css";
import "./project.css";

/** lines of type, each rising out of its own mask a beat after the one before (as SplitLines, with
 * the lines given and the element chosen), counted on from `from` so a block comes in as one */
function Lines({
  as: Tag = "p",
  lines,
  from,
  className,
  textRef,
}: {
  as?: "p" | "h1" | "h2";
  lines: string[];
  from: number;
  className: string;
  textRef?: RefObject<HTMLHeadingElement | null>;
}) {
  return (
    <Tag ref={textRef} className={`split ${className}`} data-reveal="lines">
      {lines.map((line, i) => (
        <span key={i} className="ln">
          <span className="ln-in" style={{ "--i": from + i } as CSSProperties}>
            {line}
          </span>
        </span>
      ))}
    </Tag>
  );
}

/** a length the page's CSS sets on the root (--grid-margin, --grid-gutter), px */
const rootPx = (name: string, fallback: number) =>
  parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue(name),
  ) || fallback;

/**
 * The landing's line, top-left to top-left as everywhere on the site: its foot on the bottom-left
 * margin, its tip a gutter to the left of the project's name, level with its top. The name sits at
 * the right edge at its own width, so the tip is measured, and again as the screen or the font
 * changes.
 */
function useLandingLine(
  landing: RefObject<HTMLElement | null>,
  title: RefObject<HTMLHeadingElement | null>,
  line: RefObject<SVGLineElement | null>,
) {
  useLayoutEffect(() => {
    const place = () => {
      const box = landing.current?.getBoundingClientRect();
      const name = title.current?.getBoundingClientRect();
      const l = line.current;
      if (!box || !name || !l) return;
      const margin = rootPx("--grid-margin", 20);
      const gutter = rootPx("--grid-gutter", 10);
      l.setAttribute("x1", String(margin));
      l.setAttribute("y1", String(box.height - margin));
      l.setAttribute("x2", String(name.left - box.left - gutter));
      l.setAttribute("y2", String(name.top - box.top));
    };
    place();
    const observer = new ResizeObserver(place);
    if (landing.current) observer.observe(landing.current);
    if (title.current) observer.observe(title.current);
    let live = true;
    void document.fonts.ready.then(() => live && place());
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [landing, title, line]);
}

/** the gallery, in page order and in pairs, as the home page sets its pictures: a big one bleeding off
 * an edge, and a smaller one tucked flush against its foot (places in project.css, by class) */
const GALLERY = [
  {
    key: "pool",
    src: pool1905,
    srcSet: `${pool1270} 1270w, ${pool1905} 1905w`,
    sizes: "(max-width: 759px) 92vw, 60vw",
    alt: "A still pool between pale stone walls",
  },
  {
    key: "reception",
    src: reception1080,
    srcSet: `${reception700} 700w, ${reception1080} 1080w`,
    sizes: "(max-width: 759px) 50vw, 25vw",
    alt: "A concierge at a dark stone desk under a brass clock, framed by marble",
  },
  {
    key: "arches",
    src: arches1251,
    srcSet: `${arches834} 834w, ${arches1251} 1251w`,
    sizes: "(max-width: 759px) 60vw, 33vw",
    alt: "A run of arches casting soft shadows",
  },
  {
    key: "stairs",
    src: stairs1281,
    srcSet: `${stairs854} 854w, ${stairs1281} 1281w`,
    sizes: "(max-width: 759px) 60vw, 42vw",
    alt: "A stair turning through warm light",
  },
  {
    key: "sea",
    src: sea1221,
    srcSet: `${sea814} 814w, ${sea1221} 1221w`,
    sizes: "(max-width: 759px) 70vw, 33vw",
    alt: "A calm sea under a low sky",
  },
  {
    key: "path",
    src: path996,
    srcSet: `${path664} 664w, ${path996} 996w`,
    sizes: "(max-width: 759px) 40vw, 17vw",
    alt: "A garden path leading into planting",
  },
];

/** the next project (a placeholder until there's a second one): its photo, name and facts */
const NEXT = {
  href: "/web-1/project",
  name: ["Lakeshore", "Residence"],
  facts: ["2027", "Muskoka, CAN"],
  src: diver1905,
  srcSet: `${diver1270} 1270w, ${diver1905} 1905w`,
};

/** a video that plays while it's on screen (and stays on its poster with reduced motion) */
function usePlayInView(video: RefObject<HTMLVideoElement | null>) {
  useEffect(() => {
    const el = video.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    const observer = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) void el.play().catch(() => {});
      else el.pause();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [video]);
}

/**
 * A project page (Figma: Project Page, MacBook Air 64).
 *
 * The landing: the project's photo over the whole screen under a dark overlay, its facts on one row
 * across the middle (year, place, services, and its name at the right edge), and the line from the
 * screen's bottom-left margin up to the name's top-left corner. The photo opens out of its bottom-left
 * corner, the line draws up from its foot, and the row rises in, line by line.
 *
 * Then the description: the name, the facts stacked beside it, and the brief to the right, each
 * rising in as it comes into view.
 *
 * Then the gallery, scattered over the grid: some pictures bleeding off an edge, each at its own
 * height, each opening out of its bottom-left corner as it comes into view and drifting in its frame.
 *
 * Then the close, laid out as the hero is, as a bookend: the closing statement top right, the next
 * project bottom left, and the line from one's top-left corner to the other's. Hovered, the next
 * project's photo grows out of the screen's bottom-left corner behind it all, and the type and line
 * turn white over it. And last, the footer.
 */
export function Project() {
  const mainRef = useRef<HTMLElement>(null);
  const landingRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const lineRef = useRef<SVGLineElement>(null);
  const footerVideoRef = useRef<HTMLVideoElement>(null);
  useReveal(mainRef);
  useParallax(mainRef);
  useLandingLine(landingRef, titleRef, lineRef);
  usePlayInView(footerVideoRef);

  return (
    <>
      <main ref={mainRef} className="web-1 project">
        <section
          ref={landingRef}
          className="project-landing"
          aria-labelledby="project-title"
        >
          <figure className="picture project-cover" data-reveal="grow">
            <div className="picture-grow">
              <img
                src={lounge3000}
                srcSet={`${lounge1600} 1600w, ${lounge3000} 3000w`}
                sizes="100vw"
                alt="A timber-vaulted lounge opening onto a forest, with a hanging fireplace and a curved, slatted bar"
                decoding="async"
                fetchPriority="high"
              />
            </div>
          </figure>

          <div
            className="draw-line project-line"
            data-reveal="draw"
            aria-hidden="true"
          >
            <svg>
              <line ref={lineRef} pathLength={1} />
            </svg>
          </div>

          <div className="project-row web-grid">
            <Lines
              as="h1"
              textRef={titleRef}
              className="project-title"
              lines={["Shangri-La", "Toronto"]}
              from={6}
            />
            <Lines className="project-year" lines={["2028"]} from={0} />
            <Lines
              className="project-place"
              lines={["Toronto,", "CAN"]}
              from={1}
            />
            <Lines
              className="project-services"
              lines={["Concept design", "Planning solutions", "Visualizations"]}
              from={3}
            />
          </div>
        </section>

        <section
          className="project-brief web-grid"
          aria-label="About the project"
        >
          <Lines
            as="h2"
            className="project-brief-name"
            lines={["Shangri-La", "Toronto"]}
            from={0}
          />
          <div className="project-brief-facts">
            <Lines lines={["Toronto,", "CAN"]} from={1} className="" />
            <Lines lines={["2028"]} from={3} className="" />
            <Lines
              lines={[
                "Concept design",
                "Planning",
                "Solutions",
                "Visualizations",
              ]}
              from={4}
              className=""
            />
          </div>
          <SplitLines
            reveal
            from={2}
            className="project-brief-text"
            text={`Architectural Concept of "Quiet Luxury". To create a private residence embodying the concept of "quiet luxury" a home that harmoniously integrates into its natural surroundings while offering refined elegance. The design merges the sophistication of English classical architecture with the simplicity and expressiveness of barn-style aesthetics, achieving a balance between tradition, modernity, and understated luxury.`}
          />
        </section>

        <section className="project-gallery" aria-label="Gallery">
          {[0, 2, 4].map((at) => (
            <div key={at} className="project-pair bleed-grid">
              {GALLERY.slice(at, at + 2).map((p) => (
                <Picture
                  key={p.key}
                  className={`project-shot project-shot-${p.key}`}
                  src={p.src}
                  srcSet={p.srcSet}
                  sizes={p.sizes}
                  alt={p.alt}
                />
              ))}
            </div>
          ))}
        </section>

        <section className="project-next" aria-label="Next project">
          {/* the next project's photo, growing out of the screen's bottom-left corner on hover */}
          <div className="next-preview" aria-hidden="true">
            <img
              src={NEXT.src}
              srcSet={NEXT.srcSet}
              sizes="100vw"
              alt=""
              loading="lazy"
              decoding="async"
            />
          </div>

          <div className="next-row web-grid">
            <div
              className="draw-line next-line"
              data-reveal="draw"
              aria-hidden="true"
            >
              <svg>
                <line x1="0" y1="100%" x2="100%" y2="0" pathLength={1} />
              </svg>
            </div>
            <SplitLines
              reveal
              className="next-statement"
              text="Behind the stillness, a thousand decisions made in concert: every arrival rehearsed, every route resolved, so the guest feels only ease. Shangri-La Toronto opens in 2028."
            />
            <a className="next-work" href={NEXT.href}>
              <Lines className="next-label" lines={["Next project"]} from={0} />
              <div className="next-body">
                <div className="picture next-thumb" data-reveal="grow">
                  <div className="picture-grow">
                    <img
                      src={NEXT.src}
                      srcSet={NEXT.srcSet}
                      sizes="20vw"
                      alt=""
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                </div>
                <div className="next-text">
                  <Lines className="next-name" lines={NEXT.name} from={1} />
                  <Lines className="next-facts" lines={NEXT.facts} from={3} />
                </div>
              </div>
            </a>
          </div>
        </section>

        <footer className="project-footer" data-reveal="grow">
          <div className="picture-grow">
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
          <FooterType />
        </footer>
      </main>
      <Menu />
      <GridOverlay />
    </>
  );
}
