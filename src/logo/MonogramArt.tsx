import { useElementSize } from '../hooks/useElementSize';
import { useTween } from '../motion/useTween';
import type { Size } from './layout';
import { layoutMonogram, type MonogramLine } from './monogram';
import './LogoArt.css';

/** the F/A monogram on the canvas, in design px; its slash eases between compact and stretched */
export function MonogramArt({ line, size }: { line: MonogramLine; size: Size }) {
  const [fRef, f] = useElementSize<HTMLSpanElement>();
  const [aRef, a] = useElementSize<HTMLSpanElement>();
  const stretch = useTween(line === 'stretched' ? 1 : 0);
  const m = layoutMonogram(stretch, size, f, a);
  const hidden = f.w === 0 || a.w === 0 ? 'hidden' : undefined;

  return (
    <div role="img" aria-label="F/A">
      <svg className="logo-line" width={size.w} height={size.h} aria-hidden="true">
        <line x1={m.from.x} y1={m.from.y} x2={m.to.x} y2={m.to.y} strokeWidth={1} />
      </svg>
      <span
        ref={fRef}
        className="wordmark logo-text"
        aria-hidden="true"
        style={{ transform: `translate(${m.f.x}px, ${m.f.y}px)`, visibility: hidden }}
      >
        F
      </span>
      <span
        ref={aRef}
        className="wordmark logo-text"
        aria-hidden="true"
        style={{ transform: `translate(${m.a.x}px, ${m.a.y}px)`, visibility: hidden }}
      >
        A
      </span>
    </div>
  );
}
