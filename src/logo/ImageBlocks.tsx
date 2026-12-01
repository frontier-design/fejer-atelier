import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { EdgeY } from './guides';
import { pageScale, pointerDrag } from '../canvas/pointerDrag';
import { UploadIcon } from '../panel/icons';
import { firstPicture, usePictureUrl } from './imageStore';
import { GRID, grid, imageRect, leftStops, nearestStop, rightStops, snapY, type ImageBlock, type Rect, type Size } from './layout';

type Edge = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';
/** the four sides, and the four corners, which move a side and a top or bottom at once */
const EDGES: Edge[] = ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se'];

/** the placeholders' stone, a shade apart from one picture to the next, so pictures set flush against
 * each other can be told apart */
const SHADES = ['#d9d2c5', '#cbc3b4', '#e2dcd1', '#c2b9a8', '#d3cbbd'];

/** the smallest a picture gets, top to bottom, design px */
const MIN_H = 10;

/** follow a drag in the page's design px (the page is drawn scaled to fit the window) */
function drag(
  down: ReactPointerEvent<HTMLElement>,
  move: (d: { x: number; y: number }) => void,
  threshold = 0,
  onEnd?: (moved: boolean) => void,
) {
  if (down.button !== 0) return;
  const scale = pageScale(down.currentTarget);
  pointerDrag(down, { threshold, onEnd, onMove: (d) => move({ x: d.x / scale, y: d.y / scale }) });
}

/** a top and bottom moved together, held at a margin, the page's edge or another picture's edge when
 * either comes near one */
function slide(size: Size, top: number, h: number, also: number[]) {
  let t = Math.min(Math.max(top, 0), size.h - h);
  const st = snapY(size, t, also);
  const sb = snapY(size, t + h, also);
  if (st !== Math.round(t)) t = st;
  else if (sb !== Math.round(t + h)) t = sb - h;
  return { top: Math.round(t), bottom: Math.round(t + h) };
}

/**
 * Moving a picture: it keeps its width in columns, its first column the nearest to where it's been
 * dragged, never so far it would run off the grid. On an outer column it bleeds once its side is
 * dragged closer to the page's edge than to the margin. Up and down it slides freely, held at the
 * margins and the edges.
 */
/** the other pictures' tops and bottoms, for one to sit flush on */
const edgesY = (size: Size, others: ImageBlock[]) =>
  others.flatMap((o) => {
    const r = imageRect(size, o);
    return [r.y, r.y + r.h];
  });

export function moved(size: Size, img: ImageBlock, d: { x: number; y: number }, others: ImageBlock[] = []): ImageBlock {
  const g = grid(size);
  const r0 = imageRect(size, img);
  const pitch = g.col + GRID.gutter;
  const col = Math.min(Math.max(Math.round((g.left(r0.col) + d.x - GRID.margin) / pitch) + 1, 1), g.n - r0.span + 1);
  const left = r0.x + d.x;
  const right = r0.x + r0.w + d.x;
  return {
    ...img,
    col,
    span: r0.span,
    bleedL: col === 1 && left < GRID.margin / 2,
    bleedR: col + r0.span - 1 === g.n && right > size.w - GRID.margin / 2,
    ...slide(size, r0.y + d.y, r0.h, edgesY(size, others)),
  };
}

/**
 * Resizing a picture by a side or a corner: each side moved goes where it's been dragged (from where
 * it was, not where the pointer pressed, so nothing jumps), across to the nearest column edge or the
 * page's edge, up and down freely, held at the margins and the edges.
 */
