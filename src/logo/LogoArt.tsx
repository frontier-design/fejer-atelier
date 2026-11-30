import { useEffect, useMemo, useState } from 'react';
import { AddBlock, BoxPanel } from './BoxControls';
import { grid, layoutLogo, SLOTS, type Size, type Slot, type TextBoxIn } from './layout';
import { TextBox } from './TextBox';
import './LogoArt.css';

/** the two text styles of the web-1 page, named in the panel: Display ('statement'), Medium in
 * capitals (the logo, the hero's statement, labels, the nav); Text ('body'), Regular in sentence case
 * (running copy). The same size; only the weight, case, spacing and leading differ */
export type TextStyle = 'statement' | 'body';

/** a block at one of the line's ends, as the studio keeps it */
export interface TextSlot {
  on: boolean;
  text: string;
  /** missing in blocks saved before there was a choice: Display */
  style?: TextStyle;
  /** its type size in design px; missing: the studio's 17 */
  size?: number;
  /** its width in columns, once its handle has set one; null fits it to its text */
  cols: number | null;
}

/** the one value a list holds, or null when they differ */
function same<T>(xs: T[]): T | null {
  return xs.every((x) => x === xs[0]) ? xs[0] : null;
}

/** the type size a block starts at, design px: the wordmark's */
export const TYPE_SIZE = 17;
export const TYPE_SIZE_MIN = 6;
export const TYPE_SIZE_MAX = 400;

/** the logo's text, as a block added as the logo starts */
export const LOGO_TEXT = 'Fejér\nAtelier';

interface LogoArtProps {
  size: Size;
  blocks: Record<Slot, TextSlot>;
  onBlockChange: (slot: Slot, change: Partial<TextSlot>) => void;
}

/**
 * The line and the blocks of text at its ends (the logo is one of them), on the canvas in design px,
 * laid out as the web-1 hero. Click a block to select it (its panel can remove it), double-click to
 * edit it, drag its edge to widen it; hover an empty end to add a block there.
 */
export function LogoArt({ size, blocks, onBlockChange }: LogoArtProps) {
  const [sizes, setSizes] = useState<Partial<Record<Slot, Size>>>({});
  const onSize = useMemo(
    () =>
      Object.fromEntries(
        SLOTS.map((slot) => [
          slot,
          (sz: Size) => setSizes((ss) => (ss[slot]?.w === sz.w && ss[slot]?.h === sz.h ? ss : { ...ss, [slot]: sz })),
        ]),
      ) as Record<Slot, (sz: Size) => void>,
    [],
  );
  // the blocks picked by clicks (Shift adds), for the panel, the last picked first; and one just added,
  // to edit straight away
  const [selected, setSelected] = useState<Slot[]>([]);
  const [fresh, setFresh] = useState<Slot | null>(null);
  const g = grid(size);
  const shown = SLOTS.filter((s) => blocks[s].on);

  const ins: Partial<Record<Slot, TextBoxIn>> = {};
  for (const s of shown) ins[s] = { w: sizes[s]?.w ?? 0, h: sizes[s]?.h ?? 0 };
  const at = layoutLogo(size, ins);
  const picked = selected.filter((s) => shown.includes(s));
  const primary = picked[0] ?? null;
  const select = (s: Slot, add: boolean) =>
    setSelected((sel) => {
      if (!add) return sel.includes(s) && sel.length > 1 ? [s, ...sel.filter((x) => x !== s)] : [s];
      // Shift-clicking a selected block takes it out; any other joins, and the panel moves to it
      return sel.includes(s) ? sel.filter((x) => x !== s) : [s, ...sel];
    });
  // a change made in the panel goes to every selected block
  const changeAll = (change: Partial<TextSlot>) => picked.forEach((s) => onBlockChange(s, change));
  const removeAll = () => {
    changeAll({ on: false });
    setSelected([]);
  };
  const add = (s: Slot, text: string) => {
    onBlockChange(s, { on: true, text, cols: null, style: 'statement', size: TYPE_SIZE });
    setSelected([s]);
    // an empty text block goes straight into editing; the logo arrives already written
    setFresh(text === '' ? s : null);
  };

  // a click anywhere but the block or its panel lets go of it; Escape too, and Delete removes it
  useEffect(() => {
    if (!primary) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.text-box, .box-panel')) setSelected([]);
    };
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.isContentEditable || /^(INPUT|TEXTAREA)$/.test(t.tagName)) return;
      if (e.key === 'Escape') setSelected([]);
      else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        removeAll();
      }
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  });

  return (
    <>
      <svg className="logo-line" width={size.w} height={size.h} aria-hidden="true">
        <line x1={at.line.from.x} y1={at.line.from.y} x2={at.line.to.x} y2={at.line.to.y} strokeWidth={1} />
      </svg>
      {shown.map((s) => (
        <TextBox
          key={s}
          box={at.boxes[s]}
          width={blocks[s].cols === null ? null : g.span(g.clamp(blocks[s].cols))}
          // fitting its text, it can grow to the whole width between the margins
          maxWidth={g.span(g.n)}
          text={blocks[s].text}
          textStyle={blocks[s].style ?? 'statement'}
          textSize={blocks[s].size ?? TYPE_SIZE}
          onText={(text) => {
            onBlockChange(s, { text });
            setFresh(null);
          }}
          handle={s === 'foot' ? 'right' : 'left'}
          // the dragged edge goes to the column edge nearest the pointer
          onEdge={(x) => onBlockChange(s, { cols: s === 'foot' ? g.colsFromLeft(x) : g.colsFromRight(x) })}
          onSize={onSize[s]}
          slot={s}
          selected={picked.includes(s)}
          primary={primary === s}
          onSelect={(add) => select(s, add)}
          onFit={() => onBlockChange(s, { cols: null })}
          editNow={fresh === s}
        />
      ))}
      {primary && at.boxes[primary] && (
        <BoxPanel
          slot={primary}
          slots={picked}
          cols={picked.length > 1 ? null : blocks[primary].cols === null ? null : g.clamp(blocks[primary].cols!)}
          // more than one: what they share, or nothing where they differ
          canFit={picked.some((s) => blocks[s].cols !== null)}
          onAuto={() => changeAll({ cols: null })}
          textStyle={same(picked.map((s) => blocks[s].style ?? 'statement'))}
          onTextStyle={(style) => changeAll({ style })}
          textSize={blocks[primary].size ?? TYPE_SIZE}
          sizeMixed={same(picked.map((s) => blocks[s].size ?? TYPE_SIZE)) === null}
          onTextSize={(size) => changeAll({ size })}
          onRemove={removeAll}
        />
      )}
      {SLOTS.filter((s) => !blocks[s].on).map((s) => (
        <AddBlock
          key={s}
          slot={s}
          at={s === 'tip' ? at.line.to : at.line.from}
          onAddText={() => add(s, '')}
          onAddLogo={() => add(s, LOGO_TEXT)}
        />
      ))}
    </>
  );
}
