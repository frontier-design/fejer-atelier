import { useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useElementSize } from '../hooks/useElementSize';
import { evalMath } from '../panel/math';
import { pointerDrag } from './pointerDrag';
import type { Size } from '../logo/layout';
import './Workspace.css';

/** room kept around the canvas when it's fitted to the workspace, px */
const FIT_MARGIN = 56;
/** room on the left for the control panel (its width and its gap to the window's edge), so the page
 * is never under it, px */
const PANEL_ROOM = 300;
/** the canvas never grows closer than this to the workspace's edges while dragged, px */
const DRAG_MARGIN = 40;
/** the smallest a page goes, either way, design px */
export const CANVAS_MIN = 300;
export const CANVAS_MAX = 10000;

type Edge = 'n' | 's' | 'e' | 'w';
const EDGES: Edge[] = ['n', 's', 'w', 'e'];

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

interface WorkspaceProps {
  /** the canvas size in design px */
  canvas: Size;
  /** the size the zoom is fitted to, if not the canvas's own: the largest page while an animation
   * changes its size, so the zoom holds still */
  fitTo?: Size;
  onCanvasChange: (size: Size) => void;
  /** room kept free along the bottom, px (the animation's steps, docked there) */
  bottomRoom?: number;
  /** what's drawn on the canvas, laid out in design px at the canvas's current size */
  children: (size: Size) => ReactNode;
}

/**
 * The canvas, centred on a dark workspace. It is sized in design px and shown 1:1 when it fits,
 * scaled down when it doesn't. Its edge handles resize it from the centre, so it grows on both sides;
 * the readouts show its size and take a typed one on double-click.
 */
export function Workspace({ canvas, fitTo, onCanvasChange, bottomRoom = 0, children }: WorkspaceProps) {
  const [areaRef, area] = useElementSize<HTMLElement>();
  // while a handle is dragged, the size it asks for, at the scale the drag started with
  const [live, setLive] = useState<{ size: Size; scale: number } | null>(null);

  const fitSize = fitTo ?? canvas;
  const fit = Math.min(1, (area.w - PANEL_ROOM - FIT_MARGIN * 2) / fitSize.w, (area.h - bottomRoom - FIT_MARGIN * 2) / fitSize.h);
  const scale = live?.scale ?? Math.max(fit, 0.01);
  const design = live?.size ?? canvas;

  const startResize = (edge: Edge) => (down: ReactPointerEvent<HTMLDivElement>) => {
    if (down.button !== 0) return;
    down.preventDefault();
    const start = { size: canvas, scale };
    const maxW = Math.min(CANVAS_MAX, (area.w - PANEL_ROOM - DRAG_MARGIN * 2) / scale);
    const maxH = Math.min(CANVAS_MAX, (area.h - bottomRoom - DRAG_MARGIN * 2) / scale);
    let next = start.size;
    pointerDrag(down, {
      onMove: (d) => {
        // the canvas stays centred, so an edge moves half of what the canvas grows
        const dx = (d.x * 2) / scale;
        const dy = (d.y * 2) / scale;
        next = {
          w: edge === 'e' ? start.size.w + dx : edge === 'w' ? start.size.w - dx : start.size.w,
          h: edge === 's' ? start.size.h + dy : edge === 'n' ? start.size.h - dy : start.size.h,
        };
        next = { w: clamp(next.w, CANVAS_MIN, Math.max(maxW, CANVAS_MIN)), h: clamp(next.h, CANVAS_MIN, Math.max(maxH, CANVAS_MIN)) };
        setLive({ size: next, scale: start.scale });
      },
      onEnd: (moved) => {
        setLive(null);
        if (moved) onCanvasChange({ w: Math.round(next.w), h: Math.round(next.h) });
      },
    });
  };

  return (
    <main ref={areaRef} className="workspace" style={{ paddingLeft: PANEL_ROOM, paddingBottom: bottomRoom }}>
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
    // a number, or a sum: 1080/2, *2, (1920-40)/2…
    const v = Math.round(evalMath(raw, shown) ?? NaN);
    if (Number.isFinite(v) && v > 0 && v !== shown) onCommit(clamp(v, CANVAS_MIN, CANVAS_MAX));
  };

  return (
    <span
      className={`dim dim-${axis}`}
      title="Double-click to type a size, or a sum: 1080/2, *2, +100"
      onDoubleClick={() => {
        cancelled.current = false;
        setEditing(true);
      }}
    >
      {editing ? (
        <input
          type="text"
          inputMode="decimal"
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
