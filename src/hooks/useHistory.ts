import { useCallback, useEffect, useRef, useState } from 'react';

/** how many steps back undo can go */
const LIMIT = 200;
/** changes this close together (ms) make one step: typing a size with the arrow keys, say */
const MERGE_MS = 300;

/**
 * Undo and redo over a piece of state kept elsewhere. Every change to `doc` becomes a step, except
 * that the changes of one press-drag-release (a handle dragged, a size scrubbed) and changes in quick
 * succession make a single step. `apply` puts a past state back.
 */
export function useHistory<T>(doc: T, apply: (doc: T) => void) {
  const past = useRef<T[]>([]);
  const future = useRef<T[]>([]);
  const current = useRef(doc);
  const applying = useRef(false);
  const last = useRef({ at: 0, gesture: -1 });
  const gesture = useRef({ id: 0, down: false });
  const [, setVersion] = useState(0);
  const bump = () => setVersion((v) => v + 1);

  // a press starts a gesture; its changes until release are one step
  useEffect(() => {
    const down = () => {
      gesture.current = { id: gesture.current.id + 1, down: true };
    };
    const up = () => {
      gesture.current.down = false;
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
    };
  }, []);

  const key = JSON.stringify(doc);
  useEffect(() => {
    if (applying.current) {
      applying.current = false;
      current.current = doc;
      return;
    }
    if (JSON.stringify(current.current) === key) return;
    const now = performance.now();
    const g = gesture.current;
    const merge = (g.down && last.current.gesture === g.id) || now - last.current.at < MERGE_MS;
    if (!merge) {
      past.current.push(current.current);
      if (past.current.length > LIMIT) past.current.shift();
      future.current = [];
      bump();
    }
    current.current = doc;
    last.current = { at: now, gesture: g.down ? g.id : -1 };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for `doc`
  }, [key]);

  const step = useCallback(
    (from: { current: T[] }, to: { current: T[] }) => {
      const target = from.current.pop();
      if (target === undefined) return;
      to.current.push(current.current);
      applying.current = true;
      // the next change after this is a new step, however soon it comes
      last.current = { at: 0, gesture: -1 };
      apply(target);
      bump();
    },
    [apply],
  );

  const undo = useCallback(() => step(past, future), [step]);
  const redo = useCallback(() => step(future, past), [step]);
  /** a fresh start: no steps back or forward, and the next state (a different board, a file opened)
   * taken as the starting point, not as a step */
  const reset = useCallback(() => {
    past.current = [];
    future.current = [];
    applying.current = true;
    last.current = { at: 0, gesture: -1 };
    bump();
  }, []);
  return { undo, redo, reset, canUndo: past.current.length > 0, canRedo: future.current.length > 0 };
}
