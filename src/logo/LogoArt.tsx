import { useEffect, useRef, useState } from 'react';
import { AddBlock, BoxPanel, FramePanel, ImagePanel } from './BoxControls';
import { ContextMenu } from './ContextMenu';
import type { Pose } from '../studio/animation';
import { alignY, guidesFor, type EdgeY, type Guide } from './guides';
import { pageScale, pointerDrag } from '../canvas/pointerDrag';
import { choosePicture, ImageBlocks, ImageHandles, moved } from './ImageBlocks';
import { firstPicture, putPicture } from './imageStore';
import { BackgroundIcon, ImageIcon, TextIcon } from '../panel/icons';
import {
  LINE_FLAT,
  compactMonogram,
  defaultFrame,
  grid,
  imageRect,
  layoutLogo,
  LINE_FRAME,
  lineSegments,
  newImage,
  newText,
  PLACEHOLDER_TEXT,
  SLOTS,
  snapY,
  textPlace,
  type Box,
  type FreeText,
  type LogoLayout,
  type ImageBlock,
  type Rect,
  type Size,
  type Slot,
  type TextBoxIn,
} from './layout';
import { TextBox } from './TextBox';
import './LogoArt.css';

/** the two text styles of the web-1 page, named in the panel: Display ('statement'), Medium in
 * capitals (the logo, the hero's statement, labels, the nav); Text ('body'), Regular in sentence case
 * (running copy). The same size; only the weight, case, spacing and leading differ */
export type TextStyle = 'statement' | 'body';

/** a block at one of the line's ends, as the studio keeps it */
export interface TextSlot {
  on: boolean;
  text: string;
  /** missing in blocks saved before there was a choice: Display */
  style?: TextStyle;
  /** its type size in design px; missing: the studio's 17 */
  size?: number;
  /** its width in columns, once its handle has set one; null fits it to its text */
  cols: number | null;
  /** long words broken across lines with a hyphen */
  hyphens?: boolean;
}

/** how a picture sits, in words: its columns, and where it bleeds */
function imageLabel(size: Size, img: ImageBlock) {
  if (img.background) return 'Background';
  const r = imageRect(size, img);
  const sides = [
    r.bleedL && 'left',
    r.bleedR && 'right',
    r.y <= 0 && 'top',
    r.y + r.h >= size.h && 'bottom',
  ].filter(Boolean) as string[];
  const cols = `${r.span} ${r.span === 1 ? 'column' : 'columns'}`;
  return sides.length ? `${cols} · bleeds ${sides.join(', ')}` : cols;
}

/** the one value a list holds, or null when they differ */
function same<T>(xs: T[]): T | null {
  return xs.every((x) => x === xs[0]) ? xs[0] : null;
}

/** the type size a block starts at, design px: the wordmark's */
export const TYPE_SIZE = 17;
export const TYPE_SIZE_MIN = 6;
export const TYPE_SIZE_MAX = 400;

/** the logo's text, as a block added as the logo starts */
export const LOGO_TEXT = 'Fejér\nAtelier';

interface LogoArtProps {
  size: Size;
  /** the block at the line's top end sits over the end, not beside it (the F/A monogram's F) */
  tipOver?: boolean;
  /** F/A only: how far from compact (0, F | A in the middle) to stretched (1, across the frame) */
  monogramStretch?: number;
  /** the text unseen but in its place (a keyframe at an animation's start, picked on the timeline) */
  textHidden?: boolean;
  blocks: Record<Slot, TextSlot>;
  onBlockChange: (slot: Slot, change: Partial<TextSlot>) => void;
  /** text placed freely on the page, from the right-click menu */
  texts: FreeText[];
  onTextsChange: (change: (texts: FreeText[]) => FreeText[]) => void;
  images: ImageBlock[];
  onImagesChange: (change: (images: ImageBlock[]) => ImageBlock[]) => void;
  /** the frame the line's layout keeps to; null: the page inside its margins */
  frame: ImageBlock | null;
  onFrameChange: (frame: ImageBlock | null) => void;
  /** while the animation shows an in-between: where things are on the way (and nothing can be edited) */
  pose?: Pose | null;
}

