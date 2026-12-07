// The logo pack: the brand's marks, ready to use, in one zip. Each is drawn off-screen at its own size
// by the same parts the studio draws the page with (so the type and the line are exactly the studio's),
// then exported as the page is: SVG (vector, transparent), PNG (transparent) and JPEG (on white), in
// black, and in white for dark backgrounds.
//
//   Logo        the wordmark at the top end of the line, 1080 × 450
//   F-A line    F over the line's top end, A under its foot, 1080 × 450
//   F-A         F / A compact, 450 × 450
//   Wordmark    Fejér Atelier alone, left aligned, no line, cropped to the type

import { zipSync } from 'fflate';
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createRoot } from 'react-dom/client';
import { canvasSvg, download, raster } from './exportCanvas';
import { LOGO_TEXT, LogoArt, type TextSlot } from '../logo/LogoArt';
import type { Size } from '../logo/layout';

/** the marks' type size, design px (the studio's L) */
const TYPE = 31;
/** the line's weight with it: a pixel for every 17 px of type, as on the page */
const LINE = `${TYPE / 17}px`;

type Mark = 'logo' | 'fa-line' | 'fa' | 'wordmark';
const MARKS: { mark: Mark; folder: string; file: string; size?: Size }[] = [
  { mark: 'logo', folder: 'Logo', file: 'fejer-atelier-logo', size: { w: 1080, h: 450 } },
  { mark: 'fa-line', folder: 'F-A line', file: 'fejer-atelier-fa-line', size: { w: 1080, h: 450 } },
  { mark: 'fa', folder: 'F-A', file: 'fejer-atelier-fa', size: { w: 450, h: 450 } },
  { mark: 'wordmark', folder: 'Wordmark', file: 'fejer-atelier-wordmark' },
];

const noop = () => {};
const block = (text: string, on = true): TextSlot => ({ on, text, cols: null, style: 'statement', size: TYPE });

/** one mark on a page of its own size, in `ink`; calls back with its page once it's laid out */
function MarkPage({ mark, size, ink, onReady }: { mark: Mark; size?: Size; ink: string; onReady: (art: HTMLElement) => void }) {
  const art = useRef<HTMLDivElement>(null);
  // the wordmark's page is its type: measured, then the page set to it
  const textRef = useRef<HTMLParagraphElement>(null);
  const [fit, setFit] = useState<Size | null>(null);
  useLayoutEffect(() => {
    if (mark === 'wordmark' && !fit && textRef.current) setFit({ w: Math.ceil(textRef.current.offsetWidth), h: Math.ceil(textRef.current.offsetHeight) });
  }, [mark, fit]);
  const page = size ?? fit ?? { w: 1, h: 1 };
  // ready once the layout (which measures the type, then places it) has settled: two frames on
  useLayoutEffect(() => {
    if (mark === 'wordmark' && !fit) return;
    let raf = requestAnimationFrame(() => (raf = requestAnimationFrame(() => (raf = requestAnimationFrame(() => art.current && onReady(art.current))))));
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once laid out
  }, [fit]);

  const blocks: Record<'tip' | 'foot', TextSlot> =
    mark === 'logo' ? { tip: block(LOGO_TEXT), foot: block('', false) } : { tip: block('F'), foot: block('A') };
  return (
    <div className="art" ref={art} style={{ position: 'relative', width: page.w, height: page.h, background: 'transparent', color: ink, '--line-width': LINE, '--line-opacity': 1 } as CSSProperties}>
      {mark === 'wordmark' ? (
        <p ref={textRef} className="logo-text-in type-statement" style={{ position: 'absolute', margin: 0, fontSize: TYPE, whiteSpace: 'pre-line' }}>
          {LOGO_TEXT}
        </p>
      ) : (
        <LogoArt
          size={page}
          blocks={blocks}
          onBlockChange={noop}
          texts={[]}
          onTextsChange={noop}
          images={[]}
          onImagesChange={noop}
          frame={null}
          onFrameChange={noop}
          tipOver={mark !== 'logo'}
          monogramStretch={mark === 'fa' ? 0 : mark === 'fa-line' ? 1 : undefined}
        />
      )}
    </div>
  );
}

/** a mark drawn off-screen, as an SVG of its page (transparent) */
async function drawMark(mark: Mark, size: Size | undefined, ink: string) {
  const host = document.createElement('div');
  // laid out, but out of sight
  host.style.cssText = 'position:fixed;left:-20000px;top:0;pointer-events:none;';
  document.body.append(host);
  const root = createRoot(host);
  try {
    const art = await new Promise<HTMLElement>((ready) => root.render(<MarkPage mark={mark} size={size} ink={ink} onReady={ready} />));
    return await canvasSvg(art, true);
  } finally {
    root.unmount();
    host.remove();
  }
}

/** every mark, in every format, black and white, in one zip */
export async function exportLogoPack(onProgress?: (done: number, of: number) => void) {
  await document.fonts.ready;
  const files: Record<string, Uint8Array> = {};
  const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
  const enc = new TextEncoder();
  const jobs = MARKS.flatMap((m) => (['black', 'white'] as const).map((ink) => ({ ...m, ink })));
  let done = 0;
  for (const { mark, folder, file, size, ink } of jobs) {
    const { svg, w, h } = await drawMark(mark, size, ink === 'black' ? '#212121' : '#ffffff');
    const name = `Fejer-Atelier-Logos/${folder}/${file}-${ink}`;
    // pictures at least 2000 px on their long side, so they stay sharp in print and on screens
    const scale = Math.max(2, Math.ceil(2000 / Math.max(w, h)));
    files[`${name}.svg`] = enc.encode(svg);
    files[`${name}.png`] = await bytes(await raster(svg, w, h, scale, 'image/png', true));
    // JPEG has no transparency: black on white only
    if (ink === 'black') files[`${name}.jpg`] = await bytes(await raster(svg, w, h, scale, 'image/jpeg'));
    onProgress?.(++done, jobs.length);
  }
  download(new Blob([zipSync(files, { level: 0 }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' }), 'Fejer-Atelier-Logos.zip');
}
