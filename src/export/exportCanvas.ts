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

/** the lines drawn on the canvas, in design px, with their colour and width */
function readLines(art: HTMLElement) {
  const out: { x1: number; y1: number; x2: number; y2: number; stroke: string; width: number; opacity: number }[] = [];
  for (const line of art.querySelectorAll<SVGLineElement>('svg line')) {
    const svg = line.ownerSVGElement;
    if (!svg || !shown(svg) || svg.closest('.canvas-grid')) continue;
    const cs = getComputedStyle(line);
    const n = (a: string) => parseFloat(line.getAttribute(a) ?? '0');
    out.push({ x1: n('x1'), y1: n('y1'), x2: n('x2'), y2: n('y2'), stroke: cs.stroke, width: parseFloat(cs.strokeWidth) || 1, opacity: parseFloat(cs.strokeOpacity) });
  }
  return out;
}

/** the pictures (light grey blocks for now), in design px, in the order they're drawn */
function readImages(art: HTMLElement, f: ReturnType<typeof frame>) {
  return [...art.querySelectorAll<HTMLElement>('.image-block')].filter(shown).map((el) => {
    const r = el.getBoundingClientRect();
    const a = f.toDesign(r.left, r.top);
    const b = f.toDesign(r.right, r.bottom);
    // only what's on the page: a picture bleeds off it, it doesn't hang past it
    const x0 = Math.max(a.x, 0);
    const y0 = Math.max(a.y, 0);
    return { x: x0, y: y0, w: Math.min(b.x, f.w) - x0, h: Math.min(b.y, f.h) - y0, fill: getComputedStyle(el).backgroundColor };
  });
}

/** a glyph to outline: the character as shown, where its box starts, its baseline, size and weight */
interface Glyph {
  ch: string;
  x: number;
  baseline: number;
  size: number;
  weight: number;
  fill: string;
}

/** every character of type on the canvas, at the place the browser set it */
function readGlyphs(art: HTMLElement, f: ReturnType<typeof frame>) {
  const out: Glyph[] = [];
  const walker = document.createTreeWalker(art, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const el = node.parentElement;
    if (!el || !shown(el) || el.closest('.canvas-grid, .box-panel, .add-text')) continue;
    const cs = getComputedStyle(el);
    const size = parseFloat(cs.fontSize);
    const weight = parseInt(cs.fontWeight, 10) || 400;
    const upper = cs.textTransform === 'uppercase';
    const text = node.data;
    for (let i = 0; i < text.length; i++) {
      const raw = text[i];
      if (/\s/.test(raw)) continue;
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const rects = range.getClientRects();
      if (!rects.length) continue;
      const r = rects[0];
      const top = f.toDesign(r.left, r.top);
      // the box is the font's ascent over its descent (930 : 230 of 1000), so its baseline sits that
      // share of the way down
      const h = r.height / f.scale;
      out.push({ ch: upper ? raw.toUpperCase() : raw, x: top.x, baseline: top.y + (h * 930) / 1160, size, weight, fill: cs.color });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------- the SVG

/** the canvas as an SVG document: paper, lines, and the type as outlines */
export async function canvasSvg(art: HTMLElement) {
  const f = frame(art);
  const lines = readLines(art);
  const glyphs = readGlyphs(art, f);
  const images = readImages(art, f);

  const parts: string[] = [];
  parts.push(`<rect width="${f.w}" height="${f.h}" fill="${PAPER}"/>`);
  const r = (n: number) => Math.round(n * 100) / 100;
  for (const i of images) parts.push(`<rect x="${r(i.x)}" y="${r(i.y)}" width="${r(i.w)}" height="${r(i.h)}" fill="${i.fill}"/>`);
  for (const l of lines) {
    if (!(l.opacity > 0)) continue;
    const op = l.opacity < 1 ? ` stroke-opacity="${l.opacity}"` : '';
    parts.push(
      `<line x1="${l.x1}" y1="${l.y1}" x2="${l.x2}" y2="${l.y2}" stroke="${l.stroke}" stroke-width="${l.width}"${op} stroke-linecap="butt"/>`,
    );
  }
  // the type, one path per fill colour and weight
  const groups = new Map<string, string[]>();
  for (const g of glyphs) {
    const font = await fontFor(g.weight);
    const d = font.charToGlyph(g.ch).getPath(g.x, g.baseline, g.size).toPathData(3);
    if (!d) continue;
    const key = g.fill;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(d);
  }
  for (const [fill, ds] of groups) parts.push(`<path fill="${fill}" d="${ds.join('')}"/>`);

  const svg =
    `<svg xmlns="${SVG_NS}" width="${f.w}" height="${f.h}" viewBox="0 0 ${f.w} ${f.h}">` + parts.join('') + `</svg>`;
  return { svg, w: f.w, h: f.h };
}

// ---------------------------------------------------------------------------- the formats

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function raster(svg: string, w: number, h: number, scale: number, type: 'image/png' | 'image/jpeg') {
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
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

/** export the canvas in `format`; `scale` sizes PNG and JPEG */
export async function exportCanvas(art: HTMLElement, format: ExportFormat, scale: number, baseName: string) {
  await document.fonts.ready;
  const { svg, w, h } = await canvasSvg(art);
  const name = `${baseName}-${Math.round(w)}x${Math.round(h)}`;
  if (format === 'svg') download(new Blob([svg], { type: 'image/svg+xml' }), `${name}.svg`);
  else if (format === 'pdf') download(await pdf(svg, w, h), `${name}.pdf`);
  else {
    const type = format === 'png' ? 'image/png' : 'image/jpeg';
    download(await raster(svg, w, h, scale, type), `${name}@${scale}x.${format === 'png' ? 'png' : 'jpg'}`);
  }
}
