import { CANVAS_MAX, CANVAS_MIN, Workspace } from '../canvas/Workspace';
import { usePersistentState } from '../hooks/usePersistentState';
import { useTween } from '../motion/useTween';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import { exportVideo } from '../export/exportVideo';
import { cycleEnd, endOf, largestCanvas, poseAt, sortKeys, type AnimState, type Keyframe } from './animation';
import { Timeline, TIMELINE_ROOM } from './Timeline';
import { useHistory } from '../hooks/useHistory';
import { CanvasGrid } from '../logo/CanvasGrid';
import { LOGO_TEXT, LogoArt, TYPE_SIZE, type TextSlot } from '../logo/LogoArt';
import { SLOTS, type FreeText, type ImageBlock, type Size, type Slot } from '../logo/layout';
import { DEFAULT_LETTERS, type MonogramLetter, type MonogramLetterKey, type MonogramLine } from '../logo/monogram';
import { EyeIcon, GridIcon, InkIcon, LayoutIcon, OpenIcon, SaveIcon, TimelineIcon } from '../panel/icons';
import { chooseDesign, openDesign, saveDesign } from './designFile';
import { ControlPanel, HistoryButtons, IconToggleRow, PanelSection, SegmentedRow, SelectRow } from '../panel/ControlPanel';
import { ExportRows } from '../panel/ExportRow';
import { layoutPreset, type LayoutPreset } from './presets';
import { motionKeys, type MotionPreset } from './motionPresets';

/** the logo's version, in whatever layout is on the page: the wordmark alone at its end of the line;
 * F/A, F at the line's top end and A at its foot, the line itself the slash (in the wordmark's type);
 * or the wordmark with the info (the statement) at the line's other end */
type Logo = 'wordmark' | 'monogram' | 'info';

/** the page a fresh board starts with, in design px: a social post, 1080 × 1350 (4 : 5) */
const DEFAULT_CANVAS: Size = { w: 1080, h: 1350 };

const LOGOS = [
  ['wordmark', 'Fejér Atelier'],
  ['monogram', 'F/A'],
  ['info', 'With info'],
] as const;
/** type sizes to start from, design px, for every block on the page at once: S the wordmark's own,
 * M the layouts', L a step up again (each about a third larger). A block's own size field still sets
 * any size in between */
const TYPE_PRESETS = [
  ['s', 'S', 17],
  ['m', 'M', 23],
  ['l', 'L', 31],
] as const;
type TypePreset = (typeof TYPE_PRESETS)[number][0];
/** the two logos to choose from; the wordmark's info (off, or at one end of the line) is its own row */
const VERSIONS = [
  ['wordmark', 'Fejér Atelier'],
  ['monogram', 'F/A'],
] as const;
/** the wordmark's info: none, or at the line's top end, or at its foot */
const INFO_PLACES = [
  ['off', 'Off'],
  ['top', 'Top'],
  ['bottom', 'Bottom'],
] as const;
const normText = (t: string) => t.replace(/\s+/g, ' ').trim().toLowerCase();
/** the end of the line the logo is at: the block saying the logo; the foot if neither does */
const logoSlotOf = (bs: Record<Slot, TextSlot>): Slot =>
  SLOTS.find((s) => bs[s].on && normText(bs[s].text) === normText(LOGO_TEXT)) ??
  // (hidden, as at the start of an animation: still the block saying it)
  SLOTS.find((s) => normText(bs[s].text) === normText(LOGO_TEXT)) ??
  'foot';
/** the blocks with the logo's on, saying the logo (choosing a version that shows the logo alone) */
const withLogoOn = (bs: Record<Slot, TextSlot>): Record<Slot, TextSlot> => {
  const at = logoSlotOf(bs);
  return bs[at].on && normText(bs[at].text) === normText(LOGO_TEXT) ? bs : { ...bs, [at]: { ...bs[at], on: true, text: LOGO_TEXT } };
};
/** the blocks as a version shows them: with info, as they are; the wordmark, only the logo's block;
 * F/A, F at the top end and A at the foot, both in the logo's type */
