// A transparent WebM, made without the browser's help with transparency: each frame is encoded twice
// as VP9, once for its colour and once for its alpha (the alpha as the picture's brightness), and the
// two are written together the way WebM carries transparency (and Chrome's own recorder writes it):
// the colour as the frame, the alpha alongside it as the frame's BlockAdditional. Browsers play it
// back transparent; so do the editing apps that read WebM alpha.

// ---------------------------------------------------------------------------- EBML, the bytes of WebM

type El = { id: number; data: Uint8Array | El[] | number | string | { float: number } };

const enc = new TextEncoder();
const concat = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const idBytes = (id: number) => {
  const out: number[] = [];
  for (let v = id; v > 0; v = Math.floor(v / 256)) out.unshift(v & 0xff);
  return Uint8Array.from(out);
};
const uintBytes = (n: number) => {
  const out: number[] = [];
  for (let v = n; v > 0; v = Math.floor(v / 256)) out.unshift(v & 0xff);
  return Uint8Array.from(out.length ? out : [0]);
};
/** a size, always in 8 bytes: simple, and valid */
const sizeBytes = (n: number) => {
  const out = new Uint8Array(8);
  out[0] = 0x01;
  let v = n;
  for (let i = 7; i >= 1; i--) {
    out[i] = v & 0xff;
    v = Math.floor(v / 256);
  }
  return out;
};
function ebml(el: El): Uint8Array {
  let body: Uint8Array;
  const d = el.data;
  if (d instanceof Uint8Array) body = d;
  else if (Array.isArray(d)) body = concat(d.map(ebml));
  else if (typeof d === 'number') body = uintBytes(d);
  else if (typeof d === 'string') body = enc.encode(d);
  else {
    body = new Uint8Array(8);
    new DataView(body.buffer).setFloat64(0, d.float);
  }
  return concat([idBytes(el.id), sizeBytes(body.length), body]);
}

// ---------------------------------------------------------------------------- the file

interface Frame {
  /** ms from the start */
  time: number;
  key: boolean;
  colour: Uint8Array;
  alpha: Uint8Array;
}

function webm(frames: Frame[], width: number, height: number, durationMs: number) {
  const header = ebml({
    id: 0x1a45dfa3,
    data: [
      { id: 0x4286, data: 1 },
      { id: 0x42f7, data: 1 },
      { id: 0x42f2, data: 4 },
      { id: 0x42f3, data: 8 },
      { id: 0x4282, data: 'webm' },
      { id: 0x4287, data: 4 },
      { id: 0x4285, data: 2 },
    ],
  });
  const info: El = {
    id: 0x1549a966,
    data: [
      { id: 0x2ad7b1, data: 1_000_000 }, // times in ms
      { id: 0x4d80, data: 'fejer-brand' },
      { id: 0x5741, data: 'fejer-brand' },
      { id: 0x4489, data: { float: durationMs } },
    ],
  };
  const tracks: El = {
    id: 0x1654ae6b,
    data: [
      {
        id: 0xae,
        data: [
          { id: 0xd7, data: 1 }, // track number
          { id: 0x73c5, data: 1 }, // its uid
          { id: 0x83, data: 1 }, // video
          { id: 0x86, data: 'V_VP9' },
          { id: 0x9c, data: 0 }, // no lacing
          { id: 0x55ee, data: 1 }, // one block addition: the alpha
          {
            id: 0xe0,
            data: [
              { id: 0xb0, data: width },
              { id: 0xba, data: height },
              { id: 0x53c0, data: 1 }, // AlphaMode: the additions are alpha
            ],
          },
        ],
      },
    ],
  };
  // a cluster from each keyframe, every frame a block group: the frame, a reference back for the ones
  // that aren't keyframes, and its alpha
  const clusters: El[] = [];
  let cluster: { start: number; blocks: El[] } | null = null;
  let prev = 0;
  const flush = () => cluster && clusters.push({ id: 0x1f43b675, data: [{ id: 0xe7, data: cluster.start }, ...cluster.blocks] });
  for (const f of frames) {
    if (f.key || !cluster) {
      flush();
      cluster = { start: f.time, blocks: [] };
    }
    const prelude = new Uint8Array(4);
    const view = new DataView(prelude.buffer);
    view.setUint8(0, 0x81); // track 1
    view.setInt16(1, f.time - cluster.start);
    view.setUint8(3, 0);
    const ref = new Uint8Array(2);
    new DataView(ref.buffer).setInt16(0, prev - f.time);
    cluster.blocks.push({
      id: 0xa0,
      data: [
        { id: 0xa1, data: concat([prelude, f.colour]) },
        ...(f.key ? [] : [{ id: 0xfb, data: ref }]),
        { id: 0x75a1, data: [{ id: 0xa6, data: [{ id: 0xee, data: 1 }, { id: 0xa5, data: f.alpha }] }] },
      ],
    });
    prev = f.time;
  }
  flush();
  const segment = ebml({ id: 0x18538067, data: [info, tracks, ...clusters] });
  return new Blob([header as Uint8Array<ArrayBuffer>, segment as Uint8Array<ArrayBuffer>], { type: 'video/webm' });
}

