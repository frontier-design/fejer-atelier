// The pictures people put into picture blocks, kept in the browser (IndexedDB): too big for the
// settings' local storage, and kept across reloads. A picture block refers to its picture by key.

import { useEffect, useState } from 'react';

const DB = 'fejer-brand';
const STORE = 'pictures';
/** the longest side a picture is kept at, px: plenty for a 4× export of a full page */
const MAX_SIDE = 5000;

let db: Promise<IDBDatabase> | null = null;
function open() {
  if (!db) {
    db = new Promise((done, fail) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => done(req.result);
      req.onerror = () => fail(req.error);
    });
  }
  return db;
}

function run<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>) {
  return open().then(
    (d) =>
      new Promise<T>((done, fail) => {
        const req = act(d.transaction(STORE, mode).objectStore(STORE));
        req.onsuccess = () => done(req.result);
        req.onerror = () => fail(req.error);
      }),
  );
}

export const getPicture = (key: string) => run<Blob | undefined>('readonly', (s) => s.get(key));

/**
 * Keep a picture, returning its key. It's re-encoded on the way in, so every export format can carry
 * it: a PNG stays PNG (it may be transparent), anything else (WebP, HEIC, GIF…) becomes JPEG; and a very
 * large one is brought down to MAX_SIDE on its longest side.
 */
export async function putPicture(file: Blob) {
  const bitmap = await createImageBitmap(file);
  const k = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * k);
  canvas.height = Math.round(bitmap.height * k);
  const ctx = canvas.getContext('2d')!;
  const png = file.type === 'image/png';
  if (!png) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob>((done, fail) =>
    canvas.toBlob((b) => (b ? done(b) : fail(new Error('Could not read the picture'))), png ? 'image/png' : 'image/jpeg', 0.92),
  );
  const key = crypto.randomUUID();
  await run('readwrite', (s) => s.put(blob, key));
  return key;
}

/** keep a picture as it is (one already prepared by putPicture, read back from a design file) */
export async function putPictureBlob(blob: Blob) {
  const key = crypto.randomUUID();
  await run('readwrite', (s) => s.put(blob, key));
  return key;
}

/** a picture's address for an <img>, while it's shown */
export function usePictureUrl(key: string | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!key) {
      setUrl(null);
      return;
    }
    let live = true;
    let made: string | null = null;
    getPicture(key)
      .then((blob) => {
        if (!live || !blob) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      })
      .catch(() => setUrl(null));
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [key]);
  return url;
}

/** the first picture among files (from a file picker, a paste or a drop) */
export const firstPicture = (files: FileList | File[] | null | undefined) =>
  [...(files ?? [])].find((f) => f.type.startsWith('image/')) ?? null;
