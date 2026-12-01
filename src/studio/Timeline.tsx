import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { pointerDrag } from '../canvas/pointerDrag';
import { usePersistentState } from '../hooks/usePersistentState';
import { CloseIcon, CopyIcon, KeyAddIcon, LoopIcon, PauseIcon, PlayIcon, TrashIcon } from '../panel/icons';
import { ScrubInput } from '../panel/ScrubInput';
import { cycleEnd, endOf, returnOf, sortKeys, type Keyframe } from './animation';
import './timeline.css';

/** keyframe times snap to this, seconds */
const SNAP = 0.05;
const snap = (t: number) => Math.max(0, +(Math.round(t / SNAP) * SNAP).toFixed(2));
/** the timeline keeps at least this far inside the window, px; and its width's limits */
const EDGE = 8;
const MIN_W = 340;
const DEFAULT_W = 480;
const isPos = (v: unknown): v is { x: number; y: number } | null =>
  v === null || (typeof v === 'object' && Number.isFinite((v as { x: number }).x) && Number.isFinite((v as { y: number }).y));
const isWidth = (v: unknown): v is number => typeof v === 'number' && v >= MIN_W && v <= 4000;

interface TimelineProps {
  keys: Keyframe[];
  /** keyframes moved in time, by id (their order follows their times) */
  onRetime: (times: Record<string, number>) => void;
  /** Option-drag on a key: a copy of it, to drag instead; returns the copy's id */
  onCopyKey: (id: string) => string;
  time: number;
  onTime: (t: number) => void;
  /** scrubbing let go, at a time */
  onScrubEnd: (t: number) => void;
  playing: boolean;
  onPlay: (playing: boolean) => void;
  loop: boolean;
  onLoop: (loop: boolean) => void;
  /** the key shown and edited on the page, if one is */
  active: string | null;
  /** the keys picked (Shift-click adds), to move or space together */
  selected: string[];
  /** a key clicked; with Shift, added to the picked ones (or taken out) */
  onSelect: (id: string, add: boolean) => void;
  onAdd: () => void;
  /** removes the picked keys */
  onDelete: () => void;
  onClose: () => void;
}

/**
 * The animation timeline: a small panel, at the top right to begin with, dragged anywhere by its bar
 * and widened or narrowed by its sides. Keyframes sit on the track by their time: click one to show it
 * on the page (and edit it there), Shift-click to pick several; drag to retime (several move together;
 * past another, the order changes); Option-drag to copy. The Gap field sets the time between the
 * picked keyframes (or, for one, to the next) at once, and moves the ones after along. Looping, the
 * animation eases back from the last keyframe to the first, shown faint after it.
 */
