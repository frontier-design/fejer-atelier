import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useElementSize } from '../hooks/useElementSize';
import { usePersistentState } from '../hooks/usePersistentState';
import { evalMath } from '../panel/math';
import { pointerDrag } from './pointerDrag';
import type { Size } from '../logo/layout';
import './Workspace.css';

/** room kept around a board when the view is fitted to it, px */
const FIT_MARGIN = 56;
/** room on the left for the control panel (its width and its gap to the window's edge), so a fitted
 * board is never under it, px */
const PANEL_ROOM = 300;
/** the smallest a page goes, either way, design px */
export const CANVAS_MIN = 300;
export const CANVAS_MAX = 10000;
/** how near (screen px) a board's edge or middle must come to another's to snap to it */
const SNAP_PX = 6;

/** a smart guide: a line along which a dragged board lines up with others, in canvas px */
interface Guide {
  axis: 'x' | 'y';
  /** where the line is across its axis, and how far it runs along */
  at: number;
  from: number;
  to: number;
}

/** how far the view zooms out and in */
const ZOOM_MIN = 0.02;
const ZOOM_MAX = 8;

type Edge = 'n' | 's' | 'e' | 'w';
const EDGES: Edge[] = ['n', 's', 'w', 'e'];

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** a board on the canvas: where it is (design px, the canvas's own space), its size, and for one not
 * being edited, what's on it */
export interface BoardSlot {
  id: string;
  name: string;
  x: number;
  y: number;
  size: Size;
  render?: (size: Size) => ReactNode;
}

/** the view onto the canvas: a point on the canvas is shown at (x·zoom + panX, y·zoom + panY) */
interface Camera {
  x: number;
  y: number;
  zoom: number;
}
const isCamera = (v: unknown): v is Camera | null =>
  v === null || (typeof v === 'object' && Number.isFinite((v as Camera).x) && Number.isFinite((v as Camera).y) && Number.isFinite((v as Camera).zoom));

interface WorkspaceProps {
  /** the edited board's size, design px */
  canvas: Size;
  /** the edited board resized by its edges: its new size, and where it now is (a left or top edge
   * moved moves it) */
  onCanvasChange: (size: Size, at?: { x: number; y: number }) => void;
  /** room kept free along the bottom, px (the animation's steps, docked there) */
  bottomRoom?: number;
  /** what's on the edited board, in design px at its current size */
  children: (size: Size) => ReactNode;
  /** every board on the canvas, the edited one among them (by `activeId`) */
  boards: BoardSlot[];
  activeId: string;
  /** a board clicked: it's edited; `picked`: by its name, the board itself selected (to copy, delete…) */
  onSelectBoard: (id: string, picked: boolean) => void;
  onRenameBoard: (id: string, name: string) => void;
  onMoveBoard: (id: string, x: number, y: number) => void;
  /** the edited board selected as a whole */
  picked: boolean;
  /** a press on empty canvas: no board selected (none edited, none picked) */
  onUnpick: () => void;
  /** a board selected (being edited); with none, the edited one is drawn as the others are */
  editing: boolean;
  /** Option-drag: a copy of a board, in the same place, to drag instead; returns the copy's id */
  onDuplicateBoard: (id: string) => string;
  /** a right-click on empty canvas: where, on screen and on the canvas */
  onCanvasMenu?: (screen: { x: number; y: number }, at: { x: number; y: number }) => void;
  /** a board just made (new, pasted, duplicated): counted, so the view brings each into sight */
  reveal?: number;
  /** Space as the hand that moves the view (not while it plays and pauses the animation) */
  spaceHand?: boolean;
  /** tools for the whole canvas (the file's Save and Open), in the top-right corner beside the zoom */
  tools?: ReactNode;
}

/**
 * The canvas: boards placed freely on an endless surface, viewed as in Figma or Illustrator. Two
 * fingers on a trackpad (or a wheel) move the view, as does dragging on empty canvas or holding Space
 * and dragging anywhere; pinching (or ⌘-scrolling) zooms toward the pointer, ⌘+ and ⌘− zoom in and
 * out, ⌘0 is 100 %, ⇧1 fits every board and ⇧2 the edited one. Each board's name is over its top-left
 * corner: drag it to move the board, click it to select the board, double-click it to rename it. Click
 * a board to edit it; the edited one has its edge handles and size readouts.
 */
export function Workspace({ canvas, onCanvasChange, bottomRoom = 0, children, boards, activeId, onSelectBoard, onRenameBoard, onMoveBoard, picked, onUnpick, editing, onDuplicateBoard, onCanvasMenu, reveal = 0, spaceHand = true, tools }: WorkspaceProps) {
  const [areaRef, area] = useElementSize<HTMLElement>();
  const [saved, setSaved] = usePersistentState<Camera | null>('fejer-brand.camera', null, isCamera);
  // while a handle is dragged, the size and place it asks for
  const [live, setLive] = useState<{ size: Size; x: number; y: number } | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);
  // the smart guides shown while a board is dragged
  const [guides, setGuides] = useState<Guide[]>([]);
  const [panning, setPanning] = useState(false);

  const active = boards.find((b) => b.id === activeId) ?? boards[0];
  const design = live?.size ?? canvas;
  const at = live ?? { x: active?.x ?? 0, y: active?.y ?? 0 };
  const sizeOf = (b: BoardSlot) => (b.id === active?.id ? design : b.size);
  const placeOf = (b: BoardSlot) => (b.id === active?.id ? at : { x: b.x, y: b.y });

  // the room the boards are seen in: right of the panel, above the steps
  const view = { left: PANEL_ROOM, top: 0, right: area.w, bottom: area.h - bottomRoom };
  /** the camera that shows a stretch of the canvas whole, in the middle of the room, never over 100 % */
  const fitting = (r: { x: number; y: number; w: number; h: number }): Camera => {
    const zoom = clamp(
      Math.min(1, (view.right - view.left - FIT_MARGIN * 2) / r.w, (view.bottom - view.top - FIT_MARGIN * 2) / r.h),
      ZOOM_MIN,
      ZOOM_MAX,
    );
    return {
      zoom,
      x: (view.left + view.right) / 2 - (r.x + r.w / 2) * zoom,
      y: (view.top + view.bottom) / 2 - (r.y + r.h / 2) * zoom,
    };
  };
  const rectOf = (b: BoardSlot) => ({ ...placeOf(b), w: sizeOf(b).w, h: sizeOf(b).h });
  const allRect = () => {
    const rs = boards.map(rectOf);
    const x = Math.min(...rs.map((r) => r.x));
    const y = Math.min(...rs.map((r) => r.y));
    return { x, y, w: Math.max(...rs.map((r) => r.x + r.w)) - x, h: Math.max(...rs.map((r) => r.y + r.h)) - y };
  };
  // to begin with, the edited board fitted in the room
  const cam: Camera = saved ?? (active && area.w > 0 ? fitting(rectOf(active)) : { x: 0, y: 0, zoom: 1 });
  const camRef = useRef(cam);
  camRef.current = cam;
  const setCam = (c: Camera) => setSaved({ ...c, zoom: clamp(c.zoom, ZOOM_MIN, ZOOM_MAX) });
  /** zoomed by `factor`, the point under (sx, sy) on screen staying put */
  const zoomAt = (factor: number, sx: number, sy: number) => {
    const c = camRef.current;
    const zoom = clamp(c.zoom * factor, ZOOM_MIN, ZOOM_MAX);
    const k = zoom / c.zoom;
    setCam({ zoom, x: sx - (sx - c.x) * k, y: sy - (sy - c.y) * k });
  };
  const middle = () => ({ x: (view.left + view.right) / 2, y: (view.top + view.bottom) / 2 });

  // a board just made that's off screen (a new one, a pasted one) is brought into view, at the same
  // zoom; picking a board never moves the view
  useEffect(() => {
    if (!active || area.w === 0) return;
    const c = camRef.current;
    const r = rectOf(active);
    const sx = r.x * c.zoom + c.x;
    const sy = r.y * c.zoom + c.y;
    const sw = r.w * c.zoom;
    const sh = r.h * c.zoom;
    const inside = sx >= view.left && sy >= view.top && sx + sw <= view.right && sy + sh <= view.bottom;
    if (inside) return;
    const fits = sw <= view.right - view.left - FIT_MARGIN * 2 && sh <= view.bottom - view.top - FIT_MARGIN * 2;
    setCam(fits ? { ...c, x: (view.left + view.right) / 2 - (r.x + r.w / 2) * c.zoom, y: (view.top + view.bottom) / 2 - (r.y + r.h / 2) * c.zoom } : fitting(r));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- when a board is made
  }, [reveal, area.w > 0]);

  // pinching (or ⌘-scrolling) zooms toward the pointer; two fingers (or a wheel) move the view. Held
  // here, not left to the browser, which would zoom the whole window
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
      else {
        const c = camRef.current;
        setCam({ ...c, x: c.x - e.deltaX, y: c.y - e.deltaY });
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  // the view's shortcuts, and Space held to move it by dragging
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (e.code === 'Space' && !mod && spaceHand) {
        e.preventDefault();
        if (!e.repeat) setSpaceDown(true);
        return;
      }
      const m = middle();
      if (mod && (e.key === '=' || e.key === '+')) zoomAt(1.25, m.x, m.y);
      else if (mod && e.key === '-') zoomAt(0.8, m.x, m.y);
      else if (mod && e.key === '0') zoomAt(1 / camRef.current.zoom, m.x, m.y);
      else if (e.shiftKey && !mod && e.code === 'Digit1') boards.length && setCam(fitting(allRect()));
      else if (e.shiftKey && !mod && e.code === 'Digit2') active && setCam(fitting(rectOf(active)));
      else return;
      e.preventDefault();
    };
    const onUp = (e: KeyboardEvent) => e.code === 'Space' && setSpaceDown(false);
    const onBlur = () => setSpaceDown(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  });

  /** the view moved by dragging */
  const pan = (down: ReactPointerEvent<HTMLElement>) => {
    const from = camRef.current;
    setPanning(true);
    pointerDrag(down, {
      bodyClass: 'panning',
      onMove: (d) => setCam({ ...from, x: from.x + d.x, y: from.y + d.y }),
      onEnd: () => setPanning(false),
    });
  };

  const startResize = (edge: Edge) => (down: ReactPointerEvent<HTMLDivElement>) => {
    if (down.button !== 0 || !active) return;
    down.preventDefault();
    const z = camRef.current.zoom;
    const start = { size: canvas, x: active.x, y: active.y };
    let next = { ...start };
    pointerDrag(down, {
      onMove: (d) => {
        // the opposite edge stays where it is
        const dx = d.x / z;
        const dy = d.y / z;
        const w = clamp(edge === 'e' ? start.size.w + dx : edge === 'w' ? start.size.w - dx : start.size.w, CANVAS_MIN, CANVAS_MAX);
        const h = clamp(edge === 's' ? start.size.h + dy : edge === 'n' ? start.size.h - dy : start.size.h, CANVAS_MIN, CANVAS_MAX);
        next = {
          size: { w, h },
          x: edge === 'w' ? start.x + start.size.w - w : start.x,
          y: edge === 'n' ? start.y + start.size.h - h : start.y,
        };
        setLive(next);
      },
      onEnd: (moved) => {
        setLive(null);
        if (moved) onCanvasChange({ w: Math.round(next.size.w), h: Math.round(next.size.h) }, { x: Math.round(next.x), y: Math.round(next.y) });
      },
    });
  };

  /**
   * A board dragged to (x, y), its left, middle or right drawn to another board's left, middle or right
   * when within SNAP_PX on screen (and its top, middle or bottom likewise); the guides for what it lines
   * up with. With ⌘ held, it goes where it's put
   */
  const snapped = (skip: string, x: number, y: number, w: number, h: number, free: boolean) => {
    const others = boards.filter((o) => o.id !== skip).map(rectOf);
    if (free || !others.length) return { x, y, guides: [] as Guide[] };
    const tol = SNAP_PX / camRef.current.zoom;
    const nearest = (mine: number[], theirs: (r: { x: number; y: number; w: number; h: number }) => number[]) => {
      let best: number | null = null;
      for (const r of others)
        for (const t of theirs(r))
          for (const m of mine) {
            const d = t - m;
            if (Math.abs(d) <= tol && (best === null || Math.abs(d) < Math.abs(best))) best = d;
          }
      return best ?? 0;
    };
    const nx = x + nearest([x, x + w / 2, x + w], (r) => [r.x, r.x + r.w / 2, r.x + r.w]);
    const ny = y + nearest([y, y + h / 2, y + h], (r) => [r.y, r.y + r.h / 2, r.y + r.h]);
    // the lines it now shares with others, each running across all the boards on it
    const lines: Guide[] = [];
    const on = (a: number, b: number) => Math.abs(a - b) < 0.5;
    for (const X of [nx, nx + w / 2, nx + w]) {
      const hits = others.filter((r) => [r.x, r.x + r.w / 2, r.x + r.w].some((v) => on(v, X)));
      if (hits.length) lines.push({ axis: 'x', at: X, from: Math.min(ny, ...hits.map((r) => r.y)), to: Math.max(ny + h, ...hits.map((r) => r.y + r.h)) });
    }
    for (const Y of [ny, ny + h / 2, ny + h]) {
      const hits = others.filter((r) => [r.y, r.y + r.h / 2, r.y + r.h].some((v) => on(v, Y)));
      if (hits.length) lines.push({ axis: 'y', at: Y, from: Math.min(nx, ...hits.map((r) => r.x)), to: Math.max(nx + w, ...hits.map((r) => r.x + r.w)) });
    }
    return { x: nx, y: ny, guides: lines };
  };

  /**
   * A press on a board's name, or on a board not being edited: a drag moves the board; with Option, a
   * copy of it is made and moved instead, the board left where it was; a click selects it (by its name,
   * the board itself, to copy or delete; on the board, to edit it)
   */
  const pressBoard = (b: BoardSlot, byName: boolean) => (down: ReactPointerEvent<HTMLElement>) => {
    if (down.button !== 0 || spaceDown) return;
    down.stopPropagation();
    const z = camRef.current.zoom;
    const from = placeOf(b);
    const copy = down.altKey;
    // the board moved: this one, or (with Option) its copy, made once the drag starts
    let id: string | null = copy ? null : b.id;
    if (byName && !copy) onSelectBoard(b.id, true);
    pointerDrag(down, {
      threshold: 3,
      bodyClass: copy ? 'copying-board' : 'moving-board',
      onMove: (d, e) => {
        if (id === null) id = onDuplicateBoard(b.id);
        const s = sizeOf(b);
        const p = snapped(id, from.x + d.x / z, from.y + d.y / z, s.w, s.h, e.metaKey || e.ctrlKey);
        setGuides(p.guides);
        onMoveBoard(id, Math.round(p.x), Math.round(p.y));
      },
      onEnd: (moved) => {
        setGuides([]);
        if (!moved) onSelectBoard(b.id, byName);
      },
    });
  };

  const z = cam.zoom;
  const box = (b: BoardSlot): CSSProperties => {
    const p = placeOf(b);
    const s = sizeOf(b);
    return { left: p.x * z + cam.x, top: p.y * z + cam.y, width: s.w * z, height: s.h * z };
  };
  const zoomBy = (f: number) => {
    const m = middle();
    zoomAt(f, m.x, m.y);
  };

  return (
    <main
      ref={areaRef}
      className={`workspace${spaceDown ? ' is-hand' : ''}${panning ? ' is-panning' : ''}`}
      // Space held: a drag anywhere moves the view, nothing under it is touched
      onPointerDownCapture={(e) => {
        if (!spaceDown || e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();
        pan(e);
      }}
      onContextMenu={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        const c = camRef.current;
        onCanvasMenu?.({ x: e.clientX, y: e.clientY }, { x: Math.round((e.clientX - c.x) / c.zoom), y: Math.round((e.clientY - c.y) / c.zoom) });
      }}
      // a drag on empty canvas moves the view; a press there lets go of a picked board
      onPointerDown={(e) => {
        if (e.target !== e.currentTarget || e.button !== 0) return;
        onUnpick();
        pan(e);
      }}
    >
      {area.w > 0 &&
        boards.map((b) =>
          b.id === active?.id && editing ? (
            <div key={b.id} className={`board is-active${picked ? ' is-picked' : ''}`} style={box(b)}>
              <BoardName name={b.name} current onPress={pressBoard(b, true)} onRename={(n) => onRenameBoard(b.id, n)} />
              <div
                className="art"
                // --inv-scale undoes the canvas's scale, for controls on it that stay at screen size
                style={{ width: design.w, height: design.h, transform: `scale(${z})`, '--inv-scale': 1 / z } as CSSProperties}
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
          ) : (
            <div
              key={b.id}
              className="board is-other"
              style={box(b)}
              role="button"
              aria-label={`Edit ${b.name}`}
              title={`${b.name}: click to edit it · drag to move it · Option-drag to copy it`}
              onPointerDown={pressBoard(b, false)}
            >
              <BoardName name={b.name} onPress={pressBoard(b, true)} onRename={(n) => onRenameBoard(b.id, n)} />
              {b.id === active?.id ? (
                // the edited board, let go of: drawn live as it is, nothing on it to pick up
                <div className="art" style={{ width: design.w, height: design.h, transform: `scale(${z})`, '--inv-scale': 1 / z } as CSSProperties}>
                  {children(design)}
                </div>
              ) : (
                <div className="art" style={{ width: b.size.w, height: b.size.h, transform: `scale(${z})`, '--inv-scale': 1 / z } as CSSProperties}>
                  {b.render?.(b.size)}
                </div>
              )}
            </div>
          ),
        )}
      {/* the smart guides, while a board is dragged */}
      {guides.map((g, i) => (
        <span
          key={i}
          className="board-guide"
          style={
            g.axis === 'x'
              ? { left: g.at * z + cam.x, top: g.from * z + cam.y, width: 1, height: (g.to - g.from) * z }
              : { left: g.from * z + cam.x, top: g.at * z + cam.y, width: (g.to - g.from) * z, height: 1 }
          }
        />
      ))}
      {/* the canvas's tools and the zoom, in the top-right corner */}
      <div className="canvas-bars" onPointerDown={(e) => e.stopPropagation()}>
      {tools}
      <div className="zoom-bar">
        <button type="button" onClick={() => zoomBy(0.8)} aria-label="Zoom out" title="Zoom out (⌘−)">
          −
        </button>
        <button type="button" className="zoom-level" onClick={() => zoomBy(1 / z)} title="Zoom to 100 % (⌘0)">
          {Math.round(z * 100)}%
        </button>
        <button type="button" onClick={() => zoomBy(1.25)} aria-label="Zoom in" title="Zoom in (⌘+)">
          +
        </button>
        <button type="button" className="zoom-fit" onClick={() => boards.length && setCam(fitting(allRect()))} title="See every board (⇧1); ⇧2 for this one">
          Fit
        </button>
      </div>
      </div>
    </main>
  );
}

/** a board's name, over its top-left corner: drag it to move the board, click it to select the board,
 * double-click it to rename it */
function BoardName({ name, current = false, onPress, onRename }: { name: string; current?: boolean; onPress: (e: ReactPointerEvent<HTMLElement>) => void; onRename: (name: string) => void }) {
  const [editing, setEditing] = useState(false);
  const cancelled = useRef(false);
  return editing ? (
    <input
      className="board-name board-name-input"
      defaultValue={name}
      autoFocus
      aria-label="Board name"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onFocus={(e) => e.currentTarget.select()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          cancelled.current = true;
          e.currentTarget.blur();
        }
      }}
      onBlur={(e) => {
        if (!cancelled.current) onRename(e.currentTarget.value);
        cancelled.current = false;
        setEditing(false);
      }}
    />
  ) : (
    <span
      className={`board-name${current ? ' is-current' : ''}`}
      title="Drag to move the board · double-click to rename it"
      onPointerDown={onPress}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => {
        e.stopPropagation();
        setEditing(true);
      }}
    >
      {name}
    </span>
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