function blocksFor(version: Logo, bs: Record<Slot, TextSlot>): Record<Slot, TextSlot> {
  if (version === 'info') return bs;
  const logoAt = logoSlotOf(bs);
  const other: Slot = logoAt === 'tip' ? 'foot' : 'tip';
  // the logo's block as it is, on or off (an animation can bring it in), in its type
  const type = { ...bs[logoAt], cols: null };
  if (version === 'monogram') return { tip: { ...type, text: 'F' }, foot: { ...type, text: 'A' } };
  return { ...bs, [logoAt]: { ...type, text: LOGO_TEXT }, [other]: { ...bs[other], on: false } } as Record<Slot, TextSlot>;
}
/** the blocks as they start, as the web hero: the statement at the tip, the logo at the foot */
const STATEMENT =
  'Behind every weightless guest experience, a synchronized\ncollective is actively visioning the extraordinary.';
/** the statement as it was first written ('delivering'): a block still saying it takes the new one */
const OLD_STATEMENT = 'Behind every weightless guest experience, a synchronized collective is actively delivering the extraordinary.';
const sameWords = (a: string, b: string) => a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();
/** a block saying the old statement says the new one, its line breaks kept where they fall the same */
const renewed = (b: TextSlot): TextSlot =>
  sameWords(b.text, OLD_STATEMENT) ? { ...b, text: b.text.replace(/delivering/i, (w) => (w[0] === 'D' ? (w === 'DELIVERING' ? 'VISIONING' : 'Visioning') : 'visioning')) } : b;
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
/** a state as text, its keys in order, so two states alike compare alike however they were built (and a
 * missing textHidden is the same as false) */
const sameShape = (v: unknown): string =>
  JSON.stringify(v, (_k, x) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(Object.keys(x).filter((k) => !(k === 'textHidden' && !x[k])).sort().map((k) => [k, x[k]]))
      : x,
  );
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
const isKeys = (v: unknown): v is Keyframe[] =>
  Array.isArray(v) &&
  v.every(
    (k) =>
      k &&
      typeof k.id === 'string' &&
      typeof k.time === 'number' &&
      k.state &&
      isBlocks(k.state.blocks) &&
      isTexts(k.state.texts) &&
      isImages(k.state.images) &&
      isFrame(k.state.frame),
  );
const isPercent = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 100;
/** the formats a page is made for, named by where it goes, in design px: the platforms first, then
 * paper and other sizes. Paper at 96 px an inch, as browsers print */
const PRESETS = {
  post: { name: 'Instagram post · 1080 × 1350', w: 1080, h: 1350 },
  square: { name: 'Instagram square · 1080 × 1080', w: 1080, h: 1080 },
  story: { name: 'Story / Reel · 1080 × 1920', w: 1080, h: 1920 },
  linkedin: { name: 'LinkedIn post · 1200 × 627', w: 1200, h: 627 },
  banner: { name: 'LinkedIn banner · 1584 × 396', w: 1584, h: 396 },
  slide: { name: 'Presentation · 1920 × 1080', w: 1920, h: 1080 },
  website: { name: 'Website · 1440 × 900', w: 1440, h: 900 },
  a4: { name: 'A4 · 794 × 1123', w: 794, h: 1123 },
  a3: { name: 'A3 · 1123 × 1587', w: 1123, h: 1587 },
  web: { name: 'Web · 1280 × 832', w: 1280, h: 832 },
  qhd: { name: 'QHD · 2560 × 1440', w: 2560, h: 1440 },
  letter: { name: 'Letter · 816 × 1056', w: 816, h: 1056 },
  tabloid: { name: 'Tabloid · 1056 × 1632', w: 1056, h: 1632 },
} as const;
type Preset = keyof typeof PRESETS;
const PRESET_OPTIONS = Object.entries(PRESETS).map(([k, p]) => [k as Preset | 'custom', p.name] as const);
/** the format the page is, exactly (turned, it's a size of its own) */
const presetOf = (c: Size): Preset | 'custom' =>
  (Object.keys(PRESETS) as Preset[]).find((k) => PRESETS[k].w === c.w && PRESETS[k].h === c.h) ?? 'custom';
const ORIENTATIONS = [
  ['portrait', 'Portrait'],
  ['landscape', 'Landscape'],
] as const;

/** the weights the line could once be set to, kept only so designs and keyframes saved with one
 * still open; the line's weight now follows its type (see lineWidth) */
const LINE_WEIGHTS = [['thin'], ['regular'], ['bold']] as const;
type LineWeight = (typeof LINE_WEIGHTS)[number][0];
/** the line's weight, design px: in step with the type it joins, a pixel for every 17 px of type (the
 * wordmark's own size), so on any page and at any type size it holds the same relation to the letters */
