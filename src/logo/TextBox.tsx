import { useLayoutEffect, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { pageScale, pointerDrag } from '../canvas/pointerDrag';
import { useElementSize } from '../hooks/useElementSize';
import { EditableText } from './EditableText';
import { GRID, type Box, type Size } from './layout';
import type { TextStyle } from './LogoArt';
import { lineAt, measureLines, type Rise } from './riseLines';

interface TextBoxProps {
  box: Box | undefined;
  text: string;
  textStyle: TextStyle;
  /** long words broken across lines with a hyphen */
  hyphens: boolean;
  /** its type size, design px */
  textSize: number;
  /** faded, 0–1, while an animation brings it in or takes it out */
  opacity?: number;
  /** an animation bringing it in or taking it out: line by line, as web-1's text */
  rise?: Rise | null;
  onText: (text: string) => void;
  /** where a handle drag has taken a side (left or right), across the canvas in design px; the owner
   * snaps it to a column edge */
  onEdge: (side: 'left' | 'right', x: number) => void;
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
  /** a drag on the block starting (with Option: `copy`): what follows the pointer, in design px since
   * the press, or nothing if it doesn't move (a block at a line end, dragged without Option) */
  onDragStart?: (copy: boolean) => ((d: { x: number; y: number }) => void) | null;
  /** a drag let go */
  onDragEnd?: () => void;
}

/** a text box on the canvas: click to select it, double-click to edit. It fits its text until a side's
 * handle is dragged (there's one each side), which sets its width in columns; double-clicking a handle
 * fits it again */
export function TextBox({ box, text, textStyle, hyphens, textSize, opacity = 1, rise = null, onText, onEdge, onSize, width, maxWidth, selected, onSelect, onFit, editNow, slot, primary, onDragStart, onDragEnd }: TextBoxProps) {
  const [ref, size] = useElementSize<HTMLParagraphElement>();
  // before the frame is drawn, so a block that has just appeared is laid out with its size at once
  useLayoutEffect(() => onSize(size), [size, onSize]);

  // coming in or going out: the lines it's set in, each drawn in its own mask over the text (which
  // stays, unseen, to hold the layout); measured afresh whenever the setting changes
  const [lines, setLines] = useState<{ text: string[]; x: number; y: number } | null>(null);
  const rising = rise !== null;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!rising || !el) {
      setLines(null);
      return;
    }
    setLines({ text: measureLines(el), x: el.offsetLeft, y: el.offsetTop });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the ref is read, not watched
  }, [rising, text, textStyle, hyphens, textSize, width, maxWidth, size.w]);

  const drag = (side: 'left' | 'right') => (down: ReactPointerEvent<HTMLDivElement>) => {
    if (down.button !== 0) return;
    down.preventDefault();
    down.stopPropagation();
    // from where the side was, by how far the pointer goes, so the edge doesn't jump; a press that
    // doesn't travel (a click, or half a double-click) leaves the width as it is
    const scale = pageScale(down.currentTarget);
    const edge0 = (box?.x ?? 0) + (side === 'right' ? size.w : 0);
    pointerDrag(down, { threshold: 3, onMove: (d) => onEdge(side, edge0 + d.x / scale) });
  };

  return (
    <div
      className={`text-box${selected ? ' is-selected' : ''}${primary ? ' is-primary' : ''}`}
      data-slot={slot}
      // with Shift, the click adds it to the selection (or takes it out)
      onPointerDown={(e) => {
        const target = e.target as HTMLElement;
        if (target.isContentEditable || target.closest('.text-box-handle')) return;
        // a click only selects (with Shift, alongside the others); a double-click edits; a drag moves a
        // free block, and with Option leaves it and moves a copy
        onSelect(e.shiftKey);
        if (!onDragStart || e.shiftKey || e.button !== 0) return;
        const scale = pageScale(e.currentTarget);
        const copy = e.altKey;
        let follow: ((d: { x: number; y: number }) => void) | null | undefined;
        pointerDrag(e, {
          threshold: 3,
          onMove: (d) => {
            if (follow === undefined) follow = onDragStart(copy);
            follow?.({ x: d.x / scale, y: d.y / scale });
          },
          onEnd: () => onDragEnd?.(),
        });
      }}
      // and Shift doesn't stretch a text highlight across the page
      onMouseDown={(e) => {
        if (e.shiftKey && !(e.target as HTMLElement).isContentEditable) e.preventDefault();
      }}
      style={{
        width: width ?? 'max-content',
        maxWidth,
        transform: box ? `translate(${box.x}px, ${box.y}px)` : undefined,
        visibility: box && size.h > 0 ? undefined : 'hidden',
        opacity: opacity < 1 ? opacity : undefined,
      }}
    >
      <EditableText
        textRef={ref}
        className={`logo-text-in type-${textStyle}${hyphens ? ' is-hyphenated' : ''}`}
        style={{ fontSize: textSize, visibility: rise && lines ? 'hidden' : undefined }}
        value={text}
        onChange={onText}
        placeholder="Text"
        editNow={editNow}
      />
      {rise && lines && (
        <div
          className={`text-lines type-${textStyle}`}
          style={{ fontSize: textSize, transform: `translate(${lines.x}px, ${lines.y}px)` }}
          aria-hidden="true"
        >
          {lines.text.map((line, i) => {
            const at = lineAt(i, lines.text.length, rise);
            return (
              <span key={i} className="ln">
                <span className="ln-in" style={{ transform: `translate3d(0, ${(1 - at.y) * 110}%, 0)`, opacity: at.o } as CSSProperties}>
                  {line}
                </span>
              </span>
            );
          })}
        </div>
      )}
      {(['left', 'right'] as const).map((side) => (
        <div
          key={side}
          className={`text-box-handle text-box-handle-${side}`}
          role="separator"
          aria-label={`Text box width, ${side} side`}
          // centred in the gutter beside the box, its grab area the same on screen however far the page
          // is zoomed out
          style={{ [side]: `calc(${-GRID.gutter / 2}px - 7px * var(--inv-scale, 1))` }}
          onPointerDown={drag(side)}
          onDoubleClick={onFit}
        />
      ))}
    </div>
  );
}
