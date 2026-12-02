import { CANVAS_MAX, CANVAS_MIN, Workspace } from '../canvas/Workspace';
import { usePersistentState } from '../hooks/usePersistentState';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import { exportVideo } from '../export/exportVideo';
import { cycleEnd, endOf, largestCanvas, poseAt, sortKeys, type AnimState, type Keyframe } from './animation';
import { Timeline } from './Timeline';
import { useHistory } from '../hooks/useHistory';
import { CanvasGrid } from '../logo/CanvasGrid';
import { LOGO_TEXT, LogoArt, type TextSlot } from '../logo/LogoArt';
import { MonogramArt } from '../logo/MonogramArt';
import { SLOTS, type FreeText, type ImageBlock, type Size, type Slot } from '../logo/layout';
import { DEFAULT_LETTERS, type MonogramLetter, type MonogramLetterKey, type MonogramLine } from '../logo/monogram';
import { EyeIcon, GridIcon, InkIcon, LayoutIcon, LineWeightIcon, OpenIcon, SaveIcon, TimelineIcon } from '../panel/icons';
import { chooseDesign, openDesign, saveDesign } from './designFile';
import { ControlPanel, HistoryButtons, IconToggle, IconToggleRow, PanelSection, ScrubRow, SegmentedRow, SelectRow } from '../panel/ControlPanel';
import { ExportRows } from '../panel/ExportRow';
import { layoutPreset, type LayoutPreset } from './presets';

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
 * always was); Regular, 1.25 px; Bold, 1.5 px, the heaviest */
const LINE_WEIGHTS = [
  ['thin', <LineWeightIcon weight="thin" />, 'Thin: the hairline'],
  ['regular', <LineWeightIcon weight="regular" />, 'Regular: 1.25 px'],
  ['bold', <LineWeightIcon weight="bold" />, 'Bold: 1.5 px'],
] as const;
type LineWeight = (typeof LINE_WEIGHTS)[number][0];
/** each weight's width: Thin the hairline; Regular 1.25 px; Bold 1.5 px, the Regular the weights first
 * had. In the page's px, as it's exported at full size */
const LINE_WIDTH: Record<LineWeight, string> = { thin: '0.5px', regular: '1.25px', bold: '1.5px' };
/** and the least each is drawn on screen, the same, so they keep those widths however far the page
 * is zoomed out */