// ---------------------------------------------------------------------------- encoding

/** the first VP9 this browser encodes at this size */
async function vp9(width: number, height: number, fps: number, bitrate: number) {
  if (typeof VideoEncoder === 'undefined') return null;
  for (const codec of ['vp09.00.10.08', 'vp09.00.31.08', 'vp09.00.40.08', 'vp09.00.50.08']) {
    const config: VideoEncoderConfig = { codec, width, height, bitrate, framerate: fps };
    const { supported } = await VideoEncoder.isConfigSupported(config).catch(() => ({ supported: false }));
    if (supported) return config;
  }
  return null;
}

/** takes frames drawn on a canvas (transparent where the page is), and gives back the WebM; null if
 * this browser can't encode VP9 */
export async function alphaWebm(width: number, height: number, fps: number, bitrate: number) {
  const config = await vp9(width, height, fps, bitrate);
  if (!config) return null;
  let failure: unknown = null;
  const colours: EncodedVideoChunk[] = [];
  const alphas: EncodedVideoChunk[] = [];
  const colourEnc = new VideoEncoder({ output: (c) => colours.push(c), error: (e) => (failure = e) });
  const alphaEnc = new VideoEncoder({ output: (c) => alphas.push(c), error: (e) => (failure = e) });
  colourEnc.configure(config);
  // the alpha is only edges and flat areas: less of the bitrate does
  alphaEnc.configure({ ...config, bitrate: Math.round(bitrate * 0.6) });
  const frameUs = 1e6 / fps;
  const ySize = width * height;
  const cSize = (width / 2) * (height / 2);
  let count = 0;

  return {
    add: async (canvas: HTMLCanvasElement, i: number) => {
      if (failure) throw failure;
      const ctx = canvas.getContext('2d')!;
      const rgba = ctx.getImageData(0, 0, width, height).data;
      const timestamp = Math.round(i * frameUs);
      const duration = Math.round(frameUs);
      const keyFrame = i % fps === 0;
      // the colour, straight (not premultiplied), its alpha left out
      const colour = new VideoFrame(rgba, { format: 'RGBX', codedWidth: width, codedHeight: height, timestamp, duration });
      // the alpha as the brightness of a grey picture, byte for byte (built as YUV directly, so 0 stays
      // 0 and 255 stays 255, as an RGB picture's conversion wouldn't keep them)
      const yuv = new Uint8Array(ySize + 2 * cSize);
      for (let p = 0; p < ySize; p++) yuv[p] = rgba[p * 4 + 3];
      yuv.fill(128, ySize);
      const alpha = new VideoFrame(yuv, { format: 'I420', codedWidth: width, codedHeight: height, timestamp, duration });
      colourEnc.encode(colour, { keyFrame });
      alphaEnc.encode(alpha, { keyFrame });
      colour.close();
      alpha.close();
      count++;
      while (colourEnc.encodeQueueSize > 4 || alphaEnc.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 5));
    },
    finish: async () => {
      await Promise.all([colourEnc.flush(), alphaEnc.flush()]);
      colourEnc.close();
      alphaEnc.close();
      if (failure) throw failure;
      if (colours.length !== count || alphas.length !== count) throw new Error('The video encoder dropped frames.');
      const bytes = (c: EncodedVideoChunk) => {
        const b = new Uint8Array(c.byteLength);
        c.copyTo(b);
        return b;
      };
      const frames: Frame[] = colours.map((c, n) => ({
        time: Math.round(c.timestamp / 1000),
        key: c.type === 'key',
        colour: bytes(c),
        alpha: bytes(alphas[n]),
      }));
      return webm(frames, width, height, Math.round((count * 1000) / fps));
    },
  };
}
