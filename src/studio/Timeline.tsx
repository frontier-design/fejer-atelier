import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { pointerDrag } from '../canvas/pointerDrag';
import { CloseIcon, LoopIcon, PauseIcon, PlayIcon, TrashIcon } from '../panel/icons';
import { ScrubInput } from '../panel/ScrubInput';
import { cycleEnd, endOf, returnOf, sortKeys, type Keyframe } from './animation';
import './timeline.css';

/** the dock's height, px: the page is fitted above it while it's open */
export const TIMELINE_ROOM = 104;

interface TimelineProps {
  keys: Keyframe[];
  time: number;
  /** the playhead dragged along the strip (a preview) */
  onTime: (t: number) => void;
  /** that drag let go, at a time */
  onScrubEnd: (t: number) => void;
  playing: boolean;
  onPlay: (playing: boolean) => void;
  loop: boolean;
  onLoop: (loop: boolean) => void;
  /** the step shown and edited on the page, if one is */
  active: string | null;
  /** a step clicked: it's shown on the page, to edit */
  onSelect: (id: string) => void;
  /** a new step after the one being edited (or the last), a copy of it */
  onAdd: () => void;
  onDelete: (id: string) => void;
  /** every step taken away: no animation */
  onClear: () => void;
  /** the time from step `index` to the next, seconds */
  onDuration: (index: number, seconds: number) => void;
  onClose: () => void;
}

/**
 * The animation as steps, docked along the bottom of the window. Each step is a moment of the page, a
 * dot on the strip at its time; click one to edit it on the page. Between two steps, the time the
 * page takes to go from one to the next (drag it sideways or click to type it). Drag along the strip
 * to preview any moment; Play runs it all (looping, it eases back to the first step and round again).
 * The bar says which: a step being edited, or a preview.
 */
export function Timeline(props: TimelineProps) {
  const { keys, time, playing, loop, active } = props;
  const stripRef = useRef<HTMLDivElement>(null);
  const sorted = sortKeys(keys);
  const start = sorted[0]?.time ?? 0;
  const end = Math.max(cycleEnd(sorted, loop), endOf(sorted), start + 1);
  const span = end - start;
  const pct = (t: number) => `${((t - start) / span) * 100}%`;
  const activeIndex = sorted.findIndex((k) => k.id === active);

  // Delete (or Backspace) removes the step being edited, while the dock was the last thing pressed
  const pressedHere = useRef(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const { onDelete } = props;
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      pressedHere.current = !!boxRef.current?.contains(e.target as Node);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (!pressedHere.current || !active) return;
      e.preventDefault();
      onDelete(active);
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [active, onDelete]);

  // dragging along the strip: the playhead follows, a preview
  const timeAt = (clientX: number) => {
    const r = stripRef.current!.getBoundingClientRect();
    return start + Math.min(Math.max((clientX - r.left) / r.width, 0), 1) * span;
  };
  const scrub = (down: ReactPointerEvent<HTMLDivElement>) => {
    if (down.button !== 0 || (down.target as Element).closest('button, .scrub')) return;
    let t = timeAt(down.clientX);
    props.onTime(t);
    pointerDrag(down, {
      onMove: (_d, e) => {
        t = timeAt(e.clientX);
        props.onTime(t);
      },
      onEnd: () => props.onScrubEnd(t),
    });
  };

  const canPlay = sorted.length >= 2;
  const back = loop && canPlay ? returnOf(sorted) : 0;
  const status = active
    ? `Editing the step at ${(sorted[activeIndex].time - start).toFixed(1)} s`
    : playing
      ? 'Playing'
      : canPlay
        ? 'Preview · click a step to edit it'
        : 'Add a step to animate';
  return (
    <div ref={boxRef} className="timeline" role="region" aria-label="Animation steps">
      <div className="tl-bar">
        <button
          type="button"
          className="tl-btn tl-play"
          onClick={() => props.onPlay(!playing)}
          disabled={!canPlay}
          aria-label={playing ? 'Pause' : 'Play'}
          title={canPlay ? (playing ? 'Pause (space)' : 'Play (space)') : 'Add a step to play'}
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
        </button>
        <button
          type="button"
          className="tl-btn"
          aria-pressed={loop}
          onClick={() => props.onLoop(!loop)}
          aria-label="Loop"
          title={loop ? 'Looping: eases back to the first step and round again' : 'Plays once'}
        >
          <LoopIcon />
        </button>
        <span className="tl-time">
          {Math.max(0, time - start).toFixed(1)}
          <span className="tl-of"> / {(end - start).toFixed(1)} s</span>
        </span>
        <span className={`tl-status${active ? ' is-editing' : ''}`}>{status}</span>
        <span className="tl-spacer" />
        <button type="button" className="tl-text-btn" onClick={props.onAdd} title="Add a step after this one: a copy of it, to change">
          + Step
        </button>
        <button type="button" className="tl-text-btn" onClick={props.onClear} disabled={!sorted.length} title="Take every step away: no animation">
          Clear
        </button>
        <button
          type="button"
          className="tl-btn"
          onClick={() => active && props.onDelete(active)}
          disabled={!active}
          aria-label="Delete this step"
          title="Delete this step (Delete)"
        >
          <TrashIcon />
        </button>
        <button type="button" className="tl-btn" onClick={props.onClose} aria-label="Close" title="Close the steps (back to the page as it is)">
          <CloseIcon />
        </button>
      </div>
      <div ref={stripRef} className="tl-strip" onPointerDown={scrub}>
        {/* the time between each step and the next, to set */}
        {sorted.slice(0, -1).map((k, i) => {
          const next = sorted[i + 1];
          return (
            <div key={k.id} className="tl-span" style={{ left: pct(k.time), width: pct(start + next.time - k.time) }}>
              <ScrubInput
                label=""
                value={+(next.time - k.time).toFixed(2)}
                onChange={(s) => props.onDuration(i, s)}
                min={0.1}
                max={60}
                step={0.1}
                unit="s"
              />
            </div>
          );
        })}
        {back > 0 && (
          <div className="tl-span tl-return" style={{ left: pct(endOf(sorted)), width: pct(start + back) }} title="Easing back to step 1, to loop">
            <span>Loop</span>
          </div>
        )}
        {sorted.map((k, i) => (
          <button
            key={k.id}
            type="button"
            className={`tl-step${active === k.id ? ' is-active' : ''}`}
            style={{ left: pct(k.time) }}
            onClick={() => props.onSelect(k.id)}
            aria-label={`Step ${i + 1}, at ${(k.time - start).toFixed(1)} s`}
            title={`The step at ${(k.time - start).toFixed(1)} s: click to edit the page at this moment`}
          />
        ))}
        <span className="tl-playhead" style={{ left: pct(Math.min(Math.max(time, start), end)) }} />
      </div>
    </div>
  );
}
