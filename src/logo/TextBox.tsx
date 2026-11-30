import { useEffect, type PointerEvent as ReactPointerEvent } from 'react';
import { useElementSize } from '../hooks/useElementSize';
import { EditableText } from './EditableText';
import { GRID, type Box, type Size } from './layout';
import type { TextStyle } from './LogoArt';

interface TextBoxProps {
  box: Box | undefined;
  text: string;
  textStyle: TextStyle;
  /** its type size, design px */
  textSize: number;
  onText: (text: string) => void;
  /** which edge its handle is on: the side away from the margin it hangs from */
  handle: 'left' | 'right';
  /** where a handle drag has the pointer, across the canvas in design px; snapped to a column edge */
  onEdge: (x: number) => void;
  /** its size as set, for the layout */
  onSize: (size: Size) => void;
  /** a width set by its handle; without one it fits its text, up to `maxWidth` */
  width: number | null;
  maxWidth: number;
  selected: boolean;
  /** a double-click on its handle: back to fitting its text */
  onFit: () => void;
  /** start editing as soon as it appears */
  editNow?: boolean;
  /** a click on it selects it, for its own panel; with Shift, alongside those already selected */
  onSelect: (add: boolean) => void;
  /** which end it's at, for the panel to find it on the screen */
  slot: string;
  /** the selected block the panel sits by */
  primary: boolean;
}

/** a text box on the canvas: click to select it, double-click to edit. It fits its text until its edge
 * handle is dragged, which sets its width in columns; double-clicking the handle fits it again */
export function TextBox({ box, text, textStyle, textSize, onText, handle, onEdge, onSize, width, maxWidth, selected, onSelect, onFit, editNow, slot, primary }: TextBoxProps) {
  const [ref, size] = useElementSize<HTMLParagraphElement>();
  useEffect(() => onSize(size), [size, onSize]);

  const drag = (down: ReactPointerEvent<HTMLDivElement>) => {
    if (down.button !== 0) return;
    down.preventDefault();
    const el = down.currentTarget;
    el.setPointerCapture(down.pointerId);
    document.body.classList.add('resizing');
    // the pointer in the canvas's design px (the canvas is scaled to fit), less where on the handle it
    // was grabbed, so the edge doesn't jump on the first move
    const canvas = el.parentElement!.offsetParent as HTMLElement;
    const toDesign = (clientX: number) => {
      const r = canvas.getBoundingClientRect();
      return (clientX - r.left) / (r.width / canvas.offsetWidth || 1);
    };
    const edge0 = (box?.x ?? 0) + (handle === 'right' ? size.w : 0);
    const grab = toDesign(down.clientX) - edge0;
    // a press that doesn't travel (a click, or half a double-click) leaves the width as it is
    let moved = false;
    const move = (e: PointerEvent) => {
      if (!moved && Math.abs(e.clientX - down.clientX) < 3) return;
      moved = true;
      onEdge(toDesign(e.clientX) - grab);
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      document.body.classList.remove('resizing');
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  return (
    <div
      className={`text-box${selected ? ' is-selected' : ''}${primary ? ' is-primary' : ''}`}
      data-slot={slot}
      // with Shift, the click adds it to the selection (or takes it out)
      onPointerDown={(e) => onSelect(e.shiftKey)}
      // and Shift doesn't stretch a text highlight across the page
      onMouseDown={(e) => {
        if (e.shiftKey && !(e.target as HTMLElement).isContentEditable) e.preventDefault();
      }}
      style={{
        width: width ?? 'max-content',
        maxWidth,
        transform: box ? `translate(${box.x}px, ${box.y}px)` : undefined,
        visibility: box && size.h > 0 ? undefined : 'hidden',
      }}
    >
      <EditableText
        textRef={ref}
        className={`logo-text-in type-${textStyle}`}
        style={{ fontSize: textSize }}
        value={text}
        onChange={onText}
        placeholder="Text"
        editNow={editNow}
      />
      <div
        className={`text-box-handle text-box-handle-${handle}`}
        role="separator"
        aria-label="Text box width"
        // centred in the gutter beside the box, with room to grab
        style={{ [handle]: -GRID.gutter / 2 - 7 }}
        onPointerDown={drag}
        onDoubleClick={onFit}
      />
    </div>
  );
}