const isSlot = (k: string): k is Slot => k === 'tip' || k === 'foot';
const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/**
 * The page: pictures, the line and the text at its ends (the logo is one of them), and text placed
 * freely, in design px, laid out as the web-1 hero. Pictures and free text take their space first; the
 * line's layout keeps to its frame and to the space they leave. Click anything to select it; Shift
 * adds text blocks to a selection; right-click the page to add a picture or text.
 */
export function LogoArt({ size, blocks, onBlockChange, texts, onTextsChange, images, onImagesChange, frame, onFrameChange, pose = null, tipOver = false, monogramStretch, textHidden = false }: LogoArtProps) {
  // every text block's measured size, by key ('tip', 'foot', or a free block's id)
  const [sizes, setSizes] = useState<Record<string, Size>>({});
  const setters = useRef(new Map<string, (sz: Size) => void>());
  const onSize = (key: string) => {
    if (!setters.current.has(key))
      setters.current.set(key, (sz) => setSizes((ss) => (ss[key]?.w === sz.w && ss[key]?.h === sz.h ? ss : { ...ss, [key]: sz })));
    return setters.current.get(key)!;
  };
  // the text blocks picked by clicks (Shift adds), the last picked first; one just added, to edit
  const [selected, setSelected] = useState<string[]>([]);
  const [fresh, setFresh] = useState<string | null>(null);
  // the picture picked, the line's frame picked, and the right-click menu (screen and page)
  const [pickedImage, setPickedImage] = useState<string | null>(null);
  const [frameOn, setFrameOn] = useState(false);
  const [menu, setMenu] = useState<{ screen: { x: number; y: number }; page: { x: number; y: number } } | null>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  // the smart guides shown while something's dragged
  const [guides, setGuides] = useState<Guide[]>([]);
  const g = grid(size);

  // ---- text, at the line's ends and free
  const shownSlots = SLOTS.filter((s) => blocks[s].on);
  const keys: string[] = [...shownSlots, ...texts.map((t) => t.id)];
  const textOf = (k: string): TextSlot | FreeText | undefined => (isSlot(k) ? blocks[k] : texts.find((t) => t.id === k));
  const changeText = (k: string, change: Partial<TextSlot>) => {
    if (isSlot(k)) onBlockChange(k, change);
    else if (change.on === false) onTextsChange((ts) => ts.filter((t) => t.id !== k));
    else {
      const { on: _on, ...rest } = change;
      onTextsChange((ts) => ts.map((t) => (t.id === k ? { ...t, ...rest } : t)));
    }
  };

  // ---- what takes its space first: pictures and free text; then the line's layout in its frame
  // where a picture or a free block is: its own place, or on an animation's way between two
  const rectOf = (i: ImageBlock) => pose?.imageRects[i.id] ?? imageRect(size, i);
  const placeOf = (t: FreeText) => {
    const p = textPlace(size, t);
    const q = pose?.textPos[t.id];
    return q ? { ...p, x: q.x, y: q.y } : p;
  };
  // free text the line keeps clear of: what's seen (hidden text, at an animation's start, isn't there yet)
  const seenTexts = texts.filter((t) => (pose ? pose.alpha[t.id] !== 0 : !textHidden));
  const freeRects: Rect[] = seenTexts.map((t) => {
    const p = placeOf(t);
    return { x: p.x, y: p.y, w: sizes[t.id]?.w ?? 0, h: sizes[t.id]?.h ?? 0 };
  });
  const lineFrame = frame ?? defaultFrame(size);
  const frameRect = pose?.frameRect ?? imageRect(size, lineFrame);
  const ins: Partial<Record<Slot, TextBoxIn>> = {};
  // (the blocks at the line's ends, as laid out: hidden ones, on a keyframe picked on the timeline,
  // leave the line its whole frame)
  if (pose || !textHidden) for (const s of shownSlots) ins[s] = { w: sizes[s]?.w ?? 0, h: sizes[s]?.h ?? 0 };
  // a background is behind everything: the line and the type go over it
  const blocksOn = images.filter((i) => !i.background);
  // in an animation, the line laid out as each keyframe has its ends, and eased from one to the other,
  // so it moves over as a block at an end comes in or goes out
  function easedLayout() {
    const { a, b, k } = pose!.ends;
    const only = (ss: Slot[]) => Object.fromEntries(ss.filter((s) => ins[s]).map((s) => [s, ins[s]])) as Partial<Record<Slot, TextBoxIn>>;
    const la = layoutLogo(size, only(a), taken, frameRect, tipOver);
    const lb = layoutLogo(size, only(b), taken, frameRect, tipOver);
    const mix = (p: { x: number; y: number }, q: { x: number; y: number }) => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k });
    const line = { from: mix(la.line.from, lb.line.from), to: mix(la.line.to, lb.line.to) };
    // a block at both ends keeps to its end of the line as the line moves (the tip's at its top, the
    // foot's at its foot), so the line never runs into it; one coming in or going out stays where it is
    // to be, rising in (or out) in place, as web-1's text does
    const boxes: Partial<Record<Slot, Box>> = {};
    for (const s of shownSlots) {
      const end = (l: LogoLayout) => (s === 'tip' ? l.line.to : l.line.from);
      const off = (l: LogoLayout) => {
        const b = l.boxes[s]!;
        return { x: b.x - end(l).x, y: b.y - end(l).y };
      };
      const ba = la.boxes[s];
      const bb = lb.boxes[s];
      if (!ba || !bb) {
        const only = ba ?? bb;
        if (only) boxes[s] = only;
        continue;
      }
      const o = mix(off(la), off(lb));
      const e = s === 'tip' ? line.to : line.from;
      boxes[s] = { x: e.x + o.x, y: e.y + o.y, w: bb.w };
    }
    return { boxes, line };
  }
  const taken = [...blocksOn.map(rectOf), ...freeRects];
  let at = pose ? easedLayout() : layoutLogo(size, ins, taken, frameRect, tipOver);
  // F/A compact (or on its way between compact and stretched): eased toward F | A in the middle
  if (monogramStretch !== undefined && monogramStretch < 1 && ins.tip && ins.foot && at.boxes.tip && at.boxes.foot) {
    const c = compactMonogram(frameRect, ins.tip, ins.foot);
    const k = monogramStretch;
    const mixP = (p: { x: number; y: number }, q: { x: number; y: number }) => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k });
    at = {
      boxes: {
        tip: { ...mixP(c.boxes.tip!, at.boxes.tip), w: at.boxes.tip.w },
        foot: { ...mixP(c.boxes.foot!, at.boxes.foot), w: at.boxes.foot.w },
      },
      line: { from: mixP(c.line.from, at.line.from), to: mixP(c.line.to, at.line.to) },
    };
  }
  // and the line breaks around anything it would still cross. The line is always a diagonal: laid out
  // within LINE_FLAT of flat or of upright (a page too wide or too tall for its ends), it's left out
  const lean = (Math.atan2(Math.abs(at.line.to.y - at.line.from.y), Math.abs(at.line.to.x - at.line.from.x)) * 180) / Math.PI;
  const diagonal = lean >= LINE_FLAT && lean <= 90 - LINE_FLAT;
  const segments = diagonal ? lineSegments(at.line, taken, pose?.lineDrawn ?? 1) : [];

  // ---- smart guides: everything on the page but what's moving, to line it up with
  const targets = (skip: string) => [
    ...blocksOn.filter((i) => i.id !== skip).map((i) => imageRect(size, i)),
    ...texts
      .filter((t) => t.id !== skip)
      .map((t) => {
        const p = textPlace(size, t);
        return { x: p.x, y: p.y, w: sizes[t.id]?.w ?? 0, h: sizes[t.id]?.h ?? 0 };
      }),
    ...shownSlots
      .filter((s) => s !== skip && at.boxes[s])
      .map((s) => ({ x: at.boxes[s]!.x, y: at.boxes[s]!.y, w: sizes[s]?.w ?? 0, h: sizes[s]?.h ?? 0 })),
  ];
  /** how near (design px) a side must come to a guide to be drawn to it: 6 px on screen */
  const pull = () => 6 / pageScale(layerRef.current ?? document.body);
  /** a picture changed by a drag, its free sides drawn to the nearest guide, and the guides it makes */
  const guidedImage = (id: string, next: ImageBlock, align: EdgeY[] = []) => {
    const others = targets(id);
    const dy = align.length ? alignY(imageRect(size, next), others, size, align, pull()) : 0;
    let out = next;
    if (dy !== 0) {
      const moveBoth = align.includes('top') && align.includes('bottom');
      const top = align.includes('top') || moveBoth ? next.top + dy : next.top;
      const bottom = align.includes('bottom') || moveBoth ? next.bottom + dy : next.bottom;
      if (top >= 0 && bottom <= size.h && bottom - top >= 10) out = { ...next, top, bottom };
    }
    setGuides(guidesFor(imageRect(size, out), others, size));
    changeImage(id, out);
  };

  const picked = selected.filter((k) => keys.includes(k));
  const primary = picked[0] ?? null;
  const select = (k: string, add: boolean) => {
    setPickedImage(null);
    setFrameOn(false);
    setSelected((sel) => {
      if (!add) return sel.includes(k) && sel.length > 1 ? [k, ...sel.filter((x) => x !== k)] : [k];
      // Shift-clicking a selected block takes it out; any other joins, and the panel moves to it
      return sel.includes(k) ? sel.filter((x) => x !== k) : [k, ...sel];
    });
  };
  const changeAll = (change: Partial<TextSlot>) => picked.forEach((k) => changeText(k, change));
  const removeAll = () => {
    changeAll({ on: false });
    setSelected([]);
  };
  const addAtEnd = (s: Slot, text: string) => {
    onBlockChange(s, { on: true, text, cols: null, style: 'statement', size: TYPE_SIZE });
    setSelected([s]);
    // a text block goes straight into editing, its placeholder selected so typing replaces it; the
    // logo arrives already written
    setFresh(text === LOGO_TEXT ? null : s);
  };

  // ---- pictures
  const image = images.find((i) => i.id === pickedImage) ?? null;
  const changeImage = (id: string, next: ImageBlock) => onImagesChange((is) => is.map((i) => (i.id === id ? next : i)));
  const removeImage = (id: string) => {
    onImagesChange((is) => is.filter((i) => i.id !== id));
    setPickedImage(null);
  };
  const fillImage = (id: string, file: File) => {
    putPicture(file)
      .then((src) => onImagesChange((is) => is.map((i) => (i.id === id ? { ...i, src } : i))))
      .catch((e) => {
        console.error(e);
        window.alert('That picture could not be read.');
      });
  };
  // one picture at a time is the background; another made one goes back to being a block
  const setBackground = (id: string, on: boolean) =>
    onImagesChange((is) => is.map((i) => (i.id === id ? { ...i, background: on } : on && i.background ? { ...i, background: false } : i)));
  const pickImage = (id: string) => {
    setPickedImage(id);
    setSelected([]);
    setFrameOn(false);
  };

  // a right-click on the page opens the menu for adding things to it
  useEffect(() => {
    const art = layerRef.current?.closest('.art') as HTMLElement | null;
    if (!art) return;
    const open = (e: MouseEvent) => {
      if ((e.target as Element).closest('.add-text')) return;
      e.preventDefault();
      const r = art.getBoundingClientRect();
      const s = r.width / art.offsetWidth || 1;
      setMenu({ screen: { x: e.clientX, y: e.clientY }, page: { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s } });
    };
    art.addEventListener('contextmenu', open);
    return () => art.removeEventListener('contextmenu', open);
  }, []);

  // a selected picture: a click elsewhere lets go, Escape too, Delete removes it, and a picture pasted
  // from the clipboard fills it
  useEffect(() => {
    if (!image) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.image-block, .image-frame, .image-panel')) setPickedImage(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      if (e.key === 'Escape') setPickedImage(null);
      else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        removeImage(image.id);
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      if (isTyping(e.target)) return;
      const file = firstPicture(e.clipboardData?.files);
      if (!file) return;
      e.preventDefault();
      fillImage(image.id, file);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('paste', onPaste);
    };
  });

  // the line's frame, selected: a click elsewhere lets go, Escape too
  useEffect(() => {
    if (!frameOn) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.line-hit, .image-frame, .frame-panel')) setFrameOn(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFrameOn(false);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  });

  // selected text: a click anywhere but a block or its panel lets go; Escape too, and Delete removes them
  useEffect(() => {
    if (!primary) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.text-box, .box-panel')) setSelected([]);
    };
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      if (e.key === 'Escape') setSelected([]);
      else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        removeAll();
      }
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  });

  // one text block, at a line end or free
  const textBox = (k: string) => {
    const t = textOf(k)!;
    const free = !isSlot(k) ? (t as FreeText) : null;
    const place = free ? placeOf(free) : null;
    const box = free ? { x: place!.x, y: place!.y, w: 0 } : at.boxes[k as Slot];
    return (
      <TextBox
        key={k}
        box={box}
        width={t.cols === null ? null : g.span(g.clamp(t.cols))}
        // fitting its text, it can grow to the page's right margin
        maxWidth={free ? size.w - 20 - place!.x : g.span(g.n)}
        text={t.text}
        textStyle={t.style ?? 'statement'}
        textSize={pose?.textSize[k] ?? t.size ?? TYPE_SIZE}
        opacity={pose ? (pose.alpha[k] ?? 1) : textHidden ? 0 : 1}
        rise={pose?.rise[k] ?? null}
        hyphens={!!t.hyphens}
        onText={(text) => {
          changeText(k, { text });
          setFresh(null);
        }}
        // each side to the nearest column edge: a free block's either side, a line-end block's free side
        // (its width); the side a line-end block hangs from moves the line's frame instead
        onEdge={(side, x) => {
          const w = sizes[k]?.w ?? 0;
          if (free) {
            const right = place!.col + (t.cols ?? g.colsFromLeft(place!.x + w) - place!.col + 1) - 1;
            if (side === 'right') {
              changeText(k, { cols: Math.min(Math.max(g.colsFromLeft(x) - place!.col + 1, 1), g.n - place!.col + 1) });
            } else {
              const col = Math.min(Math.max(g.n + 1 - g.colsFromRight(x), 1), right);
              onTextsChange((ts) => ts.map((f) => (f.id === k ? { ...f, col, cols: right - col + 1 } : f)));
            }
          } else if (k === 'tip') {
            // its width: from the column its right side is on, back to the one nearest the pointer
            const end = g.colsFromLeft((at.boxes.tip?.x ?? 0) + w);
            if (side === 'left') changeText(k, { cols: Math.min(Math.max(end - (g.n + 1 - g.colsFromRight(x)) + 1, 1), end) });
            else {
              // the frame's right side, to the nearest column's right edge
              const end = Math.min(Math.max(g.colsFromLeft(x), lineFrame.col), g.n);
              onFrameChange({ ...lineFrame, span: end - lineFrame.col + 1, bleedR: false });
            }
          } else {
            // its width: from the column its left side is on, out to the one nearest the pointer
            const start = g.n + 1 - g.colsFromRight(at.boxes.foot?.x ?? 0);
            if (side === 'right') changeText(k, { cols: Math.min(Math.max(g.colsFromLeft(x) - start + 1, 1), g.n - start + 1) });
            else {
              // the frame's left side, to the nearest column's left edge
              const end = lineFrame.col + lineFrame.span - 1;
              const col = Math.min(Math.max(g.n + 1 - g.colsFromRight(x), 1), end);
              onFrameChange({ ...lineFrame, col, span: end - col + 1, bleedL: false });
            }
          }
        }}
        onSize={onSize(k)}
        slot={k}
        selected={picked.includes(k)}
        primary={primary === k}
        onSelect={(add) => select(k, add)}
        onFit={() => changeText(k, { cols: null })}
        editNow={fresh === k}
        // dragged: a free block moves (its left side to the nearest column, its top free, held at the
        // margins); with Option, a copy of it moves instead, and a block at a line end, which can't
        // move, gives a free copy of itself to drag
        onDragStart={(copy) => {
          if (!free && !copy) return null;
          const from = free ? place! : { x: box?.x ?? 0, y: box?.y ?? 0 };
          let id = k;
          if (copy) {
            id = crypto.randomUUID();
            const pitch = g.col + 10;
            const col = Math.min(Math.max(Math.round((from.x - 20) / pitch) + 1, 1), g.n);
            const dup: FreeText = {
              id,
              col,
              top: from.y,
              text: t.text,
              style: t.style,
              size: t.size,
              cols: t.cols,
              hyphens: t.hyphens,
            };
            onTextsChange((ts) => [...ts, dup]);
            setSelected([id]);
          }
          const w = sizes[k]?.w ?? 0;
          const h = sizes[k]?.h ?? 0;
          return (d) => {
            const pitch = g.col + 10;
            const col = Math.min(Math.max(Math.round((from.x + d.x - 20) / pitch) + 1, 1), g.n);
            // its top, middle or bottom drawn to the nearest guide, else held at the margins
            const others = targets(id).concat(id === k ? [] : [{ x: from.x, y: from.y, w, h }]);
            let top = from.y + d.y;
            const r = { x: g.left(col), y: top, w, h };
            const dy = alignY(r, others, size, ['top', 'middle', 'bottom'], pull());
            top = dy !== 0 ? top + dy : snapY(size, top);
            setGuides(guidesFor({ ...r, y: top }, others, size));
            onTextsChange((ts) => ts.map((x) => (x.id === id ? { ...x, col, top: Math.round(top) } : x)));
          };
        }}
        onDragEnd={() => setGuides([])}
      />
    );
  };

  const primaryText = primary ? textOf(primary) : undefined;
  return (
    <>
      {/* the pictures, under the line and the type */}
      <div ref={layerRef} className="image-layer">
        <ImageBlocks
          size={size}
          images={images}
          selected={image?.id ?? null}
          onSelect={pickImage}
          onChange={guidedImage}
          onDragEnd={() => setGuides([])}
          onPicture={fillImage}
          rectFor={pose ? rectOf : undefined}
          maskFor={pose ? (i) => pose.mask[i.id] ?? 1 : undefined}
          dimFor={pose ? (i) => pose.dim[i.id] ?? i.dim ?? 0 : undefined}
          onDuplicate={(img) => {
            const id = crypto.randomUUID();
            onImagesChange((is) => [...is, { ...img, id }]);
            pickImage(id);
            return id;
          }}
        />
      </div>
      <svg className="logo-line" width={size.w} height={size.h} aria-hidden="true">
        {segments.map((seg, i) => (
          <line key={i} x1={seg.from.x} y1={seg.from.y} x2={seg.to.x} y2={seg.to.y} />
        ))}
        {/* a wider, invisible line over it: press the line to pick up its layout, drag it to move it */}
        <line
          className="line-hit"
          x1={at.line.from.x}
          y1={at.line.from.y}
          x2={at.line.to.x}
          y2={at.line.to.y}
          onPointerDown={(down) => {
            if (down.button !== 0) return;
            setFrameOn(true);
            setSelected([]);
            setPickedImage(null);
            const from = lineFrame;
            const scale = pageScale(down.currentTarget as Element);
            pointerDrag(down, { threshold: 3, onMove: (d) => onFrameChange(moved(size, from, { x: d.x / scale, y: d.y / scale })) });
          }}
        />
      </svg>
      {keys.map(textBox)}
      {!pose && primary && primaryText && (
        <BoxPanel
          slot={primary as Slot}
          slots={picked as Slot[]}
          cols={picked.length > 1 ? null : primaryText.cols === null ? null : g.clamp(primaryText.cols)}
          // more than one: what they share, or nothing where they differ
          canFit={picked.some((k) => textOf(k)?.cols !== null)}
          onAuto={() => changeAll({ cols: null })}
          textStyle={same(picked.map((k) => textOf(k)?.style ?? 'statement'))}
          onTextStyle={(style) => changeAll({ style })}
          textSize={primaryText.size ?? TYPE_SIZE}
          sizeMixed={same(picked.map((k) => textOf(k)?.size ?? TYPE_SIZE)) === null}
          onTextSize={(sz) => changeAll({ size: sz })}
          hyphens={picked.every((k) => !!textOf(k)?.hyphens)}
          onHyphens={(on) => changeAll({ hyphens: on })}
          onRemove={removeAll}
        />
      )}
      {/* the selected picture's handles, over the type and the line so each can be reached */}
      {!pose && image && !image.background && (
        <ImageHandles
          size={size}
          image={image}
          others={blocksOn.filter((i) => i.id !== image.id)}
          onChange={(next, align) => guidedImage(image.id, next, align)}
          onDragEnd={() => setGuides([])}
        />
      )}
      {!pose && image && (
        <ImagePanel
          id={image.id}
          label={imageLabel(size, image)}
          hasPicture={!!image.src}
          background={!!image.background}
          dim={image.dim ?? 0}
          onDim={(dim) => changeImage(image.id, { ...image, dim })}
          onBackground={(on) => setBackground(image.id, on)}
          onChoose={() => choosePicture((file) => fillImage(image.id, file))}
          onClear={() => changeImage(image.id, { ...image, src: undefined })}
          onRemove={() => removeImage(image.id)}
        />
      )}
      {/* the smart guides, while something's dragged */}
      {guides.length > 0 && (
        <svg className="smart-guides" width={size.w} height={size.h} aria-hidden="true">
          {guides.map((gd, i) => (
            <line key={i} x1={gd.x1} y1={gd.y1} x2={gd.x2} y2={gd.y2} />
          ))}
        </svg>
      )}
      {/* the line's frame, picked: its outline and handles, and a panel to put it back */}
      {frameOn && (
        <div className="line-frame-outline" style={{ transform: `translate(${frameRect.x}px, ${frameRect.y}px)`, width: frameRect.w, height: frameRect.h }} />
      )}
      {frameOn && <ImageHandles size={size} image={lineFrame} onChange={(next) => onFrameChange({ ...next, id: LINE_FRAME })} />}
      {frameOn && (
        <FramePanel
          label={`Line · ${imageLabel(size, lineFrame)}`}
          canReset={frame !== null}
          onReset={() => onFrameChange(null)}
        />
      )}
      {menu && (
        <ContextMenu
          at={menu.screen}
          onClose={() => setMenu(null)}
          items={[
            {
              label: 'Image',
              icon: <ImageIcon />,
              onSelect: () => {
                const img = newImage(size, menu.page, crypto.randomUUID());
                onImagesChange((is) => [...is, img]);
                pickImage(img.id);
              },
            },
            {
              label: 'Background',
              icon: <BackgroundIcon />,
              // a picture filling the page, behind everything: chosen straight away
              onSelect: () => {
                const img = { ...newImage(size, menu.page, crypto.randomUUID()), background: true };
                onImagesChange((is) => [...is.map((i) => (i.background ? { ...i, background: false } : i)), img]);
                pickImage(img.id);
                choosePicture((file) => fillImage(img.id, file));
              },
            },
            {
              label: 'Text',
              icon: <TextIcon />,
              onSelect: () => {
                const t = newText(size, menu.page, crypto.randomUUID());
                onTextsChange((ts) => [...ts, t]);
                setSelected([t.id]);
                setPickedImage(null);
                setFrameOn(false);
                setFresh(t.id);
              },
            },
          ]}
        />
      )}
      {!pose && SLOTS.filter((s) => !blocks[s].on).map((s) => (
        <AddBlock
          key={s}
          slot={s}
          at={s === 'tip' ? at.line.to : at.line.from}
          onAddText={() => addAtEnd(s, PLACEHOLDER_TEXT)}
          onAddLogo={() => addAtEnd(s, LOGO_TEXT)}
        />
      ))}
    </>
  );
}
