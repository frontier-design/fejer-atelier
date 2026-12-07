// Exporting the canvas. Everything starts from one SVG drawn from what's on the canvas: the pictures
// as blocks, the lines as lines, and the type as outlines (each glyph's path from the font itself, at the place the browser set
// it, so kerning, letter spacing and line breaks come out exactly as shown). SVG and PDF stay vector;
// PNG and JPEG are that SVG rasterised at a scale.

import { parse, type Font } from 'opentype.js';
import regularUrl from '../assets/fonts/outline/AeonikPro-Regular.ttf?url';
import mediumUrl from '../assets/fonts/outline/AeonikPro-Medium.ttf?url';

export type ExportFormat = 'png' | 'jpeg' | 'svg' | 'pdf';

const SVG_NS = 'http://www.w3.org/2000/svg';
const PAPER = '#ffffff';

// ---------------------------------------------------------------------------- fonts

const fonts = new Map<number, Promise<Font>>();
/** the font file for a weight: Regular up to 450, Medium above */
function fontFor(weight: number) {
  const w = weight > 450 ? 500 : 400;
  if (!fonts.has(w)) {
    const url = w === 500 ? mediumUrl : regularUrl;
    fonts.set(
      w,
      fetch(url)
        .then((r) => r.arrayBuffer())
        .then((b) => parse(b)),
    );
  }
  return fonts.get(w)!;
}

// ---------------------------------------------------------------------------- reading the canvas

/** the canvas's own element and how its design px map to the screen */
function frame(art: HTMLElement) {
  const r = art.getBoundingClientRect();
  const scale = r.width / art.offsetWidth || 1;
  const toDesign = (x: number, y: number) => ({ x: (x - r.left) / scale, y: (y - r.top) / scale });
  return { w: art.offsetWidth, h: art.offsetHeight, scale, toDesign };
}

const shown = (el: Element) => {
  const cs = getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) > 0;
};

/**
 * A line's width as it's drawn on the page, in design px, so an export looks as the page does: a
 * hairline (one pixel on screen however the page is zoomed) is that pixel in the page's px; any other
 * line is its drawn width, which for each weight is never less than its least on screen.
 */
function drawnWidth(cs: CSSStyleDeclaration, scale: number) {
  if (cs.vectorEffect === 'non-scaling-stroke') return (parseFloat(cs.strokeWidth) || 1) / scale;
  return parseFloat(cs.strokeWidth) || 1;
}

/** the lines drawn on the canvas, in design px, with their colour and width */
function readLines(art: HTMLElement, f: ReturnType<typeof frame>) {
  const out: { x1: number; y1: number; x2: number; y2: number; stroke: string; width: number; opacity: number }[] = [];
  for (const line of art.querySelectorAll<SVGLineElement>('svg line')) {
    const svg = line.ownerSVGElement;
    if (!svg || !shown(svg) || svg.closest('.canvas-grid, .smart-guides') || line.classList.contains('line-hit')) continue;
    const cs = getComputedStyle(line);
    const n = (a: string) => parseFloat(line.getAttribute(a) ?? '0');
    out.push({ x1: n('x1'), y1: n('y1'), x2: n('x2'), y2: n('y2'), stroke: cs.stroke, width: drawnWidth(cs, f.scale), opacity: parseFloat(cs.strokeOpacity) });
  }
  return out;
}

/** a blob's contents as a data: URL, so the SVG carries the picture itself */
const dataUrl = (blob: Blob) =>
  new Promise<string>((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(r.result as string);
    r.onerror = () => fail(r.error);
    r.readAsDataURL(blob);
  });

/** a picture's data: URL, read once per picture (an animation's frames ask for the same ones) */
const pictureCache = new Map<string, Promise<string>>();
const pictureData = (url: string) => {
  if (!pictureCache.has(url)) pictureCache.set(url, fetch(url).then((res) => res.blob()).then(dataUrl));
  return pictureCache.get(url)!;
};

/** the picture blocks, in design px, in the order they're drawn: their placeholder colour, and the
 * picture in each (as a data: URL), if there is one */
