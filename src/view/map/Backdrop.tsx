/**
 * The town as a background: one small ready picture (src/view/assets/mapy/tlo) that goes where it is told. No canvas, no filter, no
 * MapLibre: a phone holds 1–2 MB for it and only moves one layer. A town without a picture leaves the place empty.
 *
 *   <Backdrop ref={town} town={town} theme="light" seen={.34} width={390} height={330} tip={270} start={venue} />
 *   town.current.look({ lat, lng })      // for every frame of a carousel; nothing is rendered
 */
import { useCallback, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import type { LatLng } from '../api/contract';
import { TLO, type Tlo } from '../assets/mapy/tlo';
import { clamp } from '../motion';
import './backdrop.css';
import { tilesOf, type World } from './geo';

export interface BackdropHandle {
  /** This place under the tip, at once. */
  look(at: LatLng): void;
}
export interface BackdropProps {
  ref?: Ref<BackdropHandle>;
  /** Id of the town. */
  town: string;
  theme: 'light' | 'dark';
  /** How much of it is seen, 0 to 1. */
  seen: number;
  /** Its window, px, and where in it the place stands, px from the top; across it stands in the middle. */
  width: number;
  height: number;
  tip: number;
  start: LatLng;
  className?: string;
}

/** What it is painted for: zoom 15 (tools/mapy/tlo.mjs), px of the screen in one tile of zoom 14. */
const TILE = 1024;

export const hasBackdrop = (town: string): boolean => town in TLO;

export function Backdrop({ ref, town, theme, seen, width, height, tip, start, className = '' }: BackdropProps) {
  const picture = useRef<HTMLImageElement>(null);
  const at = useRef<World>(tilesOf(start));
  const tlo = TLO[town];
  const src = usePicture(tlo, theme);

  const place = useCallback(() => {
    const el = picture.current;
    if (!el || !tlo) return;
    const scale = TILE / tlo.tile[0];
    // Across everything is as on the map; down it leans away, and that is in the picture already.
    const x = width / 2 - (at.current.x - tlo.at[0]) * tlo.tile[0] * scale;
    const y = tip - (at.current.y - tlo.at[1]) * tlo.tile[1] * scale;
    // The edge of the picture never comes into the window: a place out there stands a little aside.
    const [left, top] = [clamp(x, Math.min(0, width - tlo.size[0] * scale), 0), clamp(y, Math.min(0, height - tlo.size[1] * scale), 0)];
    el.style.transform = `translate3d(${left.toFixed(1)}px,${top.toFixed(1)}px,0) scale(${scale.toFixed(4)})`;
  }, [tlo, width, height, tip]);
  useLayoutEffect(place, [place, src]);
  useImperativeHandle(ref, () => ({
    look(next) {
      at.current = tilesOf(next);
      place();
    },
  }), [place]);

  return (
    <div className={`tmap-tlo ${className}`} aria-hidden="true">
      {src && tlo ? <img key={src.length} ref={picture} src={src} alt="" width={tlo.size[0]} height={tlo.size[1]} decoding="async" draggable={false} style={{ opacity: seen }} /> : null}
    </div>
  );
}

/** Opened pictures: text, not pixels. */
const opened = new Map<Tlo['light'], string>();

/** `null` until it can be painted at once. */
function usePicture(tlo: Tlo | undefined, theme: 'light' | 'dark'): string | null {
  const open = tlo?.[theme];
  const [src, setSrc] = useState(() => (open && opened.get(open)) ?? null);
  useLayoutEffect(() => {
    if (!open) return setSrc(null);
    const ready = opened.get(open);
    if (ready) return setSrc(ready);
    let here = true;
    void open().then(async ({ default: url }) => {
      opened.set(open, url);
      const image = new Image();
      image.src = url;
      await image.decode().catch(() => undefined);
      if (here) setSrc(url);
    }, () => undefined);
    return () => {
      here = false;
    };
  }, [open]);
  return src;
}
