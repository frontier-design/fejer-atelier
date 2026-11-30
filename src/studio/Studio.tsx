import { CANVAS_MAX, CANVAS_MIN, Workspace } from '../canvas/Workspace';
import { usePersistentState } from '../hooks/usePersistentState';
import { useCallback, useEffect, type CSSProperties } from 'react';
import { useHistory } from '../hooks/useHistory';
import { CanvasGrid } from '../logo/CanvasGrid';
import { LOGO_TEXT, LogoArt, type TextSlot } from '../logo/LogoArt';
import { MonogramArt } from '../logo/MonogramArt';
import { SLOTS, type FreeText, type ImageBlock, type Size, type Slot } from '../logo/layout';
import { DEFAULT_LETTERS, type MonogramLetter, type MonogramLetterKey, type MonogramLine } from '../logo/monogram';
import { EyeIcon, GridIcon, LineWeightIcon, OpenIcon, SaveIcon } from '../panel/icons';
import { chooseDesign, openDesign, saveDesign } from './designFile';
import { ControlPanel, HistoryButtons, IconToggle, IconToggleRow, PanelSection, ScrubRow, SegmentedRow, SelectRow } from '../panel/ControlPanel';
import { ExportRows } from '../panel/ExportRow';

/** which logo is on the canvas: the two-line wordmark or the F/A monogram */
type Logo = 'wordmark' | 'monogram';

/** the page a fresh board starts with, in design px: a social post, 1080 × 1350 (4 : 5) */
const DEFAULT_CANVAS: Size = { w: 1080, h: 1350 };

const LOGOS = [
  ['wordmark', 'Fejér Atelier'],
  ['monogram', 'F/A'],
] as const;
/** the blocks as they start, as the web hero: the statement at the tip, the logo at the foot */
const STATEMENT =
  'Behind every weightless guest experience, a synchronized\ncollective is actively delivering the extraordinary.';
const DEFAULT_BLOCKS: Record<Slot, TextSlot> = {
  tip: { on: true, text: STATEMENT, cols: null, style: 'statement' },
  foot: { on: true, text: LOGO_TEXT, cols: null, style: 'statement' },
};
const isBlocks = (v: unknown): v is Record<Slot, TextSlot> =>
  typeof v === 'object' &&
  v !== null &&
  SLOTS.every((s) => {
    const t = (v as Record<string, TextSlot>)[s];
    return t && typeof t.on === 'boolean' && typeof t.text === 'string' && (t.cols === null || (Number.isInteger(t.cols) && t.cols >= 1 && t.cols <= 12)) &&
      (t.style === undefined || t.style === 'statement' || t.style === 'body') &&
      (t.size === undefined || (typeof t.size === 'number' && t.size >= 1 && t.size <= 1000));
  });
/** blocks saved before widths fitted their text keep their text, but fit it again */
function startingBlocks(): Record<Slot, TextSlot> {
  try {
    const old: unknown = JSON.parse(localStorage.getItem('fejer-brand.blocks') ?? 'null');
    if (isBlocks(old)) {
      // the statement as it was first written, on one line, takes its two-line default
      const fit = (b: TextSlot): TextSlot => ({
        ...b,
        cols: null,
        text: b.text === STATEMENT.replace('\n', ' ') ? STATEMENT : b.text,
      });
      return { tip: fit(old.tip), foot: fit(old.foot) };
    }
  } catch {
    /* no storage, or nothing usable in it */
  }
  return DEFAULT_BLOCKS;
}
const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isImages = (v: unknown): v is ImageBlock[] =>
  Array.isArray(v) &&
  v.every(
    (i) =>
      i &&
      typeof i.id === 'string' &&
      Number.isInteger(i.col) &&
      Number.isInteger(i.span) &&
      typeof i.bleedL === 'boolean' &&
      typeof i.bleedR === 'boolean' &&
      typeof i.top === 'number' &&
      typeof i.bottom === 'number',
  );
const isGeometry = (i: ImageBlock) =>
  i &&
  typeof i.id === 'string' &&
  Number.isInteger(i.col) &&
  Number.isInteger(i.span) &&
  typeof i.bleedL === 'boolean' &&
  typeof i.bleedR === 'boolean' &&
  typeof i.top === 'number' &&
  typeof i.bottom === 'number' &&
  (i.src === undefined || typeof i.src === 'string');
