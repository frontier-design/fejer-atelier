// Designs as files: everything on the page, saved to a .json file that can be passed to someone else
// and opened in their studio to bring the same design back. The pictures in picture blocks live in
// this browser only (see imageStore), so a saved file carries them inside it, as data: URLs.

import { getPicture, putPictureBlob } from '../logo/imageStore';
import type { ImageBlock } from '../logo/layout';

const APP = 'fejer-atelier-studio';
const VERSION = 1;

/** a picture block as a file carries it: its picture, if it has one, written into it */
type SavedImage = Omit<ImageBlock, 'src'> & { picture?: string };

const dataUrl = (blob: Blob) =>
  new Promise<string>((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(r.result as string);
    r.onerror = () => fail(r.error);
    r.readAsDataURL(blob);
  });

/** the design as a .json file, downloaded */
export async function saveDesign(design: Record<string, unknown> & { images: ImageBlock[] }) {
  const images: SavedImage[] = await Promise.all(
    design.images.map(async ({ src, ...img }) => {
      const blob = src ? await getPicture(src) : undefined;
      return blob ? { ...img, picture: await dataUrl(blob) } : img;
    }),
  );
  const file = { app: APP, version: VERSION, savedAt: new Date().toISOString(), design: { ...design, images } };
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `fejer-design-${stamp}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * A design read back from a file: its pictures put into this browser's store, each picture block
 * pointing at its own. Throws if the file isn't a studio design.
 */
export async function openDesign(file: File): Promise<Record<string, unknown>> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error('That file isn’t a design: it can’t be read as JSON.');
  }
  const f = parsed as { app?: string; design?: Record<string, unknown> };
  if (f?.app !== APP || typeof f.design !== 'object' || f.design === null) {
    throw new Error('That file isn’t a Fejér Atelier studio design.');
  }
  const design = { ...f.design };
  if (Array.isArray(design.images)) {
    design.images = await Promise.all(
      (design.images as SavedImage[]).map(async ({ picture, ...img }) => {
        if (!picture) return img;
        const blob = await fetch(picture).then((r) => r.blob());
        return { ...img, src: await putPictureBlob(blob) };
      }),
    );
  }
  return design;
}

/** opens the file picker for a design */
export function chooseDesign(onFile: (file: File) => void) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.onchange = () => {
    const file = input.files?.[0];
    if (file) onFile(file);
  };
  input.click();
}
