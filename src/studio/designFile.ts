// Designs as files: everything on the page, saved to a .json file that can be passed to someone else
// and opened in their studio to bring the same design back. The pictures in picture blocks live in
// this browser only (see imageStore), so a saved file carries them inside it, as data: URLs.

import { getPicture, putPictureBlob } from '../logo/imageStore';
import type { ImageBlock } from '../logo/layout';

const APP = 'fejer-atelier-studio';
const VERSION = 2;

/** a picture block as a file carries it: its picture, if it has one, written into it */
type SavedImage = Omit<ImageBlock, 'src'> & { picture?: string };

const dataUrl = (blob: Blob) =>
  new Promise<string>((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(r.result as string);
    r.onerror = () => fail(r.error);
    r.readAsDataURL(blob);
  });

type Steps = { state?: { images?: ImageBlock[] } }[];
/** every picture block in a design: on each board's page and in each of its keyframes (a file from
 * before boards: its one page and its keyframes) */
function allImages(design: Record<string, unknown>): ImageBlock[] {
  const one = (page: unknown, keys: unknown) => [
    ...(Array.isArray(page) ? (page as ImageBlock[]) : []),
    ...(Array.isArray(keys) ? (keys as Steps) : []).flatMap((k) => k.state?.images ?? []),
  ];
  if (Array.isArray(design.boards))
    return (design.boards as { doc?: { images?: unknown }; keys?: unknown }[]).flatMap((b) => one(b.doc?.images, b.keys));
  return one(design.images, design.keyframes);
}

/** the design (its boards and their keyframes) as a .json file, downloaded. Each picture is written in
 * once, in `pictures`, by the key its blocks use */
export async function saveDesign(design: Record<string, unknown>) {
  const pictures: Record<string, string> = {};
  for (const src of new Set(allImages(design).map((i) => i.src).filter((x): x is string => !!x))) {
    const blob = await getPicture(src);
    if (blob) pictures[src] = await dataUrl(blob);
  }
  const file = { app: APP, version: VERSION, savedAt: new Date().toISOString(), design, pictures };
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
 * A design read back from a file: its pictures put into this browser's store, each picture block (on
 * the page and in the keyframes) pointing at its own. Throws if the file isn't a studio design.
 */
export async function openDesign(file: File): Promise<Record<string, unknown>> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error('That file isn’t a design: it can’t be read as JSON.');
  }
  const f = parsed as { app?: string; design?: Record<string, unknown>; pictures?: Record<string, string> };
  if (f?.app !== APP || typeof f.design !== 'object' || f.design === null) {
    throw new Error('That file isn’t a Fejér Atelier studio design.');
  }
  // the pictures into this browser, each under a new key
  const keyFor = new Map<string, string>();
  for (const [old, data] of Object.entries(f.pictures ?? {})) {
    const blob = await fetch(data).then((r) => r.blob());
    keyFor.set(old, await putPictureBlob(blob));
  }
  // a block's picture: by its key in `pictures`, or (files saved before keyframes) written into it
  const relink = async ({ picture, src, ...img }: SavedImage & { src?: string }): Promise<ImageBlock> => {
    if (src && keyFor.has(src)) return { ...img, src: keyFor.get(src) };
    if (picture) return { ...img, src: await putPictureBlob(await fetch(picture).then((r) => r.blob())) };
    return img;
  };
  const pics = (list: unknown) => (Array.isArray(list) ? Promise.all((list as SavedImage[]).map(relink)) : list);
  const steps = (keys: unknown) =>
    Array.isArray(keys)
      ? Promise.all(
          (keys as { state?: { images?: SavedImage[] } }[]).map(async (k) =>
            k.state && Array.isArray(k.state.images) ? { ...k, state: { ...k.state, images: await pics(k.state.images) } } : k,
          ),
        )
      : keys;
  const design = { ...f.design };
  if (Array.isArray(design.boards)) {
    design.boards = await Promise.all(
      (design.boards as { doc?: Record<string, unknown>; keys?: unknown }[]).map(async (b) => ({
        ...b,
        doc: b.doc ? { ...b.doc, images: await pics(b.doc.images) } : b.doc,
        keys: await steps(b.keys),
      })),
    );
  } else {
    design.images = await pics(design.images);
    design.keyframes = await steps(design.keyframes);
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