const lineWidth = (typeSizes: number[]) => {
  const avg = typeSizes.length ? typeSizes.reduce((a, b) => a + b, 0) / typeSizes.length : 17;
  return avg / 17;
};
/** the type and the line together: black, or white (over a dark picture) */
const INKS = [
  ['black', <InkIcon />, 'Black type and line'],
  ['white', <InkIcon white />, 'White type and line'],
] as const;
type Ink = (typeof INKS)[number][0];
/** the colour between black (0) and white (1), as an animation passes from one to the other */
const inkColor = (w: number) => {
  const c = Math.round(33 + (255 - 33) * Math.min(Math.max(w, 0), 1));
  return `rgb(${c}, ${c}, ${c})`;
};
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
  const [logo, setLogo] = usePersistentState<Logo>('fejer-brand.logo-version', 'info', oneOf(LOGOS));
  const [blocks, setBlocks] = usePersistentState('fejer-brand.blocks.v2', startingBlocks, isBlocks);
  // the statement's old wording, saved on this page before it changed, takes the new
  useEffect(() => {
    if (SLOTS.some((s) => renewed(blocks[s]) !== blocks[s])) setBlocks((bs) => ({ tip: renewed(bs.tip), foot: renewed(bs.foot) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on opening
  }, []);
  /** a change to a block on the page; showing the logo alone, its text is the version's (only its type
   * changes) and it can't be removed, and text added at the line's other end brings the info back */
  const changeBlock = (slot: Slot, change: Partial<TextSlot>) => {
    let c = change;
    let at = slot;
    if (logo === 'monogram') {
      // F and A share the logo's type: a change to either is a change to it; they can't be retyped
      const { text: _text, on, ...rest } = c;
      if (on === false) return;
      c = rest;
      at = logoSlotOf(blocks);
    } else if (logo === 'wordmark') {
      if (slot === logoSlotOf(blocks)) {
        const { text: _text, on, ...rest } = c;
        if (on === false) return;
        c = rest;
      } else if (c.on) setLogo('info');
    }
    setBlocks((bs) => ({ ...bs, [at]: { ...bs[at], ...c } }));
  };
  /** the info to the line's top end or its foot: the two ends' blocks change places */
  const infoAt: 'top' | 'bottom' = logoSlotOf(blocks) === 'tip' ? 'bottom' : 'top';
  /** the wordmark's info off, or on at one end (the two ends' blocks change places to move it) */
  const placeInfo = (place: 'off' | 'top' | 'bottom') => {
    if (place === 'off') {
      setBlocks(withLogoOn);
      return setLogo('wordmark');
    }
    setLogo('info');
    setBlocks((bs) => {
      // the info's block on (with the statement, if it was empty), then at the end asked for
      const logoAt = logoSlotOf(bs);
      const other: Slot = logoAt === 'tip' ? 'foot' : 'tip';
      const info = bs[other].on && bs[other].text.trim() ? bs[other] : { ...bs[other], on: true, text: bs[other].text.trim() || STATEMENT };
      const placed = { ...bs, [other]: info } as Record<Slot, TextSlot>;
      return (other === 'tip' ? 'top' : 'bottom') === place ? placed : { tip: placed.foot, foot: placed.tip };
    });
  };
  // the wordmark's info as it was last set, for coming back to the wordmark from F/A
  const lastWordmark = useRef<Logo>(logo === 'monogram' ? 'info' : logo);
  if (logo !== 'monogram') lastWordmark.current = logo;
  const chooseVersion = (v: 'wordmark' | 'monogram') => {
    setBlocks(withLogoOn);
    setLogo(v === 'monogram' ? 'monogram' : lastWordmark.current);
  };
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
  // the line's opacity, 0–100 %
  const [lineOpacity, setLineOpacity] = usePersistentState('fejer-brand.line-opacity', 100, isPercent);
  // and whether it's shown at all: hiding it keeps its opacity for when it comes back
  const [lineShown, setLineShown] = usePersistentState('fejer-brand.line-shown', true, isBool);
  // and its weight, in the page's px
  const [lineWeight, setLineWeight] = usePersistentState<LineWeight>('fejer-brand.line-weight.v2', 'thin', oneOf(LINE_WEIGHTS));
  // and the type's and the line's colour
  const [ink, setInk] = usePersistentState<Ink>('fejer-brand.ink', 'black', oneOf(INKS));

  // ---- the animation: keyframes of the page, a playhead, and whether it's playing or looping. A
  // keyframe picked on the timeline is the page itself (edits go into it); otherwise, with the
  // timeline open, the page shows the animation at the playhead
  const [timelineOn, setTimelineOn] = usePersistentState('fejer-brand.timeline', false, isBool);
  const [keys, setKeys] = usePersistentState<Keyframe[]>('fejer-brand.keyframes', [], isKeys);
  const [loop, setLoop] = usePersistentState('fejer-brand.loop', true, isBool);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  // rendering the animation to a video: the page runs through it frame by frame, and the export
  // button shows how far it's got
  const [rendering, setRendering] = useState(false);
  const [videoProgress, setVideoProgress] = useState<string | null>(null);
  // F/A between compact and stretched, eased when it's switched
  const monogramStretch = useTween(monogramLine === 'stretched' ? 1 : 0);
  // a keyframe picked on the timeline may hold its text unseen (an animation's start, see motionPresets)
  const [textHidden, setTextHidden] = useState(false);
  const animState: AnimState = { blocks, texts, images, frame, lineOpacity, lineShown, lineWeight, ink, monogramLine, canvas, textHidden };
  const showKey = (k: Keyframe) => {
    setBlocks(k.state.blocks);
    setTexts(k.state.texts);
    setImages(k.state.images);
    setFrame(k.state.frame);
    setLineOpacity(k.state.lineOpacity);
    setLineShown(k.state.lineShown);
    if (oneOf(LINE_WEIGHTS)(k.state.lineWeight)) setLineWeight(k.state.lineWeight);
    setInk(oneOf(INKS)(k.state.ink) ? k.state.ink : 'black');
    if (oneOf(MONOGRAM_LINES)(k.state.monogramLine)) setMonogramLine(k.state.monogramLine);
    setTextHidden(!!k.state.textHidden);
    if (k.state.canvas && isCanvas(k.state.canvas)) setCanvas(k.state.canvas);
    setActiveKey(k.id);
    setTime(k.time);
  };
  // a picture is one picture all through the animation: one chosen (or replaced, or taken out) for a block
  // on the page, in whatever step, is the picture of that block in every step
  useEffect(() => {
    const srcOf = new Map(images.map((i) => [i.id, i.src]));
    setKeys((ks) => {
      let changed = false;
      const next = ks.map((k) => {
        if (!k.state.images.some((i) => srcOf.has(i.id) && srcOf.get(i.id) !== i.src)) return k;
        changed = true;
        return { ...k, state: { ...k.state, images: k.state.images.map((i) => (srcOf.has(i.id) ? { ...i, src: srcOf.get(i.id) } : i)) } };
      });
      return changed ? next : ks;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the page's pictures change
  }, [images]);
  // out of a keyframe, the text is always seen
  useEffect(() => {
    if (!activeKey) setTextHidden(false);
  }, [activeKey]);
  // edits to the page while a keyframe is picked go into that keyframe
  const animKey = JSON.stringify(animState);
  useEffect(() => {
    if (!activeKey || playing) return;
    // (a step a preset wrote, changed here, becomes the designer's own: a preset asks before replacing it)
    const now = sameShape(animState);
    setKeys((ks) => ks.map((k) => (k.id === activeKey && sameShape(k.state) !== now ? { ...k, state: animState, preset: false } : k)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- animKey stands for animState
  }, [animKey, activeKey, playing]);
  const snapT = (t: number) => Math.max(0, +(Math.round(t / 0.05) * 0.05).toFixed(2));
  /** the keyframe nearest a time */
  const nearestKey = (t: number) =>
    keys.reduce<Keyframe | null>((a, k) => (!a || Math.abs(k.time - t) < Math.abs(a.time - t) ? k : a), null);
  /** the steps at these gaps (seconds from each to the next), from the first step's time */
  const respace = (ordered: Keyframe[], gaps: number[]) => {
    let t = ordered[0]?.time ?? 0;
    return ordered.map((k, i) => {
      const at = { ...k, time: snapT(t) };
      t += gaps[i] ?? 0;
      return at;
    });
  };
  const gapsOf = (ordered: Keyframe[]) => ordered.slice(0, -1).map((k, i) => ordered[i + 1].time - k.time);
  /** a new step after the one being edited (or the last, or the page itself with none), a copy of it
   * a second on, the steps after it moved along; it's shown, to change */
  const addStep = () => {
    const ordered = sortKeys(keys);
    const base = ordered.find((k) => k.id === activeKey) ?? ordered[ordered.length - 1];
    const id = crypto.randomUUID();
    if (!base) {
      const first: Keyframe = { id, time: 0, state: animState };
      setKeys([first]);
      showKey(first);
      return;
    }
    const i = ordered.indexOf(base);
    const gaps = gapsOf(ordered);
    const step: Keyframe = { id, time: base.time, state: base.state };
    const next = respace([...ordered.slice(0, i + 1), step, ...ordered.slice(i + 1)], [...gaps.slice(0, i), 1, ...gaps.slice(i)]);
    setKeys(next);
    showKey(next.find((k) => k.id === id)!);
  };
  /** a step taken out, the time to it (or from it, for the first) going with it */
  const deleteStep = (id: string) => {
    const ordered = sortKeys(keys);
    const i = ordered.findIndex((k) => k.id === id);
    if (i < 0) return;
    const gaps = gapsOf(ordered);
    gaps.splice(i === 0 ? 0 : i - 1, 1);
    setKeys(respace(ordered.filter((k) => k.id !== id), gaps));
    if (activeKey === id) setActiveKey(null);
  };
  /** the time from step `index` to the next set, the steps after it moved along */
  const setStepGap = (index: number, seconds: number) => {
    const ordered = sortKeys(keys);
    const gaps = gapsOf(ordered);
    gaps[index] = seconds;
    const next = respace(ordered, gaps);
    setKeys(next);
    const shown = next.find((k) => k.id === activeKey);
    if (shown) setTime(shown.time);
  };
  const selectStep = (id: string) => {
    const k = keys.find((x) => x.id === id);
    if (k) {
      setPlaying(false);
      showKey(k);
    }
  };
  // scrubbing let go on (or very near) a step picks it, to edit
  const scrubEnd = (t: number) => {
    const k = nearestKey(t);
    if (k && Math.abs(k.time - t) < 0.08) showKey(k);
  };
  // a click on the page while it previews the animation makes it editable again: the step nearest the
  // playhead is shown, to edit (nothing is added: a step is added only with + Step)
  useEffect(() => {
    if (!(timelineOn && !activeKey && keys.length > 0)) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.workspace .art')) return;
      setPlaying(false);
      const k = nearestKey(timeRef.current);
      if (k) showKey(k);
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  });
  const scrubTo = (t: number) => {
    setActiveKey(null);
    setTime(t);
  };
  const play = (on: boolean) => {
    if (on) {
      setActiveKey(null);
      const ks = sortKeys(keys);
      if (ks.length && time >= cycleEnd(ks, loop)) setTime(ks[0].time);
    }
    setPlaying(on);
  };
  // playing: the playhead runs from the first keyframe to the last, round again if looping, else it
  // stops on the last
  const timeRef = useRef(time);
  timeRef.current = time;
  useEffect(() => {
    if (!playing) return;
    const ks = sortKeys(keys);
    if (ks.length < 2) return setPlaying(false);
    const start = ks[0].time;
    // looping, a round runs on past the last keyframe, easing back to the first
    const end = cycleEnd(ks, loop);
    let last = performance.now();
    let raf = 0;
    const step = (now: number) => {
      let next = timeRef.current + (now - last) / 1000;
      last = now;
      if (next >= end) {
        if (loop && end > start) next = start + ((next - start) % (end - start));
        else {
          timeRef.current = endOf(ks);
          setTime(endOf(ks));
          setPlaying(false);
          return;
        }
      }
      timeRef.current = next;
      setTime(next);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, keys, loop]);
  // the page shows the animation while the timeline's open, no keyframe is picked and there's one to show
  const posing = (timelineOn || rendering) && !activeKey && keys.length > 0;

  /** the animation, first keyframe to last at 30 frames a second, to an MP4 */
  const exportMp4 = async (scale: number, transparent: boolean, alphaFormat: 'mov' | 'webm') => {
    const art = document.querySelector<HTMLElement>('.workspace .art');
    const ks = sortKeys(keys);
    if (!art || ks.length < 2) return;
    const before = { time, activeKey };
    const fps = 30;
    const start = ks[0].time;
    // looping, a full round, back to the first keyframe (its frame left off, so the video loops on
    // itself without a repeat); else first keyframe to last
    const frames = loop ? Math.max(2, Math.round((cycleEnd(ks, true) - start) * fps)) : Math.max(2, Math.round((endOf(ks) - start) * fps) + 1);
    setPlaying(false);
    flushSync(() => {
      setActiveKey(null);
      setRendering(true);
    });
    // a frame is ready once React has drawn it and the browser has laid it out (two frames on)
    const settle = () =>
      Promise.race([
        new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
        new Promise<void>((r) => setTimeout(r, 120)),
      ]);
    try {
      return await exportVideo({
        transparent,
        alphaFormat,
        art,
        frameSize: largestCanvas(ks, canvas),
        frames,
        fps,
        scale,
        baseName: 'fejer-atelier',
        seek: async (i) => {
          flushSync(() => setTime(start + i / fps));
          await settle();
        },
        onProgress: (done, of) => setVideoProgress(`Rendering ${Math.round((done / of) * 100)}%`),
      });
    } finally {
      setRendering(false);
      setVideoProgress(null);
      setTime(before.time);
      const k = keys.find((x) => x.id === before.activeKey);
      if (k) showKey(k);
    }
  };
  // space plays and pauses while the timeline's open
  useEffect(() => {
    if (!timelineOn) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' || isTyping(e.target) || (e.target as Element).closest?.('button')) return;
      e.preventDefault();
      play(!playing);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // undo and redo cover the board: which logo, its blocks or line, and the canvas size (not the grid,
  // which is a view of it)
  const apply = useCallback(
    (d: { logo: Logo; blocks: Record<Slot, TextSlot>; monogramLine: MonogramLine; canvas: Size; lineOpacity: number; lineShown: boolean; lineWeight: LineWeight; ink: Ink; images: ImageBlock[]; texts: FreeText[]; frame: ImageBlock | null; letters: Record<MonogramLetterKey, MonogramLetter> }) => {
      setLogo(d.logo);
      setBlocks(d.blocks);
      setMonogramLine(d.monogramLine);
      setCanvas(d.canvas);
      setLineOpacity(d.lineOpacity);
      setLineShown(d.lineShown);
      setLineWeight(d.lineWeight);
      setInk(d.ink);
      setImages(d.images);
      setTexts(d.texts);
      setFrame(d.frame);
      setLetters(d.letters);
    },
    [setLogo, setBlocks, setMonogramLine, setCanvas, setLineOpacity, setLineShown, setLineWeight, setInk, setImages, setTexts, setFrame, setLetters],
  );
  const doc = { logo, blocks, monogramLine, canvas, lineOpacity, lineShown, lineWeight, ink, images, texts, frame, letters };
  const history = useHistory(doc, apply);

  // ---- designs as files: save the page to a .json file, open one to bring its design back (an
  // undoable step, so opening the wrong one is a ⌘Z away)
  const save = () =>
    saveDesign({ ...doc, logoVersions: 3, keyframes: keys }).catch((e) => {
      console.error(e);
      window.alert('The design couldn’t be saved.');
    });
  const open = (file: File) =>
    openDesign(file)
      .then((d) => {
        // each part taken only if it's sound; anything missing or broken keeps what's on the page
        const take = <T,>(v: unknown, ok: (v: unknown) => v is T, current: T): T => (ok(v) ? v : current);
        apply({
          // a design saved before the three versions: its wordmark was the logo with the info
          logo: take(d.logoVersions === 3 ? d.logo : d.logo === 'monogram' ? 'monogram' : 'info', oneOf(LOGOS), logo),
          blocks: take(d.blocks, isBlocks, blocks),
          monogramLine: take(d.monogramLine, oneOf(MONOGRAM_LINES), monogramLine),
          canvas: take(d.canvas, isCanvas, canvas),
          lineOpacity: take(d.lineOpacity, isPercent, lineOpacity),
          lineShown: take(d.lineShown, isBool, lineShown),
          lineWeight: take(d.lineWeight, oneOf(LINE_WEIGHTS), lineWeight),
          // a design saved before there was a choice: black
          ink: take(d.ink ?? 'black', oneOf(INKS), ink),
          images: take(d.images, isImages, images),
          texts: take(d.texts, isTexts, texts),
          frame: take(d.frame, isFrame, frame),
          letters: take(d.letters, isLetters, letters),
        });
        if (isKeys(d.keyframes)) {
          setKeys(d.keyframes);
          setActiveKey(null);
        }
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

  // a layout to start from (see presets): the line and its ends, the pictures and the type's colour,
  // set in one go, a step ⌘Z takes back
  /** every block's type size, if they share one of the presets */
  const sizesNow = [...SLOTS.filter((s) => blocks[s].on).map((s) => blocks[s].size ?? TYPE_SIZE), ...texts.map((t) => t.size ?? TYPE_SIZE)];
  const typePreset = TYPE_PRESETS.find(([, , px]) => sizesNow.length > 0 && sizesNow.every((n) => n === px))?.[0];
  const setTypePreset = (k: TypePreset) => {
    const px = TYPE_PRESETS.find(([key]) => key === k)![2];
    setBlocks((bs) => ({ tip: { ...bs.tip, size: px }, foot: { ...bs.foot, size: px } }));
    setTexts((ts) => ts.map((t) => ({ ...t, size: px })));
  };
  // animations to start from (see motionPresets): their keyframes written for the page as it is, the
  // timeline opened on them and played
  const MOTIONS: [MotionPreset, string, string][] = [
    ['intro', 'Full intro', 'The pictures open, then the line draws up, then the text rises in'],
    ['line', 'Line', 'The line draws in from its foot'],
    ['text', 'Text', 'The text rises in, line by line'],
    ['photos', 'Photos', 'The pictures open out of their bottom-left corner'],
    ...(logo === 'monogram' ? ([['stretch', 'Stretch', 'F/A stretches from compact to across the page']] as [MotionPreset, string, string][]) : []),
  ];
  // a preset replaces the steps on the timeline: those a preset wrote without asking, any made or
  // changed by hand (which undo doesn't bring back) once that's confirmed. It's built from the page as
  // the animation ends (its last step), not from whatever step is being looked at
  const applyMotion = (kind: MotionPreset) => {
    const handMade = keys.some((k) => !k.preset);
    if (handMade && !window.confirm('Replace the animation on the timeline with this preset?')) return;
    const ordered = sortKeys(keys);
    const page = ordered.length ? { ...ordered[ordered.length - 1].state, textHidden: false } : animState;
    const ks = motionKeys(kind, page);
    setKeys(ks);
    setActiveKey(null);
    setTimelineOn(true);
    setTime(ks[0].time);
    setPlaying(true);
  };
  const LAYOUTS: [LayoutPreset, string, string][] = [
    ['feature', 'Feature', 'A picture across the top right; under it the line, up to the logo, the statement at its foot'],
    ['wide', 'Wide', 'A picture right across the top; under it the line, up to the logo, the statement at its foot'],
    ['bleed', 'Full bleed', 'The line corner to corner over a picture filling the page, the type and line white'],
  ];
  const applyPreset = (kind: LayoutPreset) => {
    const p = layoutPreset(kind, canvas, { blocks, images }, { statement: STATEMENT, logo: LOGO_TEXT });
    setLogo('info');
    setBlocks(p.blocks);
    setImages(p.images);
    setTexts([]);
    setFrame(p.frame);
    setInk(p.ink);
    setLineShown(true);
  };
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

  // with the animation showing, the page is drawn from the pose at the playhead
  const pose = posing ? poseAt(keys, time, canvas, loop) : null;

  return (
    <>
      <Workspace
        canvas={pose ? pose.canvas : canvas}
        // while the animation shows, the zoom holds on its largest page, so a page that grows or
        // shrinks is seen to
        fitTo={pose ? largestCanvas(keys, canvas) : undefined}
        onCanvasChange={setCanvas}
        // the steps' bar, docked along the bottom, never covers the page
        bottomRoom={timelineOn ? TIMELINE_ROOM : 0}
      >
        {(size) => {
          const state = pose?.state ?? animState;
          // the blocks as the logo's version shows them
          const shown = { ...state, blocks: blocksFor(logo, state.blocks) };
          // the line on or off (drawing in or out between keyframes), its weight from the type it joins
          const opacity = pose ? pose.lineOpacity : lineShown ? 1 : 0;
          const typeSizes = SLOTS.filter((s) => shown.blocks[s].on).map((s) => pose?.textSize[s] ?? shown.blocks[s].size ?? TYPE_SIZE);
          const color = inkColor(pose ? pose.ink : ink === 'white' ? 1 : 0);
          return (
          // the line's look reaches it through CSS variables, and the type and line their colour, on
          // screen and in the export
          <div
            style={{ display: 'contents', color, '--line-opacity': opacity, '--line-width': `${lineWidth(typeSizes)}px` } as CSSProperties}
            data-posing={pose ? '' : undefined}
          >
            <LogoArt
                blocks={shown.blocks}
                onBlockChange={changeBlock}
                texts={shown.texts}
                onTextsChange={setTexts}
                images={shown.images}
                onImagesChange={setImages}
                frame={shown.frame}
                onFrameChange={setFrame}
                size={size}
                pose={pose}
                // F/A: F over the line's top end, on its left, as the monogram always was; compact
                // (F | A in the middle) or stretched across the frame, eased between
                tipOver={logo === 'monogram'}
                monogramStretch={logo === 'monogram' ? (pose ? pose.stretch : monogramStretch) : undefined}
                textHidden={textHidden}
              />
            {gridShown && <CanvasGrid width={size.w} />}
          </div>
          );
        }}
      </Workspace>
      {timelineOn && (
        <Timeline
          keys={keys}
          time={time}
          onTime={scrubTo}
          onScrubEnd={scrubEnd}
          playing={playing}
          onPlay={play}
          loop={loop}
          onLoop={setLoop}
          active={activeKey}
          onSelect={selectStep}
          onAdd={addStep}
          onDelete={deleteStep}
          onDuration={setStepGap}
          // the animation gone (undo doesn't bring steps back, so it's asked first)
          onClear={() => {
            if (!window.confirm('Clear the timeline? Every step of the animation is removed.')) return;
            setPlaying(false);
            setKeys([]);
            setActiveKey(null);
            setTime(0);
          }}
          onClose={() => {
            setPlaying(false);
            setTimelineOn(false);
            // the page is left as the animation ends (its last step), not at the step last looked at;
            // and edits no longer go into a step
            const ordered = sortKeys(keys);
            if (ordered.length) showKey(ordered[ordered.length - 1]);
            setActiveKey(null);
          }}
        />
      )}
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

        <PanelSection title="Layout" />
        <div className="cp-presets">
          {LAYOUTS.map(([kind, name, title]) => (
            <button key={kind} type="button" onClick={() => applyPreset(kind)} title={`${name}: ${title}`} aria-label={name}>
              <LayoutIcon kind={kind} />
            </button>
          ))}
        </div>

        <PanelSection title="Page" />
        <SelectRow
          label="Format"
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
        <SegmentedRow label="Colour" options={INKS} value={ink} onChange={setInk} />

        <PanelSection title="Logo" />
        <SegmentedRow label="Version" options={VERSIONS} value={logo === 'monogram' ? 'monogram' : 'wordmark'} onChange={chooseVersion} />
        {/* the wordmark's info, and F/A's length: each only under its own logo */}
        {logo !== 'monogram' && <SegmentedRow label="Info" options={INFO_PLACES} value={logo === 'info' ? infoAt : 'off'} onChange={placeInfo} />}
        {logo === 'monogram' && <SegmentedRow label="Length" options={MONOGRAM_LINES} value={monogramLine} onChange={setMonogramLine} />}
        <SegmentedRow
          label="Type size"
          options={TYPE_PRESETS.map(([k, label, px]) => [k, label, `${label}: ${px} px`] as const)}
          // none lit when the blocks' sizes differ or one has been set by hand
          value={(typePreset ?? 'none') as TypePreset}
          onChange={setTypePreset}
        />

        <PanelSection title="Line" />
        {/* its weight follows the type; it's shown or it isn't */}
        <IconToggleRow
          label="Show"
          on={lineShown}
          onChange={setLineShown}
          icon={<EyeIcon off={!lineShown} />}
          title={lineShown ? 'Hide the line' : 'Show the line'}
        />

        <PanelSection title="Animation" />
        <div className="cp-actions">
          {MOTIONS.map(([kind, name, title]) => (
            <button key={kind} type="button" onClick={() => applyMotion(kind)} title={`${title}. Replaces the animation on the timeline`}>
              {name}
            </button>
          ))}
        </div>
        <IconToggleRow
          label="Steps"
          on={timelineOn}
          onChange={(on) => {
            setTimelineOn(on);
            if (!on) {
              setPlaying(false);
              setActiveKey(null);
            }
          }}
          icon={<TimelineIcon />}
          title={timelineOn ? 'Hide the animation steps' : 'Show the animation steps'}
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
        <ExportRows onVideo={keys.length >= 2 ? exportMp4 : undefined} progress={videoProgress} />
      </ControlPanel>
    </>
  );
}