async function readImages(art: HTMLElement, f: ReturnType<typeof frame>) {
  type R = { x: number; y: number; w: number; h: number };
  const out: { full: R; clip: R; fill: string; href: string | null; dim: number }[] = [];
  for (const el of art.querySelectorAll<HTMLElement>('.image-block')) {
    if (!shown(el)) continue;
    const r = el.getBoundingClientRect();
    const a = f.toDesign(r.left, r.top);
    const b = f.toDesign(r.right, r.bottom);
    const full = { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
    // a picture being uncovered (an animation's frame): only the part the mask has opened, out of its
    // bottom-left corner; and only what's on the page (a picture bleeds off it, it doesn't hang past it)
    const m = el.dataset.mask === undefined ? 1 : Math.min(Math.max(parseFloat(el.dataset.mask), 0), 1);
    if (m <= 0) continue;
    const x0 = Math.max(full.x, 0);
    const y0 = Math.max(full.y + full.h * (1 - m), 0);
    const x1 = Math.min(full.x + full.w * m, f.w);
    const y1 = Math.min(full.y + full.h, f.h);
    if (x1 <= x0 || y1 <= y0) continue;
    const img = el.querySelector('img');
    const href = img?.src ? await pictureData(img.src) : null;
    // its overlay, darkening it
    const dimEl = el.querySelector<HTMLElement>('.image-dim');
    const dim = dimEl ? parseFloat(dimEl.dataset.dim ?? '0') || 0 : 0;
    out.push({ full, clip: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, fill: getComputedStyle(el).backgroundColor, href, dim });
  }
  return out;
}

/** a glyph to outline: the character as shown, where its box starts, its baseline, size and weight */
interface Glyph {
  ch: string;
  x: number;
  baseline: number;
  size: number;
  weight: number;
  fill: string;
  /** a line of a block an animation is bringing in: its mask, and how far it's faded in */
  clip?: { x: number; y: number; w: number; h: number };
  opacity?: number;
}

/** every character of type on the canvas, at the place the browser set it */
function readGlyphs(art: HTMLElement, f: ReturnType<typeof frame>) {
  const out: Glyph[] = [];
  const walker = document.createTreeWalker(art, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const el = node.parentElement;
    if (!el || !shown(el) || el.closest('.canvas-grid, .box-panel, .add-text')) continue;
    // a line of a block an animation is bringing in: only what shows of it in its mask, as faded as it is
    const mask = el.closest<HTMLElement>('.ln');
    let clip: Glyph['clip'];
    let opacity: number | undefined;
    if (mask) {
      const br = mask.getBoundingClientRect();
      const a = f.toDesign(br.left, br.top);
      const b = f.toDesign(br.right, br.bottom);
      clip = { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
      opacity = parseFloat(getComputedStyle(el).opacity);
    }
    const cs = getComputedStyle(el);
    const size = parseFloat(cs.fontSize);
    const weight = parseInt(cs.fontWeight, 10) || 400;
    const upper = cs.textTransform === 'uppercase';
    // a hyphenated block: where the browser broke a word across lines, it drew a hyphen that isn't in
    // the text, so one is added at the end of the line, as shown
    const hyphenated = cs.hyphens === 'auto' || cs.getPropertyValue('-webkit-hyphens') === 'auto';
    const text = node.data;
    let prev: { ch: string; right: number; top: number; baseline: number; h: number } | null = null;
    for (let i = 0; i < text.length; i++) {
      const raw = text[i];
      if (/\s/.test(raw)) {
        prev = null;
        continue;
      }
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const rects = range.getClientRects();
      if (!rects.length) continue;
      const r = rects[0];
      const top = f.toDesign(r.left, r.top);
      // the box is the font's ascent over its descent (930 : 230 of 1000), so its baseline sits that
      // share of the way down
      const h = r.height / f.scale;
      const baseline = top.y + (h * 930) / 1160;
      if (hyphenated && prev && /\p{L}/u.test(prev.ch) && /\p{L}/u.test(raw) && top.y > prev.top + prev.h / 2) {
        out.push({ ch: '-', x: prev.right, baseline: prev.baseline, size, weight, fill: cs.color, clip, opacity });
      }
      out.push({ ch: upper ? raw.toUpperCase() : raw, x: top.x, baseline, size, weight, fill: cs.color, clip, opacity });
      prev = { ch: raw, right: f.toDesign(r.right, r.top).x, top: top.y, baseline, h };
    }
  }
  return out;
}

// ---------------------------------------------------------------------------- the SVG

/** the canvas as an SVG document: paper (unless it's to be transparent), lines, and the type as outlines */
export async function canvasSvg(art: HTMLElement, transparent = false) {
  const f = frame(art);
  const lines = readLines(art, f);
  const glyphs = readGlyphs(art, f);
  const images = await readImages(art, f);

  const parts: string[] = [];
  if (!transparent) parts.push(`<rect width="${f.w}" height="${f.h}" fill="${PAPER}"/>`);
  const r = (n: number) => Math.round(n * 100) / 100;
  images.forEach((i, n) => {
    const box = (q: { x: number; y: number; w: number; h: number }) =>
      `x="${r(q.x)}" y="${r(q.y)}" width="${r(q.w)}" height="${r(q.h)}"`;
    // its overlay over it, where it shows
    const dim = i.dim > 0 ? `<rect ${box(i.clip)} fill="#000000" fill-opacity="${r(i.dim)}"/>` : '';
    if (!i.href) {
      parts.push(`<rect ${box(i.clip)} fill="${i.fill}"/>` + dim);
      return;
    }
    // the picture at its block's full size, scaled to cover it and centred, as on the page; clipped to
    // what of it shows (the page, and an animation's mask)
    parts.push(
      `<clipPath id="pic${n}"><rect ${box(i.clip)}/></clipPath>` +
        `<image ${box(i.full)} href="${i.href}" preserveAspectRatio="xMidYMid slice" clip-path="url(#pic${n})"/>` +
        dim,
    );
  });
  for (const l of lines) {
    if (!(l.opacity > 0)) continue;
    const op = l.opacity < 1 ? ` stroke-opacity="${l.opacity}"` : '';
    parts.push(
      `<line x1="${l.x1}" y1="${l.y1}" x2="${l.x2}" y2="${l.y2}" stroke="${l.stroke}" stroke-width="${l.width}"${op} stroke-linecap="butt"/>`,
    );
  }
  // the type, one path per fill colour (and per mask, for blocks an animation is bringing in)
  const groups = new Map<string, { fill: string; clip?: Glyph['clip']; opacity?: number; ds: string[] }>();
  for (const g of glyphs) {
    const font = await fontFor(g.weight);
    const d = font.charToGlyph(g.ch).getPath(g.x, g.baseline, g.size).toPathData(3);
    if (!d) continue;
    const key = g.clip ? `${g.fill}|${g.clip.x},${g.clip.y},${g.clip.w},${g.clip.h}|${g.opacity}` : g.fill;
    if (!groups.has(key)) groups.set(key, { fill: g.fill, clip: g.clip, opacity: g.opacity, ds: [] });
    groups.get(key)!.ds.push(d);
  }
  let n = 0;
  for (const { fill, clip, opacity, ds } of groups.values()) {
    if (!clip) {
      parts.push(`<path fill="${fill}" d="${ds.join('')}"/>`);
      continue;
    }
    const id = `type${n++}`;
    parts.push(
      `<clipPath id="${id}"><rect x="${r(clip.x)}" y="${r(clip.y)}" width="${r(clip.w)}" height="${r(clip.h)}"/></clipPath>` +
        `<path fill="${fill}"${opacity !== undefined && opacity < 1 ? ` fill-opacity="${r(opacity)}"` : ''} d="${ds.join('')}" clip-path="url(#${id})"/>`,
    );
  }

  const svg =
    `<svg xmlns="${SVG_NS}" width="${f.w}" height="${f.h}" viewBox="0 0 ${f.w} ${f.h}">` + parts.join('') + `</svg>`;
  return { svg, w: f.w, h: f.h };
}

// ---------------------------------------------------------------------------- the formats

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** an SVG drawn onto a canvas, filling it (or into `at`, on its `background`), on the paper; with
 * `transparent`, on nothing at all */
export async function drawSvg(
  svg: string,
  canvas: HTMLCanvasElement | OffscreenCanvas,
  at?: { x: number; y: number; w: number; h: number; background: string },
  transparent = false,
) {
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    img.src = url;
    await img.decode();
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    const r = at ?? { x: 0, y: 0, w: canvas.width, h: canvas.height, background: PAPER };
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!transparent) {
      ctx.fillStyle = r.background;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = PAPER;
      ctx.fillRect(r.x, r.y, r.w, r.h);
    }
    ctx.drawImage(img, r.x, r.y, r.w, r.h);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function raster(svg: string, w: number, h: number, scale: number, type: 'image/png' | 'image/jpeg', transparent = false) {
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d')!;
    if (!transparent) {
      ctx.fillStyle = PAPER;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((done, fail) =>
      canvas.toBlob((b) => (b ? done(b) : fail(new Error('Could not encode the image'))), type, 0.95),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function pdf(svg: string, w: number, h: number) {
  const [{ jsPDF }, { svg2pdf }] = await Promise.all([import('jspdf'), import('svg2pdf.js')]);
  // px as CSS has them: 96 an inch, so a 1280 px canvas is a 960 pt page and Letter at 816 px is 8.5 in
  const doc = new jsPDF({ unit: 'px', format: [w, h], orientation: w > h ? 'landscape' : 'portrait', hotfixes: ['px_scaling'] });
  const el = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement as unknown as Element;
  await svg2pdf(el, doc, { x: 0, y: 0, width: w, height: h });
  return doc.output('blob');
}

/** export the canvas in `format`; `scale` sizes PNG and JPEG; `transparent` leaves a PNG's paper out */
export async function exportCanvas(art: HTMLElement, format: ExportFormat, scale: number, baseName: string, transparent = false) {
  await document.fonts.ready;
  const clear = transparent && format === 'png';
  const { svg, w, h } = await canvasSvg(art, clear);
  const name = `${baseName}-${Math.round(w)}x${Math.round(h)}`;
  if (format === 'svg') download(new Blob([svg], { type: 'image/svg+xml' }), `${name}.svg`);
  else if (format === 'pdf') download(await pdf(svg, w, h), `${name}.pdf`);
  else {
    const type = format === 'png' ? 'image/png' : 'image/jpeg';
    download(await raster(svg, w, h, scale, type, clear), `${name}${clear ? '-transparent' : ''}@${scale}x.${format === 'png' ? 'png' : 'jpg'}`);
  }
}
