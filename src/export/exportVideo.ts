// The animation as an MP4. Each frame is the page drawn at that moment, the same way the image exports
// draw it (type as outlines, pictures cropped to their blocks), then encoded as H.264 in the browser
// (WebCodecs) and put into an MP4 file.

import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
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
}

/** around a page smaller than the video: the studio's workspace grey */
const STAGE = '#e5e5e5';

/** H.264 profiles to try, the most capable first: High at levels 5.2, 5.1, 4.2, then Baseline */
const CODECS = ['avc1.640034', 'avc1.640033', 'avc1.64002A', 'avc1.42E034', 'avc1.42E01F'];

/** the first codec this browser can encode at this size */
async function pickCodec(width: number, height: number, fps: number, bitrate: number) {
  if (typeof VideoEncoder === 'undefined') throw new Error('This browser can’t encode video. Try Chrome, Edge or Safari.');
  for (const codec of CODECS) {
    const config = { codec, width, height, bitrate, framerate: fps };
    const { supported } = await VideoEncoder.isConfigSupported(config).catch(() => ({ supported: false }));
    if (supported) return config;
  }
  throw new Error(`This browser can’t encode a ${width} × ${height} video. Try a smaller scale.`);
}

export async function exportVideo({ art, frameSize, frames, fps, scale, seek, onProgress, baseName }: VideoOptions) {
  await document.fonts.ready;
  const w = frameSize.w;
  const h = frameSize.h;
  // H.264 needs even sides
  const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2);
  const width = even(w);
  const height = even(h);
  const bitrate = Math.round(width * height * fps * 0.12);
  const config = await pickCodec(width, height, fps, bitrate);

  const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width, height, frameRate: fps }, fastStart: 'in-memory' });
  let failure: unknown = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => (failure = e),
  });
  encoder.configure(config);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const frameUs = 1e6 / fps;
  for (let i = 0; i < frames; i++) {
    if (failure) throw failure;
    await seek(i);
    const page = await canvasSvg(art);
    // the page at its size this frame, in the middle of the video, on the studio's grey
    const k = width / w;
    await drawSvg(page.svg, canvas, {
      x: ((w - page.w) / 2) * k,
      y: ((h - page.h) / 2) * k,
      w: page.w * k,
      h: page.h * k,
      background: STAGE,
    });
    const frame = new VideoFrame(canvas, { timestamp: Math.round(i * frameUs), duration: Math.round(frameUs) });
    // a keyframe every second, so the video can be scrubbed
    encoder.encode(frame, { keyFrame: i % fps === 0 });
    frame.close();
    // don't let the encoder fall far behind
    while (encoder.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 5));
    onProgress?.(i + 1, frames);
  }
  await encoder.flush();
  encoder.close();
  if (failure) throw failure;
  muxer.finalize();
  const { buffer } = muxer.target;
  download(new Blob([buffer], { type: 'video/mp4' }), `${baseName}-${Math.round(w)}x${Math.round(h)}@${scale}x.mp4`);
}
