import { useState } from 'react';
import { exportCanvas, type ExportFormat } from '../export/exportCanvas';
import { usePersistentState } from '../hooks/usePersistentState';
import { SegmentedRow, SelectRow } from './ControlPanel';

const FORMATS: [ExportFormat, string][] = [
  ['png', 'PNG'],
  ['jpeg', 'JPEG'],
  ['svg', 'SVG'],
  ['pdf', 'PDF'],
];
const SCALES = [1, 2, 3, 4];
const SCALE_OPTIONS = SCALES.map((n) => [String(n), `${n}×`] as const);
const isFormat = (v: unknown): v is ExportFormat => FORMATS.some(([f]) => f === v);
const isScale = (v: unknown): v is number => SCALES.includes(v as number);

/** the export rows: the kind of file, a scale for the images, and the button that saves it */
export function ExportRows() {
  const [format, setFormat] = usePersistentState<ExportFormat>('fejer-brand.export-format', 'png', isFormat);
  const [scale, setScale] = usePersistentState('fejer-brand.export-scale', 2, isScale);
  const [busy, setBusy] = useState(false);
  const raster = format === 'png' || format === 'jpeg';

  const run = async () => {
    const art = document.querySelector<HTMLElement>('.workspace .art');
    if (!art || busy) return;
    setBusy(true);
    try {
      await exportCanvas(art, format, scale, 'fejer-atelier');
    } catch (e) {
      console.error(e);
      window.alert('The export failed. See the console for why.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SelectRow label="File" options={FORMATS} value={format} onChange={setFormat} />
      {/* SVG and PDF are vector: no scale to choose */}
      {raster && <SegmentedRow label="Scale" options={SCALE_OPTIONS} value={String(scale)} onChange={(v) => setScale(Number(v))} />}
      <button type="button" className="cp-button cp-wide" onClick={run} disabled={busy}>
        {busy ? 'Exporting…' : `Export ${FORMATS.find(([f]) => f === format)![1]}`}
      </button>
    </>
  );
}
