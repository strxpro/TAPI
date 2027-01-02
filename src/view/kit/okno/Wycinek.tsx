import { useEffect, useState, type CSSProperties } from 'react';
import type { VenueKind } from '../../api/contract';
import { barwa, type Barwa } from '../../theme';
import { noteSize, useCopy } from '../kopia';
import { Rysunek } from './drawings';
import { useAddress } from './picture';
import type { Cut } from './place';

export interface WycinekProps {
  /** The thing. Without it: the drawing of the `kind`. */
  cut?: Pick<Cut, 'ref' | 'width' | 'height'> | null;
  kind?: VenueKind;
  hue?: Barwa;
  /** The longer side, px. */
  size: number;
  /** A white edge, like a sticker: what is yours or what somebody has stuck here. `true` = 5 % of the size. */
  edge?: boolean | number;
  turn?: number;
  alt?: string;
  className?: string;
  style?: CSSProperties;
}

/** Around a sticker there is so much room for its edge and its shadow, in edges. */
const ROOM = 3;
/** A sticker is baked once: the edge and the shadow are pixels, not a filter that would be counted in every frame. */
const baked = new Map<string, Promise<string | null>>();
function bake(url: string, w: number, h: number, edge: number): Promise<string | null> {
  const key = `${url}|${Math.round(w)}|${edge.toFixed(1)}`;
  let made = baked.get(key);
  if (!made) baked.set(key, (made = sticker(url, w, h, edge).catch(() => null)));
  return made;
}
async function sticker(url: string, w: number, h: number, edge: number): Promise<string | null> {
  const img = new Image();
  if (url.startsWith('http')) img.crossOrigin = 'anonymous';
  img.src = url;
  await img.decode();
  const k = Math.min(2, devicePixelRatio || 1);
  const pad = edge * ROOM * k;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * k + pad * 2);
  canvas.height = Math.ceil(h * k + pad * 2);
  const pen = canvas.getContext('2d');
  if (!pen) return null;
  const put = (x = 0, y = 0) => pen.drawImage(img, pad + x, pad + y, w * k, h * k);
  // The thing moved around in a circle and filled with white is the thing with an even edge.
  for (let i = 0; i < 24; i++) put(Math.cos((i * Math.PI) / 12) * edge * k, Math.sin((i * Math.PI) / 12) * edge * k);
  pen.globalCompositeOperation = 'source-in';
  pen.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--white') || 'white';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.globalCompositeOperation = 'source-over';
  put();
  // The shadow of paper lying on paper, under everything that is there already.
  pen.globalCompositeOperation = 'destination-over';
  pen.shadowColor = getComputedStyle(document.documentElement).getPropertyValue('--cast') || 'transparent';
  pen.shadowOffsetY = edge * 0.5 * k;
  pen.shadowBlur = edge * 1.4 * k;
  pen.drawImage(canvas, 0, 0);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/webp', 0.9));
  canvas.width = canvas.height = 0;
  return blob && URL.createObjectURL(blob);
}

/** A thing from a photograph, without the photograph. */
export function Wycinek({ cut, kind = 'other', hue, size, edge = false, turn = 0, alt, className, style }: WycinekProps) {
  const { url, gone } = useAddress(cut?.ref ?? null);
  const ratio = cut && !gone ? cut.width / cut.height : 1;
  const w = ratio >= 1 ? size : size * ratio;
  const h = w / ratio;
  const border = edge === true ? size * 0.05 : edge || 0;
  if (cut) noteSize(url, cut.width, cut.height);
  const plain = useCopy(border ? null : url, { w, h, fit: 'exact', clear: true });
  const [made, setMade] = useState<{ from: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!url || !border) return;
    let here = true;
    void bake(url, w, h, border).then((found) => here && setMade({ from: url, url: found }));
    return () => {
      here = false;
    };
  }, [url, w, h, border]);
  const mine = made?.from === url ? made : null;
  const drawn = !cut || gone;
  const pad = border * ROOM;
  return (
    <span
      className={`wycinek ${className ?? ''}`}
      data-edge={border ? (mine?.url || drawn ? 'baked' : mine ? 'filter' : '') : undefined}
      {...(hue !== undefined && barwa(hue))}
      {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true })}
      style={{ width: w, height: h, ...(turn && { rotate: `${turn}deg` }), ...(border && { '--edge-of': `${border}px` }), ...style } as CSSProperties}
    >
      {drawn ? (
        <Rysunek kind={kind} />
      ) : border && mine?.url ? (
        <img src={mine.url} alt="" decoding="async" draggable={false} style={{ left: -pad, top: -pad, width: w + pad * 2, height: h + pad * 2 }} />
      ) : (border ? url : plain) ? (
        <img src={(border ? url : plain) ?? ''} alt="" decoding="async" draggable={false} style={{ width: w, height: h }} />
      ) : null}
    </span>
  );
}