const isFrame = (v: unknown): v is ImageBlock | null => v === null || isGeometry(v as ImageBlock);
const isTexts = (v: unknown): v is FreeText[] =>
  Array.isArray(v) &&
  v.every(
    (t) =>
      t &&
      typeof t.id === 'string' &&
      Number.isInteger(t.col) &&
      typeof t.top === 'number' &&
      typeof t.text === 'string' &&
      (t.cols === null || Number.isInteger(t.cols)),
  );
const isLetters = (v: unknown): v is Record<MonogramLetterKey, MonogramLetter> =>
  typeof v === 'object' &&
  v !== null &&
  (['f', 'a'] as const).every((k) => typeof (v as Record<string, MonogramLetter>)[k]?.text === 'string');
const isPercent = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 100;
/** canvas sizes to start from, in design px, each in its usual orientation. Paper at 96 px an inch,
 * as browsers print */
const PRESETS = {
  web: { name: 'Web · 1280 × 832', w: 1280, h: 832 },
  laptop: { name: 'Laptop · 1440 × 900', w: 1440, h: 900 },
  hd: { name: 'HD · 1920 × 1080', w: 1920, h: 1080 },
  qhd: { name: 'QHD · 2560 × 1440', w: 2560, h: 1440 },
  square: { name: 'Square · 1080 × 1080', w: 1080, h: 1080 },
  post: { name: 'Post · 1080 × 1350', w: 1080, h: 1350 },
  a4: { name: 'A4', w: 794, h: 1123 },
  a3: { name: 'A3', w: 1123, h: 1587 },
  letter: { name: 'Letter', w: 816, h: 1056 },
  tabloid: { name: 'Tabloid', w: 1056, h: 1632 },
} as const;
type Preset = keyof typeof PRESETS;
const PRESET_OPTIONS = Object.entries(PRESETS).map(([k, p]) => [k as Preset | 'custom', p.name] as const);
/** the preset the canvas is, in either orientation */
const presetOf = (c: Size): Preset | 'custom' =>
  (Object.keys(PRESETS) as Preset[]).find((k) => {
    const p = PRESETS[k];
    return (p.w === c.w && p.h === c.h) || (p.w === c.h && p.h === c.w);
  }) ?? 'custom';
const ORIENTATIONS = [
  ['portrait', 'Portrait'],
  ['landscape', 'Landscape'],
] as const;

/** the line's three weights: Thin, the brand's hairline (a pixel on screen at any zoom, as the line
 * always was, and half a page px in exports); Regular, a page px; Bold, two */
const LINE_WEIGHTS = [
  ['thin', <LineWeightIcon weight="thin" />, 'Thin: the hairline'],
  ['regular', <LineWeightIcon weight="regular" />, 'Regular: 1 px'],
  ['bold', <LineWeightIcon weight="bold" />, 'Bold: 2 px'],
] as const;
type LineWeight = (typeof LINE_WEIGHTS)[number][0];
/** each weight's width in the page's px, as exports draw it */
const LINE_WIDTH: Record<LineWeight, string> = { thin: '0.5px', regular: '1px', bold: '2px' };
/** and the least each is drawn on screen, so they stay apart when the page is zoomed out */
const LINE_MIN: Record<LineWeight, string> = { thin: '1px', regular: '1.5px', bold: '2.5px' };
const MONOGRAM_LINES = [
  ['compact', 'Compact'],
  ['stretched', 'Stretched'],
] as const;

const oneOf =
  <T extends string>(options: readonly (readonly [T, ...unknown[]])[]) =>
  (v: unknown): v is T =>
    options.some(([o]) => o === v);
const isCanvas = (v: unknown): v is Size => {
  const s = v as Size;
  const ok = (n: unknown) => typeof n === 'number' && n >= CANVAS_MIN && n <= CANVAS_MAX;
  return typeof v === 'object' && v !== null && ok(s.w) && ok(s.h);
};