export function resized(size: Size, img: ImageBlock, edge: Edge, d: { x: number; y: number }, others: ImageBlock[] = []): ImageBlock {
  const r0 = imageRect(size, img);
  const end = r0.col + r0.span - 1;
  const also = edgesY(size, others);
  // a side can go flush across the gutter only where another picture's side is there to meet it
  const sides = others.flatMap((o) => {
    const r = imageRect(size, o);
    return [r.x, r.x + r.w];
  });
  const meets = (st: { x: number; flush: boolean }) => !st.flush || sides.some((x) => Math.abs(x - st.x) < 0.5);
  let next: ImageBlock = { ...img, col: r0.col, span: r0.span, bleedL: r0.bleedL, bleedR: r0.bleedR, flushL: r0.flushL, flushR: r0.flushR };
  if (edge.includes('w')) {
    const stop = nearestStop(leftStops(size).filter((st) => st.col <= end && meets(st)), r0.x + d.x);
    next = { ...next, col: stop.col, span: end - stop.col + 1, bleedL: stop.bleed, flushL: stop.flush };
  } else if (edge.includes('e')) {
    const stop = nearestStop(rightStops(size).filter((st) => st.col >= r0.col && meets(st)), r0.x + r0.w + d.x);
    next = { ...next, span: stop.col - r0.col + 1, bleedR: stop.bleed, flushR: stop.flush };
  }
  if (edge.includes('n')) next = { ...next, top: Math.min(Math.max(snapY(size, r0.y + d.y, also), 0), r0.y + r0.h - MIN_H) };
  else if (edge.includes('s')) next = { ...next, bottom: Math.max(Math.min(snapY(size, r0.y + r0.h + d.y, also), size.h), r0.y + MIN_H) };
  return next;
}

interface ImageBlocksProps {
  size: Size;
  images: ImageBlock[];
  /** a picture changed by a drag; `align` names its sides free to be drawn to a smart guide */
  onChange: (id: string, image: ImageBlock, align?: EdgeY[]) => void;
  /** a drag let go: the guides go */
  onDragEnd: () => void;
  selected: string | null;
  onSelect: (id: string) => void;
  /** a picture chosen, pasted or dropped for a block */
  onPicture: (id: string, file: File) => void;
  /** Option-drag: a copy of the picture, to drag instead; returns the copy's id */
  onDuplicate: (img: ImageBlock) => string;
  /** while an animation shows an in-between: where each picture is on the way, and how far it's
   * uncovered (coming in or going out) */
  rectFor?: (img: ImageBlock) => Rect;
  maskFor?: (img: ImageBlock) => number;
  /** and how dark its overlay is on the way, 0–100 */
  dimFor?: (img: ImageBlock) => number;
}

/** the pictures on the page: press one to select it, drag it to move it. A background is drawn first,
 * behind the rest, and stays put */
export function ImageBlocks({ size, images, onChange, onDragEnd, selected, onSelect, onPicture, onDuplicate, rectFor, maskFor, dimFor }: ImageBlocksProps) {
  const shades = new Map(images.map((img, i) => [img.id, SHADES[i % SHADES.length]]));
  const drawn = [...images.filter((i) => i.background), ...images.filter((i) => !i.background)];
  return (
    <>
      {drawn.map((img) => (
        <Picture
          key={img.id}
          size={size}
          img={img}
          others={images.filter((o) => o.id !== img.id && !o.background)}
          shade={shades.get(img.id)!}
          rect={rectFor?.(img)}
          mask={maskFor?.(img) ?? 1}
          dim={dimFor?.(img) ?? img.dim ?? 0}
          selected={selected === img.id}
          onSelect={() => onSelect(img.id)}
          onChange={(id, next) => onChange(id, next, ['top', 'middle', 'bottom'])}
          onDragEnd={onDragEnd}
          onPicture={(file) => onPicture(img.id, file)}
          onDuplicate={() => onDuplicate(img)}
        />
      ))}
    </>
  );
}

/** opens the file picker for a picture */
export function choosePicture(onFile: (file: File) => void) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = () => {
    const file = firstPicture(input.files);
    if (file) onFile(file);
  };
  input.click();
}

/**
 * One picture block: the picture filling it (cropped to fit, as web-1's pictures), or until there is
 * one a stone placeholder with a button to choose one. A picture file dropped on it fills it too.
 */
