// The animation as a video. Each frame is the page drawn at that moment, the same way the image exports
// draw it (type as outlines, pictures cropped to their blocks), then encoded in the browser
// (WebCodecs): H.264 in an MP4, or with a transparent background (which MP4 can't carry) either a
// QuickTime .mov in ProRes 4444, for editing apps and Keynote (see movProres), or VP9 with its alpha in a
// WebM, for the
// web (see webmAlpha); where the browser can't encode VP9, a zip of transparent PNG frames.

import { zipSync } from 'fflate';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { proresMov } from './movProres';
import { alphaWebm } from './webmAlpha';
import { canvasSvg, download, drawSvg } from './exportCanvas';

interface VideoOptions {
  art: HTMLElement;
  /** the video's size, design px: the largest the page gets; a smaller page sits in its middle */
  frameSize: { w: number; h: number };
  /** how many frames, at `fps` */
  frames: number;
  fps: number;
  scale: number;
  /** puts the page at frame `i` and waits until it's drawn */
  seek: (i: number) => Promise<void>;
  onProgress?: (done: number, of: number) => void;
  baseName: string;
  /** no paper and no grey: only the pictures, the type and the line */
  transparent?: boolean;
  /** a transparent video's file: QuickTime (.mov) for editing apps, or WebM for the web */
  alphaFormat?: 'mov' | 'webm';
}

/** around a page smaller than the video: the studio's workspace grey */
const STAGE = '#e5e5e5';

/** H.264 levels by the most 16 × 16 blocks a frame may have: the lowest that fits the video is used,
 * the most widely playable choice (QuickTime, phones, social sites) */
const LEVELS: [hex: string, blocks: number][] = [
  ['28', 8192], // 4.0
  ['2A', 8704], // 4.2
  ['32', 22080], // 5.0
  ['33', 36864], // 5.1
  ['34', 36864], // 5.2
];

/** the first codec this browser can encode at this size: High profile at the lowest level that fits,
 * then Main */
async function pickCodec(width: number, height: number, fps: number, bitrate: number) {
  if (typeof VideoEncoder === 'undefined') throw new Error('This browser can’t encode video. Try Chrome, Edge or Safari.');
  const blocks = Math.ceil(width / 16) * Math.ceil(height / 16);
  const fitting = LEVELS.filter(([, max]) => max >= blocks).map(([hex]) => hex);
  const codecs = [...fitting.map((l) => `avc1.6400${l}`), ...fitting.map((l) => `avc1.4D00${l}`)];
  for (const codec of codecs) {
    const config: VideoEncoderConfig = { codec, width, height, bitrate, framerate: fps, avc: { format: 'avc' } };
    const { supported } = await VideoEncoder.isConfigSupported(config).catch(() => ({ supported: false }));
    if (supported) return config;
  }
  throw new Error(`This browser can’t encode a ${width} × ${height} video. Try a smaller scale.`);
}

/** what the frames go into: an encoder and its file, or a zip of PNGs */
interface Sink {
  add: (canvas: HTMLCanvasElement, i: number) => Promise<void>;
  finish: () => Promise<{ blob: Blob; ext: string }>;
}

function encoderSink(config: VideoEncoderConfig, fps: number, mux: (chunk: EncodedVideoChunk, meta?: EncodedVideoChunkMetadata) => void, done: () => Blob, ext: string): Sink {
  let failure: unknown = null;
  const encoder = new VideoEncoder({ output: (chunk, meta) => mux(chunk, meta), error: (e) => (failure = e) });
  encoder.configure(config);
  const frameUs = 1e6 / fps;
  return {
    add: async (canvas, i) => {
      if (failure) throw failure;
      const frame = new VideoFrame(canvas, { timestamp: Math.round(i * frameUs), duration: Math.round(frameUs) });
      // a keyframe every second, so the video can be scrubbed
      encoder.encode(frame, { keyFrame: i % fps === 0 });
      frame.close();
      // don't let the encoder fall far behind
      while (encoder.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 5));
    },
    finish: async () => {
      await encoder.flush();
      encoder.close();
      if (failure) throw failure;
      return { blob: done(), ext };
    },
  };
}

function pngSink(frames: number): Sink {
  const files: Record<string, Uint8Array> = {};
  const digits = String(frames - 1).length;
  return {
    add: async (canvas, i) => {
      const blob = await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('Could not encode a frame'))), 'image/png'));
      files[`frame-${String(i).padStart(Math.max(4, digits), '0')}.png`] = new Uint8Array(await blob.arrayBuffer());
    },
    // PNGs are already compressed: stored as they are
    finish: async () => ({ blob: new Blob([zipSync(files, { level: 0 }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' }), ext: 'png-sequence.zip' }),
  };
}

/** the video's file, and how it was made (a transparent one may have had to be a PNG sequence) */
export async function exportVideo({ art, frameSize, frames, fps, scale, seek, onProgress, baseName, transparent = false, alphaFormat = 'mov' }: VideoOptions) {
  await document.fonts.ready;
  const w = frameSize.w;
  const h = frameSize.h;
  // H.264 (and VP9's 4:2:0) need even sides
  const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2);
  const width = even(w);
  const height = even(h);
  const bitrate = Math.round(width * height * fps * 0.12);

  let sink: Sink;
  if (!transparent) {
    const config = await pickCodec(width, height, fps, bitrate);
    const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width, height, frameRate: fps }, fastStart: 'in-memory' });
    sink = encoderSink(config, fps, (c, m) => muxer.addVideoChunk(c, m), () => {
      muxer.finalize();
      return new Blob([muxer.target.buffer], { type: 'video/mp4' });
    }, 'mp4');
  } else if (alphaFormat === 'mov') {
    // the frames first (the first half of the way), then ProRes encoding them (the second)
    const mov = proresMov(fps, (share) => onProgress?.(frames + Math.round(share * frames), frames * 2));
    sink = { add: (c) => mov.add(c), finish: async () => ({ blob: await mov.finish(), ext: 'mov' }) };
  } else {
    const alpha = await alphaWebm(width, height, fps, bitrate);
    sink = alpha ? { add: alpha.add, finish: async () => ({ blob: await alpha.finish(), ext: 'webm' }) } : pngSink(frames);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  for (let i = 0; i < frames; i++) {
    await seek(i);
    const page = await canvasSvg(art, transparent);
    // the page at its size this frame, in the middle of the video, on the studio's grey (or nothing)
    const k = width / w;
    await drawSvg(
      page.svg,
      canvas,
      { x: ((w - page.w) / 2) * k, y: ((h - page.h) / 2) * k, w: page.w * k, h: page.h * k, background: STAGE },
      transparent,
    );
    await sink.add(canvas, i);
    onProgress?.(i + 1, transparent && alphaFormat === 'mov' ? frames * 2 : frames);
  }
  const { blob, ext } = await sink.finish();
  download(blob, `${baseName}-${Math.round(w)}x${Math.round(h)}@${scale}x${transparent ? '-transparent' : ''}.${ext}`);
  return ext;
}

