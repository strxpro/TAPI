/**
 * Pictures with as many points as are seen. A photograph of a million points in a circle of 66 px costs the phone 4 MB and its decoding
 * falls into the middle of a movement; a copy of the same circle costs 0.1 MB. Every copy is made once, off the page, and the large
 * picture is let go right after.
 */
import { useEffect, useRef, useState } from 'react';

export interface Need {
  /** What the picture is laid out in, CSS px. */
  w: number;
  h: number;
  /** `cover`: it fills this box and sticks out of it; `exact`: this is the whole picture. */
  fit?: 'cover' | 'exact';
  /** It has nothing around it: a thing cut out. */
  clear?: boolean;
}

/** More points than this nobody can tell, on a screen of any density. */
const MOST_DENSE = 2;
/** A copy is only worth it when it is so much smaller, in points. */
const WORTH = 0.55;
/** Sizes of copies, longer side in points, each a fifth larger than the one before: a little other box takes the same copy. */
const step = (px: number): number => Math.ceil(1.2 ** Math.ceil(Math.log(px) / Math.log(1.2)));
/** So many at a time: the phone has other things to do. */
const AT_ONCE = 2;

const sizes = new Map<string, readonly [number, number]>();
/** Address of a copy, or the picture itself, when it is small enough. */
const copies = new Map<string, string>();
const making = new Map<string, Promise<string>>();
/** Servers that do not let their pixels be read. */
const closed = new Set<string>();
const waiting: (() => void)[] = [];
let busy = 0;

const wanted = ({ w, h, fit = 'cover', clear }: Need): string => {
  const dense = Math.min(MOST_DENSE, window.devicePixelRatio || 1);
  return `${step(Math.max(1, w * dense))}×${step(Math.max(1, h * dense))} ${fit}${clear ? ' clear' : ''}`;
};
/** How many points wide a copy has to be; `null` = the picture itself is right. */
function widthOf([nw, nh]: readonly [number, number], { w, h, fit = 'cover' }: Need): number | null {
  const dense = Math.min(MOST_DENSE, window.devicePixelRatio || 1);
  const [x, y] = [step(Math.max(1, w * dense)) / nw, step(Math.max(1, h * dense)) / nh];
  const scale = fit === 'cover' ? Math.max(x, y) : Math.min(x, y);
  return scale * scale < WORTH ? Math.max(1, Math.round(nw * scale)) : null;
}
/** Which picture a copy is of, for `data-of`: two copies of one photograph have two addresses. */
export const nameOf = (url: string): string | undefined => (url.length < 300 ? url : undefined);
const hostOf = (url: string): string | null => (/^https?:/.test(url) ? new URL(url).host : null);

async function shrink(url: string, need: Need): Promise<string> {
  const host = hostOf(url);
  if (host && closed.has(host)) return url;
  const img = new Image();
  img.decoding = 'async';
  if (host) img.crossOrigin = 'anonymous';
  img.src = url;
  try {
    await img.decode();
  } catch {
    // Not this picture's fault, or it is: the one on the page will find out and say so.
    if (host) closed.add(host);
    return url;
  }
  const size = [img.naturalWidth, img.naturalHeight] as const;
  sizes.set(url, size);
  const width = widthOf(size, need);
  if (width === null) return url;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.max(1, Math.round((width * size[1]) / size[0]));
  const pen = canvas.getContext('2d', { alpha: Boolean(need.clear) });
  if (!pen) return url;
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.src = '';
  const blob = await new Promise<Blob | null>((done) => (need.clear ? canvas.toBlob(done, 'image/webp', 0.9) : canvas.toBlob(done, 'image/jpeg', 0.88)));
  canvas.width = canvas.height = 0;
  return blob ? URL.createObjectURL(blob) : url;
}

function make(key: string, url: string, need: Need): Promise<string> {
  let made = making.get(key);
  if (made) return made;
  made = (async () => {
    if (busy >= AT_ONCE) await new Promise<void>((go) => waiting.push(go));
    busy++;
    try {
      const copy = await shrink(url, need).catch(() => url);
      copies.set(key, copy);
      return copy;
    } finally {
      busy--;
      making.delete(key);
      waiting.shift()?.();
    }
  })();
  making.set(key, made);
  return made;
}

/** Data tells the size of a picture before it comes: then a large one is not held up by the question. */
export function noteSize(url: string | null, width: number | undefined, height: number | undefined): void {
  if (url && width && height && !sizes.has(url)) sizes.set(url, [width, height]);
}

/**
 * The address to show in `<img src>`: of a copy, or of the picture itself when it has no more points than are seen. `null` while the
 * copy is being made. When the box changes, the last one stays until the next is there.
 */
export function useCopy(url: string | null, need: Need | null): string | null {
  const last = useRef<{ url: string; src: string } | null>(null);
  const [, again] = useState(0);
  const size = url ? sizes.get(url) : undefined;
  const seen = need && need.w > 0 && need.h > 0 ? need : null;
  const key = url && seen ? `${wanted(seen)} ${url}` : null;
  const ready = !url || !seen || !key ? null : size && widthOf(size, seen) === null ? url : (copies.get(key) ?? null);
  useEffect(() => {
    if (!key || !url || !seen) return;
    if (ready) return void (last.current = { url, src: ready });
    let here = true;
    void make(key, url, seen).then(() => here && again((n) => n + 1));
    return () => {
      here = false;
    };
  // `key` says all there is in `seen`.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, url, ready]);
  return ready ?? (last.current?.url === url ? last.current?.src ?? null : null);
}