function Picture({
  size,
  img,
  others,
  shade,
  rect,
  mask,
  dim,
  selected,
  onSelect,
  onChange,
  onDragEnd,
  onPicture,
  onDuplicate,
}: {
  size: Size;
  img: ImageBlock;
  others: ImageBlock[];
  shade: string;
  rect?: Rect;
  /** uncovered from the bottom-left corner, 0–1 (web-1's picture mask) */
  mask: number;
  /** its overlay's darkness, 0–100 % */
  dim: number;
  selected: boolean;
  onSelect: () => void;
  onChange: (id: string, next: ImageBlock) => void;
  onDragEnd: () => void;
  onPicture: (file: File) => void;
  onDuplicate: () => string;
}) {
  const r = rect ?? imageRect(size, img);
  const url = usePictureUrl(img.src);
  const dragDepth = useRef(0);
  // a press on the Add picture button that turned into a drag isn't a click on it
  const dragged = useRef(false);
  return (
    <div
      className={`image-block${selected ? ' is-selected' : ''}${url ? ' has-picture' : ''}${img.background ? ' is-background' : ''}`}
      data-image={img.id}
      // coming in or going out: web-1's mask, open from the bottom-left corner as far as `mask`
      data-mask={mask < 1 ? mask : undefined}
      style={{
        transform: `translate(${r.x}px, ${r.y}px)`,
        width: r.w,
        height: r.h,
        background: shade,
        clipPath: mask < 1 ? `inset(${(1 - mask) * 100}% ${(1 - mask) * 100}% 0 0)` : undefined,
      }}
      onPointerDown={(down) => {
        // anywhere on it, the Add picture button included, a press selects it and a drag moves it
        onSelect();
        // a background fills the page: there's nowhere to move it
        if (img.background) return;
        // with Option, the drag leaves the picture where it is and moves a copy, made once it moves
        const copy = down.altKey;
        let target: string | null = copy ? null : img.id;
        drag(
          down,
          (d) => {
            if (target === null) target = onDuplicate();
            onChange(target, { ...moved(size, img, d, copy ? [...others, img] : others), id: target });
          },
          3,
          (didMove) => {
            dragged.current = didMove;
            onDragEnd();
          },
        );
      }}
      onDragEnter={(e) => {
        dragDepth.current++;
        e.currentTarget.classList.add('is-dropping');
      }}
      onDragLeave={(e) => {
        if (--dragDepth.current <= 0) e.currentTarget.classList.remove('is-dropping');
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        dragDepth.current = 0;
        e.currentTarget.classList.remove('is-dropping');
        const file = firstPicture(e.dataTransfer.files);
        if (file) onPicture(file);
      }}
    >
      {url && <img src={url} alt="" draggable={false} />}
      {/* the overlay darkening it, read by the export too */}
      {dim > 0 && <div className="image-dim" data-dim={dim / 100} style={{ opacity: dim / 100 }} />}
      {!url && (
        <button
          type="button"
          className="image-upload"
          onClick={() => {
            if (dragged.current) {
              dragged.current = false;
              return;
            }
            onSelect();
            choosePicture(onPicture);
          }}
        >
          <UploadIcon />
          Add picture
        </button>
      )}
    </div>
  );
}

/**
 * The selected picture's frame and its eight handles, drawn over everything else on the page (the
 * type and the line included), so every handle can be reached. A handle on a side that meets the
 * page's edge sits just inside it, where it can still be seen and grabbed.
 */
export function ImageHandles({
  size,
  image,
  others = [],
  onChange,
  onDragEnd,
}: {
  size: Size;
  image: ImageBlock;
  /** the other pictures, for its top and bottom to sit flush on */
  others?: ImageBlock[];
  /** resized; `align` names the side being dragged up or down, free to be drawn to a smart guide */
  onChange: (image: ImageBlock, align: EdgeY[]) => void;
  onDragEnd?: () => void;
}) {
  const r = imageRect(size, image);
  const at = {
    l: r.x <= 0.5,
    r: r.x + r.w >= size.w - 0.5,
    t: r.y <= 0.5,
    b: r.y + r.h >= size.h - 0.5,
  };
  return (
    <div
      className="image-frame"
      data-edge-l={at.l || undefined}
      data-edge-r={at.r || undefined}
      data-edge-t={at.t || undefined}
      data-edge-b={at.b || undefined}
      style={{ transform: `translate(${r.x}px, ${r.y}px)`, width: r.w, height: r.h }}
    >
      {EDGES.map((edge) => (
        <div
          key={edge}
          className={`image-handle${edge.length === 2 ? ' image-corner' : ''}`}
          data-edge={edge}
          role="separator"
          aria-label={edge.length === 2 ? 'Picture size' : edge === 'n' || edge === 's' ? 'Picture height' : 'Picture width'}
          onPointerDown={(down) =>
            drag(
              down,
              (d) => onChange(resized(size, image, edge, d, others), edge.includes('n') ? ['top'] : edge.includes('s') ? ['bottom'] : []),
              0,
              () => onDragEnd?.(),
            )
          }
        />
      ))}
    </div>
  );
}
