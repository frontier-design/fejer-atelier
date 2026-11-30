// Things that come in as they come into view: pictures grow out of their bottom-left corner, lines
// draw on from their foot, text rises line by line. Each plays once, the first time it's well into
// the screen. Pictures also drift a little inside their frames as the page scrolls (parallax).

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';

/** watch every [data-reveal] inside `root`, marking each .is-in once it has come into view */
export function useReveal(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add('is-in');
          observer.unobserve(e.target);
        }
      },
      // a little way in from the bottom of the screen, so it plays where it can be seen
      { rootMargin: '0px 0px -12% 0px' },
    );
    const targets = [...el.querySelectorAll('[data-reveal]')];
    targets.forEach((t) => observer.observe(t));

    // at the foot of the page nothing can scroll any further up, so the last things may never get
    // past that inset: once the page is scrolled to the end, play whatever is on screen
    const atEnd = () => {
      const doc = document.documentElement;
      if (window.scrollY + window.innerHeight < doc.scrollHeight - 2) return;
      for (const t of targets) {
        if (t.classList.contains('is-in')) continue;
        const r = t.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) {
          t.classList.add('is-in');
          observer.unobserve(t);
        }
      }
    };
    window.addEventListener('scroll', atEnd, { passive: true });
    window.addEventListener('resize', atEnd);
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', atEnd);
      window.removeEventListener('resize', atEnd);
    };
  }, [root]);
}

/** how far a picture drifts inside its frame, as a share of the frame's height, from entering the
 * screen at the bottom to leaving it at the top. The image's overscale in CSS ([data-parallax]) must
 * be at least 1 + PARALLAX so its edges never show. */
const PARALLAX = 0.2;

/**
 * Parallax: every [data-parallax] image inside `root` drifts against the scroll inside its frame —
 * a little behind as it enters, a little ahead as it leaves. The image is drawn slightly larger than
 * its frame (see CSS) so its edges never show. Frames stay exactly on the grid.
 */
export function useParallax(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const images = [...el.querySelectorAll<HTMLElement>('[data-parallax]')];
    let raf = 0;
    const update = () => {
      raf = 0;
      const H = window.innerHeight;
      for (const img of images) {
        const frame = img.parentElement!.getBoundingClientRect();
        if (frame.bottom < -H * 0.25 || frame.top > H * 1.25) continue; // well off screen
        // -1 as the frame's top enters at the bottom of the screen, 1 as its bottom leaves at the top
        const t = Math.max(-1, Math.min(1, (frame.top + frame.height / 2 - H / 2) / (H / 2 + frame.height / 2)));
        img.style.setProperty('--parallax', `${(t * PARALLAX * frame.height) / 2}px`);
        // the haze over it (if it has one) drifts the other way, from the same -1…1
        img.parentElement!.style.setProperty('--drift', String(t));
      }
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [root]);
}

interface PictureProps {
  className: string;
  src: string;
  srcSet: string;
  sizes: string;
  alt: string;
}

/** the soft-lens haze over a picture: clear in the middle, blurred and milky towards the edges, drifting
 * against the picture as the page scrolls (see .picture-haze) */
export function Haze() {
  return <div className="picture-haze" aria-hidden="true" />;
}

/** a picture that grows out of its bottom-left corner as it comes into view, and drifts in its frame */
export function Picture({ className, src, srcSet, sizes, alt }: PictureProps) {
  return (
    <figure className={`picture ${className}`} data-reveal="grow">
      <div className="picture-grow">
        <img src={src} srcSet={srcSet} sizes={sizes} alt={alt} loading="lazy" decoding="async" data-parallax="" />
        <Haze />
      </div>
    </figure>
  );
}

/** a line from the bottom-left of its box to the top-right, drawing on from its foot */
export function DrawLine({ className }: { className: string }) {
  return (
    <div className={`draw-line ${className}`} data-reveal="draw" aria-hidden="true">
      <svg>
        <line x1="0" y1="100%" x2="100%" y2="0" pathLength={1} />
      </svg>
    </div>
  );
}

interface SplitLinesProps {
  /** text to set and break into lines where the browser wraps it… */
  text?: string;
  /** …or lines given outright ("02", "Approach") */
  lines?: string[];
  className: string;
  /** reveal as it comes into view; otherwise its lines follow a --p (0–1) set by whatever drives it */
  reveal?: boolean;
  /** count its lines from here, to follow on from a block before it */
  from?: number;
  textRef?: RefObject<HTMLElement | null>;
}

/**
 * Text that comes in line by line: each line rises out of its own mask, a beat after the one above.
 * It's set as ordinary text first, to find where the browser wraps it, then rebuilt as one masked
 * line per row; it re-breaks when its width changes or the font arrives.
 */
export function SplitLines({ text, lines: given, className, reveal = false, from = 0, textRef }: SplitLinesProps) {
  const ref = useRef<HTMLParagraphElement | null>(null);
  const words = useMemo(() => (text ? text.split(/\s+/) : []), [text]);
  const [lines, setLines] = useState<string[] | null>(given ?? null);

  // break into lines where the words wrapped
  useLayoutEffect(() => {
    if (given || lines || !ref.current) return;
    const out: string[] = [];
    let top = Number.NaN;
    ref.current.querySelectorAll<HTMLElement>('[data-word]').forEach((w, i) => {
      if (w.offsetTop !== top) {
        out.push(words[i]);
        top = w.offsetTop;
      } else out[out.length - 1] += ` ${words[i]}`;
    });
    setLines(out);
  }, [given, lines, words]);

  // and again when the width changes or the font arrives
  useEffect(() => {
    const el = ref.current;
    if (given || !el) return;
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      setLines(null);
    });
    observer.observe(el);
    let live = true;
    void document.fonts.ready.then(() => live && setLines(null));
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [given]);

  const shown = given ?? lines;
  return (
    <p
      ref={(el) => {
        ref.current = el;
        if (textRef) textRef.current = el;
      }}
      className={`split ${className}`}
      data-reveal={reveal ? 'lines' : undefined}
      style={{ '--n': shown?.length ?? 1, '--from': from } as CSSProperties}
    >
      {shown
        ? shown.map((line, i) => (
            <span key={i} className="ln">
              <span className="ln-in" style={{ '--i': i + from } as CSSProperties}>
                {line}
              </span>
            </span>
          ))
        : words.map((w, i) => (
            <span key={i}>
              <span data-word="">{w}</span>{' '}
            </span>
          ))}
    </p>
  );
}
