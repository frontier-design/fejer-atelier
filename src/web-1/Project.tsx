import {
  useEffect,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type RefObject,
} from "react";
import { ease } from "../motion/ease";
import { FooterType } from "./Footer";
import { GridOverlay } from "./GridOverlay";
import canyon1200 from "./images/canyon-1200.webp";
import canyon2400 from "./images/canyon-2400.webp";
import vault1280 from "./images/vault-1280.webp";
import vault2560 from "./images/vault-2560.webp";
import sunroom1200 from "./images/sunroom-1200.webp";
import sunroom2400 from "./images/sunroom-2400.webp";
import dining1200 from "./images/dining-1200.webp";
import dining2400 from "./images/dining-2400.webp";
import redroom800 from "./images/redroom-800.webp";
import redroom1462 from "./images/redroom-1462.webp";
import bar600 from "./images/bar-600.webp";
import bar950 from "./images/bar-950.webp";
import lounge1600 from "./images/lounge-1600.webp";
import lounge3000 from "./images/lounge-3000.webp";
import reception700 from "./images/reception-700.webp";
import reception1080 from "./images/reception-1080.webp";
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

/**
 * The next project's thumbnail growing on hover (see .next-preview): where the thumbnail sits in the
 * section, and the photo at the size that covers the section, moved and scaled down so it sits on the
 * thumbnail as the thumbnail shows it (centred, covering its box). Measured again as the screen, the
 * thumbnail or the photo changes.
 */
function useThumbGrow(
  section: RefObject<HTMLElement | null>,
  thumb: RefObject<HTMLElement | null>,
  photo: RefObject<HTMLImageElement | null>,
) {
  useLayoutEffect(() => {
    const place = () => {
      const s = section.current;
      const t = thumb.current;
      const im = photo.current;
      if (!s || !t || !im) return;
      const S = s.getBoundingClientRect();
      const T = t.getBoundingClientRect();
      const iw = im.naturalWidth || 1462;
      const ih = im.naturalHeight || 2048;
      const x = T.left - S.left;
      const y = T.top - S.top;
      // the photo covering the section, and covering the thumbnail
      const big = Math.max(S.width / iw, S.height / ih);
      const small = Math.max(T.width / iw, T.height / ih);
      const bw = iw * big;
      const bh = ih * big;
      const bx = (S.width - bw) / 2;
      const by = (S.height - bh) / 2;
      const k = small / big;
      const set = (name: string, v: number) => s.style.setProperty(name, `${v}px`);
      set("--t-x", x);
      set("--t-y", y);
      set("--t-w", T.width);
      set("--t-h", T.height);
      set("--p-x", bx);
      set("--p-y", by);
      set("--p-w", bw);
      set("--p-h", bh);
      set("--dx", x + T.width / 2 - (k * bw) / 2 - bx);
      set("--dy", y + T.height / 2 - (k * bh) / 2 - by);
      s.style.setProperty("--k", String(k));
    };
    place();
    const observer = new ResizeObserver(place);
    if (section.current) observer.observe(section.current);
    if (thumb.current) observer.observe(thumb.current);
    const im = photo.current;
    // and its row, should it change size
    const row = thumb.current?.closest(".next-row");
    if (row) observer.observe(row);
    im?.addEventListener("load", place);
    return () => {
      observer.disconnect();
      im?.removeEventListener("load", place);
    };
  }, [section, thumb, photo]);
}

/** the glide onto the next project when it's hovered, ms (as the home page's snap, a little longer:
 * it travels with the thumbnail growing) */
const HOVER_GLIDE_MS = 600;

/**
 * Hovering the next project, the page snaps to it: the scroll locks (as the home page's snap does,
 * which also stops a trackpad's momentum) and glides, on the page's one ease, until the close fills
 * the screen exactly, so the thumbnail grows to cover it all (the section's data-open drives that;
 * see .next-preview). It holds there until the pointer really moves off the next project, then hands
 * the scroll back. The page moving under a still pointer doesn't count as leaving: only an actual
 * move of the mouse does. Mouse (and pen) only, and keyboard focus; with reduced motion it jumps
 * rather than glides.
 */
function useHoverSnap(section: RefObject<HTMLElement | null>, target: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = section.current;
    const work = target.current;
    if (!el || !work) return;
    const root = document.documentElement;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let held = false;
    const hold = () => {
      if (held) return;
      held = true;
      el.dataset.open = "";
      root.style.overflow = "hidden";
      const from = window.scrollY;
      const to = from + el.getBoundingClientRect().top;
      if (Math.abs(to - from) < 1) return;
      if (still) {
        window.scrollTo(0, to);
        return;
      }
      const start = performance.now();
      const frame = (now: number) => {
        const t = Math.min((now - start) / HOVER_GLIDE_MS, 1);
        window.scrollTo(0, from + (to - from) * ease(t));
        if (t < 1) raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    };
    const release = () => {
      if (!held) return;
      held = false;
      cancelAnimationFrame(raf);
      delete el.dataset.open;
      root.style.overflow = "";
    };
    const onEnter = (e: PointerEvent) => {
      if (e.pointerType !== "touch") hold();
    };
    // a real move of the pointer, off the next project, lets go
    const onMove = (e: PointerEvent) => {
      if (!held || e.pointerType === "touch" || (!e.movementX && !e.movementY)) return;
      if (!work.contains(e.target as Node)) release();
    };
    work.addEventListener("pointerenter", onEnter);
    document.addEventListener("pointermove", onMove);
    document.documentElement.addEventListener("pointerleave", release);
    window.addEventListener("blur", release);
    work.addEventListener("focus", hold);
    work.addEventListener("blur", release);
    return () => {
      release();
      work.removeEventListener("pointerenter", onEnter);
      document.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", release);
      window.removeEventListener("blur", release);
      work.removeEventListener("focus", hold);
      work.removeEventListener("blur", release);
    };
  }, [section, target]);
}