export function Studio() {
  const [logo, setLogo] = usePersistentState<Logo>('fejer-brand.logo-kind', 'wordmark', oneOf(LOGOS));
  const [blocks, setBlocks] = usePersistentState('fejer-brand.blocks.v2', startingBlocks, isBlocks);
  const changeBlock = (slot: Slot, change: Partial<TextSlot>) =>
    setBlocks((bs) => ({ ...bs, [slot]: { ...bs[slot], ...change } }));
  const [gridShown, setGridShown] = usePersistentState('fejer-brand.grid', false, isBool);

  // Shift+G shows and hides the grid, as on web-1
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyG' || !e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || e.repeat || isTyping(e.target)) return;
      e.preventDefault();
      setGridShown((g) => !g);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setGridShown]);
  const [monogramLine, setMonogramLine] = usePersistentState<MonogramLine>(
    'fejer-brand.monogram-line',
    'compact',
    oneOf(MONOGRAM_LINES),
  );
  const [canvas, setCanvas] = usePersistentState<Size>('fejer-brand.canvas', DEFAULT_CANVAS, isCanvas);
  // the pictures on the page
  const [images, setImages] = usePersistentState<ImageBlock[]>('fejer-brand.images', [], isImages);
  // text placed freely on the page, and the frame the line's layout keeps to (null: the whole page)
  const [texts, setTexts] = usePersistentState<FreeText[]>('fejer-brand.texts.free', [], isTexts);
  const [frame, setFrame] = usePersistentState<ImageBlock | null>('fejer-brand.line-frame', null, isFrame);
  // the F/A monogram's letters: what each says, its style and size
  const [letters, setLetters] = usePersistentState('fejer-brand.monogram-letters', DEFAULT_LETTERS, isLetters);
  const changeLetter = (k: MonogramLetterKey, change: Partial<MonogramLetter>) =>
    setLetters((ls) => ({ ...ls, [k]: { ...ls[k], ...change } }));
  // the line's opacity, 0–100 %
  const [lineOpacity, setLineOpacity] = usePersistentState('fejer-brand.line-opacity', 100, isPercent);
  // and whether it's shown at all: hiding it keeps its opacity for when it comes back
  const [lineShown, setLineShown] = usePersistentState('fejer-brand.line-shown', true, isBool);
  // and its weight, in the page's px
  const [lineWeight, setLineWeight] = usePersistentState<LineWeight>('fejer-brand.line-weight.v2', 'thin', oneOf(LINE_WEIGHTS));

  // undo and redo cover the board: which logo, its blocks or line, and the canvas size (not the grid,
  // which is a view of it)
  const apply = useCallback(
    (d: { logo: Logo; blocks: Record<Slot, TextSlot>; monogramLine: MonogramLine; canvas: Size; lineOpacity: number; lineShown: boolean; lineWeight: LineWeight; images: ImageBlock[]; texts: FreeText[]; frame: ImageBlock | null; letters: Record<MonogramLetterKey, MonogramLetter> }) => {
      setLogo(d.logo);
      setBlocks(d.blocks);
      setMonogramLine(d.monogramLine);
      setCanvas(d.canvas);
      setLineOpacity(d.lineOpacity);
      setLineShown(d.lineShown);
      setLineWeight(d.lineWeight);
      setImages(d.images);
      setTexts(d.texts);
      setFrame(d.frame);
      setLetters(d.letters);
    },
    [setLogo, setBlocks, setMonogramLine, setCanvas, setLineOpacity, setLineShown, setLineWeight, setImages, setTexts, setFrame, setLetters],
  );
  const doc = { logo, blocks, monogramLine, canvas, lineOpacity, lineShown, lineWeight, images, texts, frame, letters };
  const history = useHistory(doc, apply);

  // ---- designs as files: save the page to a .json file, open one to bring its design back (an
  // undoable step, so opening the wrong one is a ⌘Z away)
  const save = () =>
    saveDesign(doc).catch((e) => {
      console.error(e);
      window.alert('The design couldn’t be saved.');
    });
  const open = (file: File) =>
    openDesign(file)
      .then((d) => {
        // each part taken only if it's sound; anything missing or broken keeps what's on the page
        const take = <T,>(v: unknown, ok: (v: unknown) => v is T, current: T): T => (ok(v) ? v : current);
        apply({
          logo: take(d.logo, oneOf(LOGOS), logo),
          blocks: take(d.blocks, isBlocks, blocks),
          monogramLine: take(d.monogramLine, oneOf(MONOGRAM_LINES), monogramLine),
          canvas: take(d.canvas, isCanvas, canvas),
          lineOpacity: take(d.lineOpacity, isPercent, lineOpacity),
          lineShown: take(d.lineShown, isBool, lineShown),
          lineWeight: take(d.lineWeight, oneOf(LINE_WEIGHTS), lineWeight),
          images: take(d.images, isImages, images),
          texts: take(d.texts, isTexts, texts),
          frame: take(d.frame, isFrame, frame),
          letters: take(d.letters, isLetters, letters),
        });
      })
      .catch((e: Error) => window.alert(e.message));

  // ⌘S saves the design, ⌘O opens one; a design file dropped on the window opens too
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      const k = e.key.toLowerCase();
      if (k === 's') {
        e.preventDefault();
        save();
      } else if (k === 'o') {
        e.preventDefault();
        chooseDesign(open);
      }
    };
    const onDragOver = (e: DragEvent) => {
      if ([...(e.dataTransfer?.items ?? [])].some((i) => i.type === 'application/json')) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      const file = [...(e.dataTransfer?.files ?? [])].find((f) => f.type === 'application/json' || f.name.endsWith('.json'));
      if (!file) return;
      e.preventDefault();
      open(file);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('drop', onDrop);
    };
  });
  const { undo, redo } = history;
  const preset = presetOf(canvas);

  // ⌘Z undoes, ⇧⌘Z (or Ctrl+Y) redoes; while typing, they're the text's own
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod || e.altKey || isTyping(e.target)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((k === 'z' && e.shiftKey) || (k === 'y' && e.ctrlKey && !e.metaKey)) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  return (
    <>
      <Workspace canvas={canvas} onCanvasChange={setCanvas}>
        {(size) => (
          // the line's opacity reaches the line through a CSS variable, on screen and in the export
          <div style={{ display: 'contents', '--line-opacity': lineShown ? lineOpacity / 100 : 0, '--line-width': LINE_WIDTH[lineWeight], '--line-min': LINE_MIN[lineWeight] } as CSSProperties} data-line-weight={lineWeight}>
            {logo === 'wordmark' ? (
              <LogoArt
                blocks={blocks}
                onBlockChange={changeBlock}
                texts={texts}
                onTextsChange={setTexts}
                images={images}
                onImagesChange={setImages}
                frame={frame}
                onFrameChange={setFrame}
                size={size}
              />
            ) : (
              <MonogramArt line={monogramLine} size={size} letters={letters} onLetterChange={changeLetter} />
            )}
            {gridShown && <CanvasGrid width={size.w} />}
          </div>
        )}
      </Workspace>
      <ControlPanel
        header={<HistoryButtons onUndo={undo} onRedo={redo} canUndo={history.canUndo} canRedo={history.canRedo} />}
      >
        <PanelSection title="Design" />
        <div className="cp-actions">
          <button type="button" onClick={save} title={isMac ? 'Save the design as a file (⌘S)' : 'Save the design as a file (Ctrl+S)'}>
            <SaveIcon />
            Save
          </button>
          <button type="button" onClick={() => chooseDesign(open)} title={isMac ? 'Open a design file (⌘O)' : 'Open a design file (Ctrl+O)'}>
            <OpenIcon />
            Open
          </button>
        </div>

        <PanelSection title="Page" />
        <SelectRow
          label="Size"
          // a size dragged or typed by hand shows as Custom
          options={preset === 'custom' ? [['custom', `Custom · ${Math.round(canvas.w)} × ${Math.round(canvas.h)}`], ...PRESET_OPTIONS] : PRESET_OPTIONS}
          value={preset}
          onChange={(k) => {
            if (k !== 'custom') setCanvas({ w: PRESETS[k].w, h: PRESETS[k].h });
          }}
        />
        <SegmentedRow
          label="Orientation"
          options={ORIENTATIONS}
          value={canvas.w > canvas.h ? 'landscape' : 'portrait'}
          // turning it swaps the sides; a square stays as it is
          onChange={(o) => {
            if ((o === 'landscape') !== canvas.w > canvas.h && canvas.w !== canvas.h) setCanvas({ w: canvas.h, h: canvas.w });
          }}
        />

        <PanelSection title="Logo" />
        <SegmentedRow label="Version" options={LOGOS} value={logo} onChange={setLogo} />

        <PanelSection title="Line" />
        {logo === 'monogram' && (
          <SegmentedRow label="Length" options={MONOGRAM_LINES} value={monogramLine} onChange={setMonogramLine} />
        )}
        <SegmentedRow label="Weight" options={LINE_WEIGHTS} value={lineWeight} onChange={setLineWeight} />
        <ScrubRow
          label="Opacity"
          value={lineOpacity}
          onChange={setLineOpacity}
          min={0}
          max={100}
          unit="%"
          before={
            <IconToggle
              on={lineShown}
              onChange={setLineShown}
              icon={<EyeIcon off={!lineShown} />}
              title={lineShown ? 'Hide the line' : 'Show the line'}
            />
          }
        />

        <PanelSection title="Guides" />
        <IconToggleRow
          label="Grid"
          on={gridShown}
          onChange={setGridShown}
          icon={<GridIcon />}
          title={gridShown ? 'Hide the grid (⇧G)' : 'Show the grid (⇧G)'}
        />

        <PanelSection title="Export" />
        <ExportRows />
      </ControlPanel>
    </>
  );
}
