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
  ['mp4', 'MP4 (animation)'],
];
const SCALES = [1, 2, 3, 4];
const SCALE_OPTIONS = SCALES.map((n) => [String(n), `${n}×`] as const);
const isFormat = (v: unknown): v is Format => FORMATS.some(([f]) => f === v);
const isScale = (v: unknown): v is number => SCALES.includes(v as number);

/**
 * The export rows: the kind of file, a scale for the images and the video, and the button that saves
 * it. MP4 is offered once there's an animation to play (two keyframes); `onVideo` renders it.
 */
export function ExportRows({ onVideo, progress }: { onVideo?: (scale: number) => Promise<void>; progress?: string | null }) {
  const [stored, setFormat] = usePersistentState<Format>('fejer-brand.export-format', 'png', isFormat);
  const [scale, setScale] = usePersistentState('fejer-brand.export-scale', 2, isScale);
  const [busy, setBusy] = useState(false);
  const formats = onVideo ? FORMATS : FORMATS.filter(([f]) => f !== 'mp4');
  // MP4 chosen before, but no animation now: back to PNG
  const format: Format = stored === 'mp4' && !onVideo ? 'png' : stored;
  const raster = format === 'png' || format === 'jpeg' || format === 'mp4';

  const run = async () => {
    const art = document.querySelector<HTMLElement>('.workspace .art');
    if (!art || busy) return;
    setBusy(true);
    try {
      if (format === 'mp4') await onVideo!(scale);
      else await exportCanvas(art, format, scale, 'fejer-atelier');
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
      {raster && <SegmentedRow label="Scale" options={SCALE_OPTIONS} value={String(scale)} onChange={(v) => setScale(Number(v))} />}
      <button type="button" className="cp-button cp-wide" onClick={run} disabled={busy}>
        {busy ? (progress ?? 'Exporting…') : `Export ${format === 'mp4' ? 'MP4' : FORMATS.find(([f]) => f === format)![1]}`}
      </button>
    </>
  );
}
