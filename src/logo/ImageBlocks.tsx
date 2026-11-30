import type { PointerEvent as ReactPointerEvent } from 'react';
import { imageRect, leftStops, nearestStop, rightStops, snapY, type ImageBlock, type Size } from './layout';

type Edge = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';
/** the four sides, and the four corners, which move a side and a top or bottom at once */
const EDGES: Edge[] = ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se'];

/** the smallest a picture gets, top to bottom, design px */
const MIN_H = 10;

interface ImageBlocksProps {
  size: Size;
  images: ImageBlock[];
  onChange: (id: string, image: ImageBlock) => void;
  selected: string | null;
  onSelect: (id: string) => void;
}

/** the pointer in the page's design px: the page is scaled to fit the window */
function designPointer(el: Element) {
  const art = el.closest('.art') as HTMLElement;
  return (e: { clientX: number; clientY: number }) => {
    const r = art.getBoundingClientRect();
    const s = r.width / art.offsetWidth || 1;
    return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s };
  };
}

/** drag something with the pointer: `move` gets how far it's gone, in design px */
function drag(down: ReactPointerEvent<HTMLElement>, move: (d: { x: number; y: number }, at: { x: number; y: number }) => void) {
  if (down.button !== 0) return;
  down.preventDefault();
  const el = down.currentTarget;
  el.setPointerCapture(down.pointerId);
  document.body.classList.add('resizing');
  const toDesign = designPointer(el);
  const p0 = toDesign(down);
  const onMove = (e: PointerEvent) => {
    const p = toDesign(e);
    move({ x: p.x - p0.x, y: p.y - p0.y }, p);
  };
  const up = () => {
    el.removeEventListener('pointermove', onMove);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    document.body.classList.remove('resizing');
  };
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}

/**
 * The pictures on the page, as light grey blocks for now. Click one to select it; drag it to move it
 * (it keeps its width in columns, its left side taking the nearest column edge, or the page's edge to
 * bleed); drag its edges to resize it the same way. Its top and bottom are free, held at the margins
 * and the page's edges.
 */
export function ImageBlocks({ size, images, onChange, selected, onSelect }: ImageBlocksProps) {
  const moveImage = (img: ImageBlock) => (down: ReactPointerEvent<HTMLElement>) => {
    // a press on an edge handle resizes instead
    if ((down.target as Element).closest('.image-handle')) return;
    onSelect(img.id);
    const r0 = imageRect(size, img);
    drag(down, (d) => {
      // across: the left side to the nearest stop, the columns kept
      const stop = nearestStop(leftStops(size), r0.x + d.x);
      // down: the same height, held at a margin or edge when either side comes near one
      const h = r0.h;
      let top = Math.min(Math.max(r0.y + d.y, 0), size.h - h);
      const snappedTop = snapY(size, top);
      const snappedBottom = snapY(size, top + h);
      if (snappedTop !== Math.round(top)) top = snappedTop;
      else if (snappedBottom !== Math.round(top + h)) top = snappedBottom - h;
      onChange(img.id, { ...img, col: stop.col, span: r0.span, bleedL: stop.bleed, top: Math.round(top), bottom: Math.round(top + h) });
    });
  };

  const resize = (img: ImageBlock, edge: Edge) => (down: ReactPointerEvent<HTMLElement>) => {
    onSelect(img.id);
    const r0 = imageRect(size, img);
    const end = r0.col + r0.span - 1;
    drag(down, (_, at) => {
      let next = { ...img };
      // across: the left or right side to the nearest column edge (or the page's edge, to bleed)
      if (edge.includes('w')) {
        const stop = nearestStop(leftStops(size).filter((st) => st.col <= end), at.x);
        next = { ...next, col: stop.col, span: end - stop.col + 1, bleedL: stop.bleed };
      } else if (edge.includes('e')) {
        const stop = nearestStop(rightStops(size).filter((st) => st.col >= r0.col), at.x);
        next = { ...next, col: r0.col, span: stop.col - r0.col + 1, bleedR: stop.bleed };
      }
      // up and down: free, held at the margins and the page's edges
      if (edge.includes('n')) next = { ...next, top: Math.min(Math.max(snapY(size, at.y), 0), r0.y + r0.h - MIN_H) };
      else if (edge.includes('s')) next = { ...next, bottom: Math.max(Math.min(snapY(size, at.y), size.h), r0.y + MIN_H) };
      onChange(img.id, next);
    });
  };

  return (
    <>
      {images.map((img) => {
        const r = imageRect(size, img);
        return (
          <div
            key={img.id}
            className={`image-block${selected === img.id ? ' is-selected' : ''}`}
            data-image={img.id}
            style={{ transform: `translate(${r.x}px, ${r.y}px)`, width: r.w, height: r.h }}
            onPointerDown={moveImage(img)}
          >
            {EDGES.map((edge) => (
              <div
                key={edge}
                className={`image-handle${edge.length === 2 ? ' image-corner' : ''}`}
                data-edge={edge}
                role="separator"
                aria-label={edge.length === 2 ? 'Picture size' : edge === 'n' || edge === 's' ? 'Picture height' : 'Picture width'}
                onPointerDown={resize(img, edge)}
              />
            ))}
          </div>
        );
      })}
    </>
  );
}
