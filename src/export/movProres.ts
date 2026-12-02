// A transparent QuickTime movie (.mov) in ProRes 4444, the standard for moving transparent video
// between apps: QuickTime, Keynote, Final Cut, After Effects and Premiere all play it with its alpha
// (macOS itself decodes it). Browsers can't encode ProRes, so ffmpeg does, compiled to run in the page
// (ffmpeg.wasm), loaded only when a .mov is exported. The frames go to it as PNGs, alpha and all.

import { FFmpeg } from '@ffmpeg/ffmpeg';
import coreURL from '@ffmpeg/core?url';
import wasmURL from '@ffmpeg/core/wasm?url';

let loaded: Promise<FFmpeg> | null = null;
/** ffmpeg, loaded once (about 30 MB, so only when it's first needed) */
function ffmpeg() {
  if (!loaded) {
    const f = new FFmpeg();
    loaded = f.load({ coreURL, wasmURL }).then(() => f);
    loaded.catch(() => (loaded = null));
  }
  return loaded;
}

const name = (i: number) => `f${String(i).padStart(5, '0')}.png`;

/** where each frame is in a .mov, from its sample table: the chunks' offsets (stco / co64), how many
 * frames each chunk holds (stsc) and each frame's size (stsz) */
function frameOffsets(mov: Uint8Array) {
  const view = new DataView(mov.buffer, mov.byteOffset, mov.byteLength);
  const type = (at: number) => String.fromCharCode(mov[at + 4], mov[at + 5], mov[at + 6], mov[at + 7]);
  let chunks: number[] = [];
  let runs: { first: number; per: number }[] = [];
  let sizes: number[] = [];
  const walk = (from: number, to: number) => {
    for (let at = from; at + 8 <= to; ) {
      let size = view.getUint32(at);
      let head = 8;
      if (size === 1) {
        size = Number(view.getBigUint64(at + 8));
        head = 16;
      } else if (size === 0) size = to - at;
      const t = type(at);
      const body = at + head + 4; // past version and flags
      if (['moov', 'trak', 'mdia', 'minf', 'stbl'].includes(t)) walk(at + head, at + size);
      else if (t === 'stco' || t === 'co64') {
        const n = view.getUint32(body);
        chunks = Array.from({ length: n }, (_, i) =>
          t === 'stco' ? view.getUint32(body + 4 + i * 4) : Number(view.getBigUint64(body + 4 + i * 8)),
        );
      } else if (t === 'stsc') {
        const n = view.getUint32(body);
        runs = Array.from({ length: n }, (_, i) => ({ first: view.getUint32(body + 4 + i * 12), per: view.getUint32(body + 8 + i * 12) }));
      } else if (t === 'stsz') {
        const fixed = view.getUint32(body);
        const n = view.getUint32(body + 4);
        sizes = Array.from({ length: n }, (_, i) => fixed || view.getUint32(body + 8 + i * 4));
      }
      at += size;
    }
  };
  walk(0, mov.length);
  const out: number[] = [];
  let sample = 0;
  chunks.forEach((offset, c) => {
    // the run this chunk is in (chunks count from 1)
    const run = [...runs].reverse().find((r) => r.first <= c + 1);
    let at = offset;
    for (let k = 0; k < (run?.per ?? 1) && sample < sizes.length; k++) {
      out.push(at);
      at += sizes[sample++];
    }
  });
  return out;
}

/**
 * The ffmpeg in ffmpeg.wasm (an older one) writes ProRes frames with header version 0 and a source
 * format in the alpha byte; macOS reads a 4444 frame's alpha only from version 1, so each frame's
 * header is set as current ffmpeg (and Apple) write it.
 */
function forApple(mov: Uint8Array<ArrayBuffer>) {
  for (const o of frameOffsets(mov)) {
    // frame size (4), 'icpf', then the header: its size (2), version (2), … the alpha byte at 17
    if (mov[o + 4] !== 0x69 || mov[o + 5] !== 0x63 || mov[o + 6] !== 0x70 || mov[o + 7] !== 0x66) continue;
    const h = o + 8;
    mov[h + 2] = 0;
    mov[h + 3] = 1;
    mov[h + 17] &= 0x0f;
  }
  return mov;
}

/** takes frames drawn on a canvas (transparent where the page is) and gives back the .mov */
export function proresMov(fps: number, onEncoding?: (share: number) => void) {
  const ready = ffmpeg();
  let count = 0;
  return {
    add: async (canvas: HTMLCanvasElement) => {
      const png = await new Promise<Blob>((ok, fail) =>
        canvas.toBlob((b) => (b ? ok(b) : fail(new Error('Could not encode a frame'))), 'image/png'),
      );
      const f = await ready;
      await f.writeFile(name(count++), new Uint8Array(await png.arrayBuffer()));
    },
    finish: async () => {
      const f = await ready;
      const progress = ({ progress }: { progress: number }) => onEncoding?.(Math.min(Math.max(progress, 0), 1));
      f.on('progress', progress);
      try {
        // ProRes 4444 with its alpha, tagged as Apple's own encoder writes it, so every app takes it
        const code = await f.exec([
          '-framerate', String(fps),
          '-i', 'f%05d.png',
          '-c:v', 'prores_ks',
          '-profile:v', '4444',
          '-pix_fmt', 'yuva444p10le',
          '-alpha_bits', '16',
          '-vendor', 'apl0',
          '-movflags', '+faststart',
          'out.mov',
        ]);
        if (code !== 0) throw new Error('The video couldn’t be encoded as ProRes.');
        const data = (await f.readFile('out.mov')) as Uint8Array<ArrayBuffer>;
        return new Blob([forApple(data)], { type: 'video/quicktime' });
      } finally {
        f.off('progress', progress);
        // leave nothing behind for the next export
        for (let i = 0; i < count; i++) await f.deleteFile(name(i)).catch(() => {});
        await f.deleteFile('out.mov').catch(() => {});
      }
    },
  };
}