const LINE_MIN: Record<LineWeight, string> = { thin: '1px', regular: '1.25px', bold: '1.5px' };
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
  const [logo, setLogo] = usePersistentState<Logo>('fejer-brand.logo-kind', 'wordmark', oneOf(LOGOS));
  const [blocks, setBlocks] = usePersistentState('fejer-brand.blocks.v2', startingBlocks, isBlocks);
  // the statement's old wording, saved on this page before it changed, takes the new
  useEffect(() => {
    if (SLOTS.some((s) => renewed(blocks[s]) !== blocks[s])) setBlocks((bs) => ({ tip: renewed(bs.tip), foot: renewed(bs.foot) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on opening
  }, []);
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
  // the keyframes picked on the timeline (Shift-click for several), to move, space or delete together
  const [pickedKeys, setPickedKeys] = useState<string[]>([]);
  // rendering the animation to a video: the page runs through it frame by frame, and the export
  // button shows how far it's got
  const [rendering, setRendering] = useState(false);
  const [videoProgress, setVideoProgress] = useState<string | null>(null);
  const animState: AnimState = { blocks, texts, images, frame, lineOpacity, lineShown, lineWeight, ink, monogramLine, canvas };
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
    if (k.state.canvas && isCanvas(k.state.canvas)) setCanvas(k.state.canvas);
    setActiveKey(k.id);
    setTime(k.time);
  };
  // edits to the page while a keyframe is picked go into that keyframe
  const animKey = JSON.stringify(animState);
  useEffect(() => {
    if (!activeKey || playing) return;
    setKeys((ks) => ks.map((k) => (k.id === activeKey ? { ...k, state: animState } : k)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- animKey stands for animState
  }, [animKey, activeKey, playing]);
  const snapT = (t: number) => Math.max(0, +(Math.round(t / 0.05) * 0.05).toFixed(2));
  const addKey = () => {
    const id = crypto.randomUUID();
    // at the playhead, or a second after the last if one's already there
    const t = keys.some((k) => Math.abs(k.time - time) < 0.05) ? snapT(endOf(keys) + 1) : snapT(time);
    // of what the page shows: the page itself if a keyframe's picked, else the keyframe the animation
    // is nearest to at the playhead
    const shownState = activeKey || !keys.length ? animState : nearestKey(time)!.state;
    setKeys((ks) => [...ks, { id, time: t, state: shownState }]);
    showKey({ id, time: t, state: shownState });
    setPickedKeys([id]);
  };
  /** the keyframe nearest a time */
  const nearestKey = (t: number) =>
    keys.reduce<Keyframe | null>((a, k) => (!a || Math.abs(k.time - t) < Math.abs(a.time - t) ? k : a), null);
  // scrubbing let go on (or very near) a keyframe picks it, to edit
  const scrubEnd = (t: number) => {
    const k = nearestKey(t);
    if (k && Math.abs(k.time - t) < 0.08) {
      showKey(k);
      setPickedKeys([k.id]);
    }
  };
  // a click on the page while it previews the animation makes it editable again: on a keyframe, that
  // keyframe; between keyframes, a new one at the playhead (of what's shown there), so what's changed
  // next becomes that moment of the animation and doesn't overwrite another one
  useEffect(() => {
    if (!(timelineOn && !activeKey && keys.length > 0)) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.workspace .art')) return;
      setPlaying(false);
      const t = timeRef.current;
      const on = keys.find((k) => Math.abs(k.time - t) < 0.05);
      if (on) {
        showKey(on);
        setPickedKeys([on.id]);
      } else addKey();
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  });
  const copyKey = (id: string) => {
    const from = keys.find((k) => k.id === id);
    const copy = crypto.randomUUID();
    if (!from) return copy;
    const t = snapT(from.time + 0.5);
    setKeys((ks) => [...ks, { ...from, id: copy, time: t }]);
    setActiveKey(copy);
    setPickedKeys([copy]);
    setTime(t);
    return copy;
  };
  const retimeKeys = (times: Record<string, number>) => {
    setKeys((ks) => ks.map((k) => (k.id in times ? { ...k, time: times[k.id] } : k)));
    // the shown key moved: the playhead goes with it
    if (activeKey && activeKey in times) setTime(times[activeKey]);
  };
  const deleteKeys = () => {
    const gone = pickedKeys.length ? pickedKeys : activeKey ? [activeKey] : [];
    if (!gone.length) return;
    setKeys((ks) => ks.filter((k) => !gone.includes(k.id)));
    setPickedKeys([]);
    if (activeKey && gone.includes(activeKey)) setActiveKey(null);
  };
  const pickKey = (id: string, add: boolean) => {
    const k = keys.find((x) => x.id === id);
    if (!k) return;
    if (add) {
      const on = pickedKeys.includes(id);
      setPickedKeys(on ? pickedKeys.filter((x) => x !== id) : [...pickedKeys, id]);
      if (!on) showKey(k);
    } else {
      setPickedKeys([id]);
      showKey(k);
    }
  };
  const scrubTo = (t: number) => {
    setActiveKey(null);
    setPickedKeys([]);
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
    saveDesign({ ...doc, keyframes: keys }).catch((e) => {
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
  const LAYOUTS: [LayoutPreset, string, string][] = [
    ['feature', 'Feature', 'A picture across the top right; under it the line, up to the logo, the statement at its foot'],
    ['wide', 'Wide', 'A picture right across the top; under it the line, up to the logo, the statement at its foot'],
    ['bleed', 'Full bleed', 'The line corner to corner over a picture filling the page, the type and line white'],
  ];
  const applyPreset = (kind: LayoutPreset) => {
    const p = layoutPreset(kind, canvas, { blocks, images }, { statement: STATEMENT, logo: LOGO_TEXT });
    setLogo('wordmark');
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
      >
        {(size) => {
          const shown = pose?.state ?? animState;
          const weight = oneOf(LINE_WEIGHTS)(shown.lineWeight) ? shown.lineWeight : lineWeight;
          const opacity = pose ? pose.lineOpacity : lineShown ? lineOpacity / 100 : 0;
          const color = inkColor(pose ? pose.ink : ink === 'white' ? 1 : 0);
          return (
          // the line's look reaches it through CSS variables, and the type and line their colour, on
          // screen and in the export
          <div
            style={{ display: 'contents', color, '--line-opacity': opacity, '--line-width': LINE_WIDTH[weight], '--line-min': LINE_MIN[weight] } as CSSProperties}
            data-line-weight={weight}
            data-posing={pose ? '' : undefined}
          >
            {logo === 'wordmark' ? (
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
              />
            ) : (
              <MonogramArt line={monogramLine} stretch={pose?.stretch} size={size} letters={letters} onLetterChange={changeLetter} />
            )}
            {gridShown && <CanvasGrid width={size.w} />}
          </div>
          );
        }}
      </Workspace>
      {timelineOn && (
        <Timeline
          keys={keys}
          onRetime={retimeKeys}
          onCopyKey={copyKey}
          time={time}
          onTime={scrubTo}
          playing={playing}
          onPlay={play}
          loop={loop}
          onLoop={setLoop}
          active={activeKey}
          selected={pickedKeys}
          onSelect={pickKey}
          onAdd={addKey}
          onDelete={deleteKeys}
          onScrubEnd={scrubEnd}
          onClose={() => {
            setPlaying(false);
            setTimelineOn(false);
            // edits no longer go into a keyframe
            setActiveKey(null);
            setPickedKeys([]);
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
        <SegmentedRow label="Colour" options={INKS} value={ink} onChange={setInk} />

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

        <PanelSection title="Animation" />
        <IconToggleRow
          label="Timeline"
          on={timelineOn}
          onChange={(on) => {
            setTimelineOn(on);
            if (!on) {
              setPlaying(false);
              setActiveKey(null);
            }
          }}
          icon={<TimelineIcon />}
          title={timelineOn ? 'Hide the timeline' : 'Show the timeline'}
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
