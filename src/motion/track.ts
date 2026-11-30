// Keyframe tracks for scroll-driven motion.
//
// A track is a list of [time, value] keys. Between them the value follows a monotone cubic curve
// (Fritsch–Butland): it eases in from rest at the first key and out to rest at the last, carries its
// speed straight through the keys in between (no stopping at each one), and never overshoots, so a
// picture growing to a size doesn't swell past it. It comes to rest mid-track only where the value
// turns around (grows, then shrinks) or holds. Before the first key and after the last, it holds.

export type Key = readonly [t: number, v: number];

export function track(keys: readonly Key[], t: number): number {
  const n = keys.length;
  if (t <= keys[0][0]) return keys[0][1];
  if (t >= keys[n - 1][0]) return keys[n - 1][1];

  let i = 0;
  while (t > keys[i + 1][0]) i++;

  const slope = (k: number) => (keys[k + 1][1] - keys[k][1]) / (keys[k + 1][0] - keys[k][0]);
  // the speed at a key: at rest at the ends; in between, a weighted harmonic mean of the slopes
  // either side, or at rest where the value turns around
  const tangent = (k: number) => {
    if (k === 0 || k === n - 1) return 0;
    const d0 = slope(k - 1);
    const d1 = slope(k);
    if (d0 * d1 <= 0) return 0;
    const h0 = keys[k][0] - keys[k - 1][0];
    const h1 = keys[k + 1][0] - keys[k][0];
    return (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
  };

  const [t0, v0] = keys[i];
  const [t1, v1] = keys[i + 1];
  const h = t1 - t0;
  const s = (t - t0) / h;
  const s2 = s * s;
  const s3 = s2 * s;
  return (
    (2 * s3 - 3 * s2 + 1) * v0 + (s3 - 2 * s2 + s) * h * tangent(i) + (-2 * s3 + 3 * s2) * v1 + (s3 - s2) * h * tangent(i + 1)
  );
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** a track of rectangles: each side follows its own curve through the keys */
export function rectTrack(keys: readonly (readonly [number, Rect])[], t: number): Rect {
  const side = (k: keyof Rect) => track(keys.map(([kt, r]) => [kt, r[k]] as const), t);
  return { x: side('x'), y: side('y'), w: side('w'), h: side('h') };
}
