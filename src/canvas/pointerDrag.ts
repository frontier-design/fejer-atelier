// One way to follow a press-and-drag, for everything that's dragged (pictures, text, handles, the
// line, the page's edges, the panels, the number fields). It can't get stuck to the cursor: it ends
// on release or cancel wherever they happen (it listens on the window, not the element), when the
// pointer capture is lost, when the window loses focus, and on any move with the button no longer
// held, which catches a release the browser never reported.

interface DragOptions {
  /** how far it has gone since the press, in screen px, and the latest event */
  onMove: (d: { x: number; y: number }, e: PointerEvent) => void;
  /** after the release (or the cancel); `moved` is false for a press that never passed the threshold */
  onEnd?: (moved: boolean) => void;
  /** screen px the pointer must travel before it counts as a drag (a click or a double-click less) */
  threshold?: number;
  /** a body class held while dragging, for the cursor and to stop text being selected */
  bodyClass?: string;
}

type Press = { pointerId: number; clientX: number; clientY: number; button: number; currentTarget: EventTarget | null };

export function pointerDrag(down: Press, { onMove, onEnd, threshold = 0, bodyClass = 'resizing' }: DragOptions) {
  if (down.button !== 0) return;
  const id = down.pointerId;
  const el = down.currentTarget instanceof Element ? down.currentTarget : null;
  let moving = threshold === 0;
  let done = false;

  const capture = () => {
    try {
      el?.setPointerCapture(id);
    } catch {
      /* a synthetic or finished pointer: the window listeners carry the drag on their own */
    }
  };
  if (moving) {
    capture();
    document.body.classList.add(bodyClass);
  }

  const end = () => {
    if (done) return;
    done = true;
    window.removeEventListener('pointermove', move, true);
    window.removeEventListener('pointerup', up, true);
    window.removeEventListener('pointercancel', up, true);
    window.removeEventListener('blur', end);
    el?.removeEventListener('lostpointercapture', lost);
    try {
      if (el?.hasPointerCapture(id)) el.releasePointerCapture(id);
    } catch {
      /* already gone */
    }
    document.body.classList.remove(bodyClass);
    onEnd?.(moving);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    // the button's up but the release never came through: finish here
    if ((e.buttons & 1) === 0) return end();
    const d = { x: e.clientX - down.clientX, y: e.clientY - down.clientY };
    if (!moving) {
      if (Math.hypot(d.x, d.y) < threshold) return;
      moving = true;
      capture();
      document.body.classList.add(bodyClass);
    }
    e.preventDefault();
    onMove(d, e);
  };
  const up = (e: PointerEvent) => e.pointerId === id && end();
  const lost = () => moving && end();

  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', up, true);
  window.addEventListener('blur', end);
  el?.addEventListener('lostpointercapture', lost);
}

/** screen px to the page's design px: the page is drawn scaled to fit the window */
export function pageScale(el: Element) {
  const art = el.closest('.art') as HTMLElement | null;
  if (!art) return 1;
  return art.getBoundingClientRect().width / art.offsetWidth || 1;
}
