import { useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useElementSize } from '../hooks/useElementSize';
import type { Size } from '../logo/layout';
import './Workspace.css';

/** room kept around the canvas when it's fitted to the workspace, px */
const FIT_MARGIN = 80;
/** the canvas never grows closer than this to the workspace's edges while dragged, px */
const DRAG_MARGIN = 40;
export const CANVAS_MIN = 100;
export const CANVAS_MAX = 10000;

type Edge = 'n' | 's' | 'e' | 'w';
const EDGES: Edge[] = ['n', 's', 'w', 'e'];

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

interface WorkspaceProps {
  /** the canvas size in design px */
  canvas: Size;
  onCanvasChange: (size: Size) => void;
  /** what's drawn on the canvas, laid out in design px at the canvas's current size */
  children: (size: Size) => ReactNode;
}

/**
 * The canvas, centred on a dark workspace. It is sized in design px and shown 1:1 when it fits,
 * scaled down when it doesn't. Its edge handles resize it from the centre, so it grows on both sides;
 * the readouts show its size and take a typed one on double-click.
 */
export function Workspace({ canvas, onCanvasChange, children }: WorkspaceProps) {
  const [areaRef, area] = useElementSize<HTMLElement>();
  // while a handle is dragged, the size it asks for, at the scale the drag started with
  const [live, setLive] = useState<{ size: Size; scale: number } | null>(null);

  const fit = Math.min(1, (area.w - FIT_MARGIN * 2) / canvas.w, (area.h - FIT_MARGIN * 2) / canvas.h);
  const scale = live?.scale ?? Math.max(fit, 0.01);
  const design = live?.size ?? canvas;

  const startResize = (edge: Edge) => (down: ReactPointerEvent<HTMLDivElement>) => {
    if (down.button !== 0) return;
    const handle = down.currentTarget;
    handle.setPointerCapture(down.pointerId);
    document.body.classList.add('resizing');
    const start = { x: down.clientX, y: down.clientY, size: canvas, scale };
    const maxW = Math.min(CANVAS_MAX, (area.w - DRAG_MARGIN * 2) / scale);
    const maxH = Math.min(CANVAS_MAX, (area.h - DRAG_MARGIN * 2) / scale);
    let next = start.size;

    const move = (e: PointerEvent) => {
      // the canvas stays centred, so an edge moves half of what the canvas grows
      const dx = ((e.clientX - start.x) * 2) / scale;
      const dy = ((e.clientY - start.y) * 2) / scale;
      next = {
        w: edge === 'e' ? start.size.w + dx : edge === 'w' ? start.size.w - dx : start.size.w,
        h: edge === 's' ? start.size.h + dy : edge === 'n' ? start.size.h - dy : start.size.h,
      };
      next = { w: clamp(next.w, CANVAS_MIN, Math.max(maxW, CANVAS_MIN)), h: clamp(next.h, CANVAS_MIN, Math.max(maxH, CANVAS_MIN)) };
      setLive({ size: next, scale: start.scale });
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      document.body.classList.remove('resizing');
      setLive(null);
      onCanvasChange({ w: Math.round(next.w), h: Math.round(next.h) });
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  };

  return (
    <main ref={areaRef} className="workspace">
      {area.w > 0 && (
        <div className="board" style={{ width: design.w * scale, height: design.h * scale }}>
          <div
            className="art"
            // --inv-scale undoes the canvas's scale, for controls on it that stay at screen size
            style={{ width: design.w, height: design.h, transform: `scale(${scale})`, '--inv-scale': 1 / scale } as CSSProperties}
          >
            {children(design)}
          </div>
          {EDGES.map((edge) => (
            <div
              key={edge}
              className="handle"
              data-edge={edge}
              role="separator"
              aria-label={edge === 'n' || edge === 's' ? 'Resize height' : 'Resize width'}
              onPointerDown={startResize(edge)}
            />
          ))}
          <DimReadout axis="w" value={design.w} onCommit={(w) => onCanvasChange({ ...canvas, w })} />
          <DimReadout axis="h" value={design.h} onCommit={(h) => onCanvasChange({ ...canvas, h })} />
        </div>
      )}
    </main>
  );
}

/** a canvas dimension beside the board; double-click it to type one */
function DimReadout({ axis, value, onCommit }: { axis: 'w' | 'h'; value: number; onCommit: (v: number) => void }) {
  const [editing, setEditing] = useState(false);
  const cancelled = useRef(false);
  const shown = Math.round(value);

  const finish = (raw: string) => {
    setEditing(false);
    if (cancelled.current) return;
    const v = Math.round(parseFloat(raw));
    if (Number.isFinite(v) && v > 0 && v !== shown) onCommit(clamp(v, CANVAS_MIN, CANVAS_MAX));
  };

  return (
    <span
      className={`dim dim-${axis}`}
      title="Double-click to type a size"
      onDoubleClick={() => {
        cancelled.current = false;
        setEditing(true);
      }}
    >
      {editing ? (
        <input
          type="number"
          min={CANVAS_MIN}
          max={CANVAS_MAX}
          defaultValue={shown}
          autoFocus
          aria-label={axis === 'w' ? 'Canvas width' : 'Canvas height'}
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') {
              cancelled.current = true;
              e.currentTarget.blur();
            }
          }}
          onBlur={(e) => finish(e.currentTarget.value)}
        />
      ) : (
        shown
      )}
    </span>
  );
}
