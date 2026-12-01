import { useEffect, useState } from 'react';
import { useElementSize } from '../hooks/useElementSize';
import { useTween } from '../motion/useTween';
import { BoxPanel } from './BoxControls';
import { EditableText } from './EditableText';
import type { Size } from './layout';
import { TYPE_SIZE, type TextStyle } from './LogoArt';
import { layoutMonogram, type MonogramLetter, type MonogramLetterKey, type MonogramLine } from './monogram';
import './LogoArt.css';

interface MonogramArtProps {
  line: MonogramLine;
  size: Size;
  letters: Record<MonogramLetterKey, MonogramLetter>;
  onLetterChange: (key: MonogramLetterKey, change: Partial<MonogramLetter>) => void;
  /** while an animation shows an in-between: how far it is from compact (0) to stretched (1) */
  stretch?: number;
}

const KEYS: MonogramLetterKey[] = ['f', 'a'];
/** a letter's key as the panel finds it on the page */
const slotOf = (k: MonogramLetterKey) => `mono-${k}`;
const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
const same = <T,>(xs: T[]) => (xs.every((x) => x === xs[0]) ? xs[0] : null);

/**
 * The F/A monogram on the canvas, in design px; its slash eases between compact and stretched. Its two
 * letters are text like any other block: click one (Shift for both) for the same panel of style and
 * size, double-click to change what it says. They can't be removed: the monogram needs both.
 */
export function MonogramArt({ line, size, letters, onLetterChange, stretch: posed }: MonogramArtProps) {
  const [fRef, f] = useElementSize<HTMLParagraphElement>();
  const [aRef, a] = useElementSize<HTMLParagraphElement>();
  const refs = { f: fRef, a: aRef };
  const tweened = useTween(line === 'stretched' ? 1 : 0);
  const stretch = posed ?? tweened;
  const m = layoutMonogram(stretch, size, f, a);
  const hidden = f.w === 0 || a.w === 0 ? 'hidden' : undefined;

  // the letters picked by clicks (Shift adds), the last picked first
  const [selected, setSelected] = useState<MonogramLetterKey[]>([]);
  const primary = selected[0] ?? null;
  const select = (k: MonogramLetterKey, add: boolean) =>
    setSelected((sel) => {
      if (!add) return sel.includes(k) && sel.length > 1 ? [k, ...sel.filter((x) => x !== k)] : [k];
      return sel.includes(k) ? sel.filter((x) => x !== k) : [k, ...sel];
    });
  const changeAll = (change: Partial<MonogramLetter>) => selected.forEach((k) => onLetterChange(k, change));

  // a click anywhere but a letter or the panel lets go; Escape too
  useEffect(() => {
    if (!primary) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.text-box, .box-panel')) setSelected([]);
    };
    const onKey = (e: KeyboardEvent) => !isTyping(e.target) && e.key === 'Escape' && setSelected([]);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  });

  const at = { f: m.f, a: m.a };
  return (
    <div role="img" aria-label={`${letters.f.text}/${letters.a.text}`}>
      <svg className="logo-line" width={size.w} height={size.h} aria-hidden="true">
        <line x1={m.from.x} y1={m.from.y} x2={m.to.x} y2={m.to.y} />
      </svg>
      {KEYS.map((k) => {
        const l = letters[k];
        return (
          <div
            key={k}
            className={`text-box${selected.includes(k) ? ' is-selected' : ''}`}
            data-slot={slotOf(k)}
            style={{ transform: `translate(${at[k].x}px, ${at[k].y}px)`, visibility: hidden }}
            onPointerDown={(e) => select(k, e.shiftKey)}
            onMouseDown={(e) => {
              if (e.shiftKey && !(e.target as HTMLElement).isContentEditable) e.preventDefault();
            }}
          >
            <EditableText
              textRef={refs[k]}
              className={`logo-text-in type-${l.style ?? 'statement'}${l.hyphens ? ' is-hyphenated' : ''}`}
              style={{ fontSize: l.size ?? TYPE_SIZE }}
              value={l.text}
              // a letter can't be emptied: the monogram needs it
              onChange={(text) => onLetterChange(k, { text: text.trim() === '' ? l.text : text })}
            />
          </div>
        );
      })}
      {primary && (
        <BoxPanel
          slot={slotOf(primary)}
          slots={selected.map(slotOf)}
          above={primary === 'a'}
          cols={null}
          canFit={false}
          onAuto={() => {}}
          textStyle={same(selected.map((k) => (letters[k].style ?? 'statement') as TextStyle))}
          onTextStyle={(style) => changeAll({ style })}
          textSize={letters[primary].size ?? TYPE_SIZE}
          sizeMixed={same(selected.map((k) => letters[k].size ?? TYPE_SIZE)) === null}
          onTextSize={(sz) => changeAll({ size: sz })}
          hyphens={selected.every((k) => !!letters[k].hyphens)}
          onHyphens={(on) => changeAll({ hyphens: on })}
        />
      )}
    </div>
  );
}