export function Timeline(props: TimelineProps) {
  const { keys, time, playing, loop, active, selected } = props;
  const trackRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  // where it sits and how wide, kept inside the window; to begin with, the top right
  const [saved, setSaved] = usePersistentState<{ x: number; y: number } | null>('fejer-brand.timeline-pos', null, isPos);
  const [width, setWidth] = usePersistentState('fejer-brand.timeline-width', DEFAULT_W, isWidth);
  const w = Math.min(width, window.innerWidth - 2 * EDGE);
  const [, redraw] = useState(0);
  const keepInside = (p: { x: number; y: number }, ww = w) => {
    const h = boxRef.current?.offsetHeight ?? 80;
    return {
      x: Math.min(Math.max(p.x, EDGE), Math.max(EDGE, window.innerWidth - ww - EDGE)),
      y: Math.min(Math.max(p.y, EDGE), Math.max(EDGE, window.innerHeight - h - EDGE)),
    };
  };
  const pos = keepInside(saved ?? { x: window.innerWidth - w - 16, y: 16 });
  useEffect(() => {
    redraw((n) => n + 1);
    const onResize = () => redraw((n) => n + 1);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  // Delete (or Backspace) deletes the picked keyframes, while the timeline was the last thing pressed,
  // so a Delete meant for something on the page doesn't take keyframes with it
  const pressedHere = useRef(false);
  const { onDelete } = props;
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      pressedHere.current = !!boxRef.current?.contains(e.target as Node);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (!pressedHere.current || !selected.length) return;
      e.preventDefault();
      onDelete();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [selected, onDelete]);
  const move = (down: ReactPointerEvent<HTMLDivElement>) => {
    if ((down.target as Element).closest('button, .tl-track, .scrub, .tl-edge')) return;
    const from = pos;
    const el = boxRef.current;
    el?.classList.add('is-dragging');
    pointerDrag(down, {
      onMove: (d) => setSaved(keepInside({ x: from.x + d.x, y: from.y + d.y })),
      onEnd: () => el?.classList.remove('is-dragging'),
    });
  };
  // its sides widen or narrow it; the left side moves it too, so the right stays put
  const resize = (side: 'left' | 'right') => (down: ReactPointerEvent<HTMLDivElement>) => {
    down.stopPropagation();
    const from = { ...pos, w };
    pointerDrag(down, {
      onMove: (d) => {
        const max = window.innerWidth - 2 * EDGE;
        const nw = Math.min(Math.max(side === 'right' ? from.w + d.x : from.w - d.x, MIN_W), max);
        setWidth(Math.round(nw));
        setSaved(keepInside({ x: side === 'left' ? from.x + from.w - nw : from.x, y: from.y }, nw));
      },
    });
  };

  // the track's length: a little past the end of a round, never under 3 s
  const end = cycleEnd(keys, loop);
  const duration = Math.max(3, Math.ceil(end + 0.5));
  const pct = (t: number) => `${(t / duration) * 100}%`;
  const timeAt = (clientX: number, d = duration) => {
    const r = trackRef.current!.getBoundingClientRect();
    return Math.min(Math.max(((clientX - r.left) / r.width) * d, 0), d);
  };

  // pressing the track: the playhead goes there and follows the pointer
  const scrub = (down: ReactPointerEvent<HTMLDivElement>) => {
    if ((down.target as Element).closest('.tl-key')) return;
    props.onPlay(false);
    const d = duration;
    let t = timeAt(down.clientX, d);
    props.onTime(t);
    pointerDrag(down, {
      onMove: (_, e) => {
        t = timeAt(e.clientX, d);
        props.onTime(t);
      },
      onEnd: () => props.onScrubEnd(t),
    });
  };

  // pressing a key: it's shown (Shift adds it to the picked ones); dragged, it moves in time, with the
  // others picked alongside it; with Option, a copy of it moves instead
  const pressKey = (k: Keyframe) => (down: ReactPointerEvent<HTMLButtonElement>) => {
    down.stopPropagation();
    props.onPlay(false);
    const group = selected.includes(k.id) && selected.length > 1 && !down.shiftKey;
    if (!group) props.onSelect(k.id, down.shiftKey);
    if (down.shiftKey) return;
    const d = duration;
    const trackW = trackRef.current!.getBoundingClientRect().width;
    const copy = down.altKey;
    const moving = copy ? [] : (group ? keys.filter((x) => selected.includes(x.id)) : [k]).map((x) => ({ id: x.id, t: x.time }));
    // the group can't be pushed before 0 s
    const earliest = moving.length ? Math.min(...moving.map((m) => m.t)) : k.time;
    let copyId: string | null = null;
    pointerDrag(down, {
      threshold: 3,
      onMove: (m) => {
        const dt = Math.max((m.x / trackW) * d, -earliest);
        if (copy) {
          if (copyId === null) copyId = props.onCopyKey(k.id);
          props.onRetime({ [copyId]: snap(k.time + dt) });
        } else props.onRetime(Object.fromEntries(moving.map((x) => [x.id, snap(x.t + dt)])));
      },
    });
  };

  // ---- the gap: between the picked keyframes, or from one to the next
  const sorted = sortKeys(keys);
  const picked = sorted.filter((k) => selected.includes(k.id));
  const gaps = picked.slice(1).map((k, i) => k.time - picked[i].time);
  const next = picked.length === 1 ? sorted.find((k) => k.time > picked[0].time) : undefined;
  const gap = gaps.length ? gaps[0] : next ? next.time - picked[0].time : null;
  const gapMixed = gaps.some((g) => Math.abs(g - gaps[0]) > 0.001);
  const setGap = (g: number) => {
    if (gap === null) return;
    const times: Record<string, number> = {};
    const first = picked[0];
    const lastOld = (picked.length > 1 ? picked[picked.length - 1] : first).time;
    // the picked ones evenly spaced by the gap from the first; the ones after them moved along by as
    // much as the last picked one moved
    let lastNew = first.time;
    if (picked.length > 1) picked.forEach((k, i) => (times[k.id] = snap(first.time + i * g)));
    if (picked.length > 1) lastNew = first.time + (picked.length - 1) * g;
    const shift = picked.length > 1 ? lastNew - lastOld : g - gap;
    for (const k of sorted) if (k.time > lastOld + 1e-6 && !selected.includes(k.id)) times[k.id] = snap(k.time + shift);
    props.onRetime(times);
  };

  const canPlay = keys.length >= 2;
  const back = loop && canPlay ? returnOf(keys) : 0;
  return (
    <div
      ref={boxRef}
      className="timeline"
      role="region"
      aria-label="Animation timeline"
      style={{ transform: `translate(${pos.x}px, ${pos.y}px)`, width: w }}
      onPointerDown={move}
    >
      <div className="tl-edge tl-edge-left" onPointerDown={resize('left')} aria-hidden="true" />
      <div className="tl-edge tl-edge-right" onPointerDown={resize('right')} aria-hidden="true" />
      <div className="tl-bar">
        <button
          type="button"
          className="tl-btn"
          onClick={() => props.onPlay(!playing)}
          disabled={!canPlay}
          aria-label={playing ? 'Pause' : 'Play'}
          title={canPlay ? (playing ? 'Pause (space)' : 'Play (space)') : 'Add two keyframes to play'}
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
        </button>
        <button
          type="button"
          className="tl-btn"
          aria-pressed={loop}
          onClick={() => props.onLoop(!loop)}
          aria-label="Loop"
          title={loop ? 'Looping: eases back to the first keyframe and round again' : 'Plays once'}
        >
          <LoopIcon />
        </button>
        <span className="tl-time">
          {time.toFixed(2)}
          <span className="tl-of"> / {end.toFixed(2)} s</span>
        </span>
        {gap !== null && (
          <ScrubInput
            label="Gap"
            value={gap}
            mixed={gapMixed}
            onChange={setGap}
            min={0.05}
            max={60}
            step={0.05}
            unit="s"
          />
        )}
        <span className="tl-spacer" />
        <button type="button" className="tl-btn" onClick={props.onAdd} aria-label="Add a keyframe" title="Add a keyframe of the page, at the playhead">
          <KeyAddIcon />
        </button>
        <button
          type="button"
          className="tl-btn"
          onClick={() => active && props.onCopyKey(active)}
          disabled={!active}
          aria-label="Copy the keyframe"
          title="Copy the keyframe (or Option-drag it)"
        >
          <CopyIcon />
        </button>
        <button
          type="button"
          className="tl-btn"
          onClick={props.onDelete}
          disabled={!selected.length}
          aria-label="Delete the keyframes"
          title={selected.length > 1 ? `Delete the ${selected.length} keyframes (Delete)` : 'Delete the keyframe (Delete)'}
        >
          <TrashIcon />
        </button>
        <button type="button" className="tl-btn" onClick={props.onClose} aria-label="Close the timeline" title="Close the timeline">
          <CloseIcon />
        </button>
      </div>
      <div ref={trackRef} className="tl-track" onPointerDown={scrub}>
        {Array.from({ length: duration + 1 }, (_, s) => (
          <span key={s} className="tl-tick" style={{ left: pct(s) }}>
            <span>{s}</span>
          </span>
        ))}
        {back > 0 && <span className="tl-return" style={{ left: pct(endOf(keys)), width: pct(back) }} title="Easing back to the first keyframe" />}
        {sorted.map((k, i) => (
          <button
            key={k.id}
            type="button"
            className={`tl-key${active === k.id ? ' is-active' : ''}${selected.includes(k.id) ? ' is-picked' : ''}`}
            style={{ left: pct(k.time) }}
            onPointerDown={pressKey(k)}
            aria-label={`Keyframe ${i + 1}, at ${k.time.toFixed(2)} s`}
            title={`Keyframe ${i + 1} · ${k.time.toFixed(2)} s`}
          />
        ))}
        <span className="tl-playhead" style={{ left: pct(Math.min(time, duration)) }} />
      </div>
    </div>
  );
}
