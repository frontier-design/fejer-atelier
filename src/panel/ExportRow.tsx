import { useState } from 'react';
import { exportCanvas, type ExportFormat } from '../export/exportCanvas';
import { usePersistentState } from '../hooks/usePersistentState';
import { SegmentedRow, SelectRow } from './ControlPanel';

type Format = ExportFormat | 'mp4';
const FORMATS: [Format, string][] = [
  ['png', 'PNG'],
  ['jpeg', 'JPEG'],
  ['svg', 'SVG'],
  ['pdf', 'PDF'],
  ['mp4', 'Video (animation)'],
];
/** what's behind the page in a PNG or a video: the paper, or nothing */
const BACKGROUNDS = [
  ['paper', 'Paper'],
  ['transparent', 'Transparent'],
] as const;
type Background = (typeof BACKGROUNDS)[number][0];
const isBackground = (v: unknown): v is Background => BACKGROUNDS.some(([b]) => b === v);
/** a transparent video's file: QuickTime for After Effects, Premiere, Final Cut and Keynote; WebM for
 * browsers and the web */
const ALPHA_FORMATS = [
  ['mov', 'MOV'],
  ['webm', 'WebM'],
] as const;
type AlphaFormat = (typeof ALPHA_FORMATS)[number][0];
const isAlphaFormat = (v: unknown): v is AlphaFormat => ALPHA_FORMATS.some(([f]) => f === v);
const SCALES = [1, 2, 3, 4];
const SCALE_OPTIONS = SCALES.map((n) => [String(n), `${n}×`] as const);
const isFormat = (v: unknown): v is Format => FORMATS.some(([f]) => f === v);
const isScale = (v: unknown): v is number => SCALES.includes(v as number);

/**
 * The export rows: the kind of file, a scale for the images and the video, and the button that saves
 * it. MP4 is offered once there's an animation to play (two keyframes); `onVideo` renders it.
 */
export function ExportRows({
  onVideo,
  progress,
}: {
  /** renders the animation; transparent, it comes back as WebM with alpha, or where the browser can't
   * encode that, a zip of PNG frames: the file's extension says which */
  onVideo?: (scale: number, transparent: boolean, alphaFormat: AlphaFormat) => Promise<string | undefined>;
  progress?: string | null;
}) {
  const [stored, setFormat] = usePersistentState<Format>('fejer-brand.export-format', 'png', isFormat);
  const [scale, setScale] = usePersistentState('fejer-brand.export-scale', 2, isScale);
  const [background, setBackground] = usePersistentState<Background>('fejer-brand.export-background', 'paper', isBackground);
  const [alphaFormat, setAlphaFormat] = usePersistentState<AlphaFormat>('fejer-brand.export-alpha-format', 'mov', isAlphaFormat);
  const [busy, setBusy] = useState(false);
  const formats = onVideo ? FORMATS : FORMATS.filter(([f]) => f !== 'mp4');
  // MP4 chosen before, but no animation now: back to PNG
  const format: Format = stored === 'mp4' && !onVideo ? 'png' : stored;
  const raster = format === 'png' || format === 'jpeg' || format === 'mp4';
  // only a PNG or a video can be without its paper
  const canClear = format === 'png' || format === 'mp4';
  const transparent = canClear && background === 'transparent';

  const run = async () => {
    const art = document.querySelector<HTMLElement>('.workspace .board.is-active .art');
    if (!art || busy) return;
    setBusy(true);
    try {
      if (format === 'mp4') {
        const ext = await onVideo!(scale, transparent, alphaFormat);
        if (ext?.endsWith('zip'))
          window.alert('This browser can’t encode a WebM video, so the transparent video was saved as a zip of transparent PNG frames (30 a second). Editing apps (After Effects, Premiere, Resolve) import them as an image sequence.');
      } else await exportCanvas(art, format, scale, 'fejer-atelier', transparent);
    } catch (e) {
      console.error(e);
      window.alert(e instanceof Error && e.message ? e.message : 'The export failed. See the console for why.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SelectRow label="File" options={formats} value={format} onChange={setFormat} />
      {/* SVG and PDF are vector: no scale to choose */}
      {canClear && <SegmentedRow label="Background" options={BACKGROUNDS} value={background} onChange={setBackground} />}
      {format === 'mp4' && transparent && (
        <SegmentedRow label="Format" options={ALPHA_FORMATS} value={alphaFormat} onChange={setAlphaFormat} />
      )}
      {raster && <SegmentedRow label="Scale" options={SCALE_OPTIONS} value={String(scale)} onChange={(v) => setScale(Number(v))} />}
      <button type="button" className="cp-button cp-wide" onClick={run} disabled={busy}>
        {busy
          ? (progress ?? 'Exporting…')
          : format === 'mp4'
            ? transparent
              ? `Export transparent ${alphaFormat === 'mov' ? 'MOV' : 'WebM'}`
              : 'Export MP4'
            : `Export ${transparent ? 'transparent ' : ''}${FORMATS.find(([f]) => f === format)![1]}`}
      </button>
    </>
  );
}