/** a video that plays while it's on screen (and stays on its poster with reduced motion) */
function usePlayInView(video: RefObject<HTMLVideoElement | null>) {
  useEffect(() => {
    const el = video.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) void el.play().catch(() => {});
      else el.pause();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [video]);
}

/** the gallery's pictures, by name: the project's own (the concierge, the bar) and, until it has
 * more, reference photographs found on Cosmos (cosmos.so) */
const SHOTS = {
  dining: {
    src: dining2400,
    srcSet: `${dining1200} 1200w, ${dining2400} 2400w`,
    sizes: "(max-width: 759px) 100vw, 50vw",
    alt: "A long dining table set with candles, in a low timber-panelled room",
  },
  reception: {
    src: reception1080,
    srcSet: `${reception700} 700w, ${reception1080} 1080w`,
    sizes: "(max-width: 759px) 50vw, 25vw",
    alt: "A concierge at a dark stone desk under a brass clock, framed by marble",
  },
  vault: {
    src: vault2560,
    srcSet: `${vault1280} 1280w, ${vault2560} 2560w`,
    sizes: "100vw",
    alt: "A long hotel lounge under a vaulted ceiling of timber slats, glazed onto a garden",
  },
  bar: {
    src: bar950,
    srcSet: `${bar600} 600w, ${bar950} 950w`,
    sizes: "(max-width: 759px) 70vw, 33vw",
    alt: "The bar's curved timber slats, shelves of jars between them",
  },
  canyon: {
    src: canyon2400,
    srcSet: `${canyon1200} 1200w, ${canyon2400} 2400w`,
    sizes: "(max-width: 759px) 92vw, 58vw",
    alt: "A pool at dusk under red canyon walls, a lit pavilion along its edge",
  },
  sunroom: {
    src: sunroom2400,
    srcSet: `${sunroom1200} 1200w, ${sunroom2400} 2400w`,
    sizes: "(max-width: 759px) 70vw, 37vw",
    alt: "A bed in low sunlight, the window’s shadow across the wall",
  },
};

/** one of the gallery's pictures, by name; its place is set in project.css (.project-shot-<name>) */
function Shot({ name }: { name: keyof typeof SHOTS }) {
  return <Picture className={`project-shot project-shot-${name}`} {...SHOTS[name]} />;
}

/** the next project (a placeholder until there's a second one): its photo, name and facts */
const NEXT = {
  href: "/web-1/project",
  name: ["The Garnet", "Room"],
  facts: ["2027", "Montréal, CAN"],
  src: redroom1462,
  srcSet: `${redroom800} 800w, ${redroom1462} 1462w`,
};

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
 * project's thumbnail grows to cover the screen, and its type turns white over it. And last, the footer.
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
  const nextRef = useRef<HTMLElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLImageElement>(null);
  useThumbGrow(nextRef, thumbRef, previewRef);
  const workRef = useRef<HTMLAnchorElement>(null);
  useHoverSnap(nextRef, workRef);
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
            className="body project-brief-text"
            text={`Architectural Concept of "Quiet Luxury". To create a private residence embodying the concept of "quiet luxury" a home that harmoniously integrates into its natural surroundings while offering refined elegance. The design merges the sophistication of English classical architecture with the simplicity and expressiveness of barn-style aesthetics, achieving a balance between tradition, modernity, and understated luxury.`}
          />
        </section>

        <section className="project-gallery" aria-label="Gallery">
          {/* two pairs that overlap in height, so they interlock rather than read as rows: the
              second starts before the first has ended (as the home page's 03 Services) */}
          <div className="gallery-row gallery-collage bleed-grid">
            <div className="gallery-group gallery-group-a">
              <Shot name="dining" />
              <Shot name="reception" />
            </div>
            <div className="gallery-group gallery-group-b">
              <Shot name="sunroom" />
              <Shot name="bar" />
            </div>
          </div>
          {/* flush under them, across the whole screen; and one more flush under that */}
          <div className="gallery-row gallery-bleed bleed-grid">
            <Shot name="vault" />
          </div>
          <div className="gallery-row gallery-single bleed-grid">
            <Shot name="canyon" />
          </div>
        </section>

        <section ref={nextRef} className="project-next" aria-label="Next project">
          {/* the thumbnail, grown to the whole screen on hover (see useThumbGrow) */}
          <div className="next-preview" aria-hidden="true">
            <img
              ref={previewRef}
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
              text="The architecture balances sculptural expression and functional clarity. The hotel is organised around separate routes for guests, staff and service, keeping operations efficient and every arrival private."
            />
            <a ref={workRef} className="next-work" href={NEXT.href}>
              <div className="next-body">
                <div ref={thumbRef} className="picture next-thumb" data-reveal="grow">
                  <div className="picture-grow">
                    <img
                      src={NEXT.src}
                      srcSet={NEXT.srcSet}
                      sizes="(max-width: 759px) 60vw, 34vw"
                      alt=""
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                </div>
                <div className="next-text">
                  <Lines className="next-label" lines={["Next project"]} from={0} />
                  <Lines className="next-name" lines={NEXT.name} from={1} />
                  <Lines className="next-facts" lines={NEXT.facts} from={3} />
                </div>
              </div>
            </a>
          </div>
        </section>

        <footer className="project-footer">
          <div className="project-footer-video">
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
