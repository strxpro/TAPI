/** The layers of the pin pulled apart: a stripe for every step. A known one grows into its scene; the rest are only a sliver of colour. */
import { useEffect, useRef } from 'react';
import { Nazwa, PIN, windowPath, Wycinek, zoom, type Box, type WycinekProps } from '../../../kit';
import { clamp, lerp, onDraw, smooth, Spring, SPRINGS } from '../../../motion';
import { barwa } from '../../../theme';

export interface Stripe { id: string; hue: number; word: string; cut: WycinekProps['cut'] }
const SLIVER = 13;
/** Where the stripes stand when the rainbow is open. */
export function stripes(count: number, known: number, top: number, h: number): { y: number; h: number }[] {
  const free = h - top - 20 - (count - known) * SLIVER;
  const high = clamp(free / known, 44, 88);
  let y = top;
  return Array.from({ length: count }, (_, i) => {
    const at = { y, h: i < known ? high : SLIVER };
    y += at.h;
    return at;
  });
}
export interface TeczaProps {
  all: readonly Stripe[];
  known: number;
  at: number;
  room: { w: number; h: number };
  top: number;
  /** 0 = folded in the pin, 1 = open. */
  open: Spring;
  sign: { x: number; y: number; s: number };
  onPick(i: number, from: Box): void;
  onClose(): void;
}
export function Tecza({ all, known, at, room, top, open, sign, onPick, onClose }: TeczaProps) {
  const box = useRef<HTMLDivElement>(null);
  const rows = useRef<(HTMLElement | null)[]>([]);
  const places = stripes(all.length, known, top, room.h);
  const last = places.at(-1)!;
  const tall = last.y + last.h - top;
  useEffect(() => {
    const late = new Spring(open.p, SPRINGS.lag);
    const draw = () => {
      const q = open.p;
      if (Math.abs(late.t - q) > 0.001) late.to(q);
      const wide = smooth(q, 0, 0.42);
      const pin = { x: sign.x - sign.s / 2, y: sign.y - (sign.s * PIN) / 2, w: sign.s, h: sign.s * PIN };
      if (box.current) box.current.style.clipPath = `path('${windowPath({ x: lerp(pin.x, 0, wide), y: lerp(pin.y, top, wide), w: lerp(pin.w, room.w, wide), h: Math.max(pin.h, tall * Math.max(q, late.p)) }, wide, 30 * (1 - smooth(q, 0.8, 1)) + 1)}')`;
      rows.current.forEach((row, i) => {
        const place = places[i];
        if (!row || !place) return;
        // The lower ones come after the finger, each a little later than the one above it.
        const now = lerp(q, late.p, i / all.length);
        row.style.transform = `translateY(${(top + (place.y - top) * now).toFixed(1)}px)`;
      });
    };
    draw();
    return onDraw(draw);
  });
  return (
    <div className="ws-tecza" data-chrome="" onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); onClose(); } }}>
      <div className="ws-tecza-off" onPointerDown={onClose} />
      <div ref={box} className="ws-tecza-in">
        {all.map(({ id, hue, word, cut }, i) => {
          const place = places[i]!;
          const style = { height: place.h + 40, zIndex: i };
          if (i >= known) return <i key={id} ref={(el) => { rows.current[i] = el; }} className="ws-pas" style={style} {...barwa(hue)} />;
          return (
            <button key={id} ref={(el) => { rows.current[i] = el; }} type="button" className="ws-pas" style={style} {...barwa(hue)} aria-current={i === at ? 'step' : undefined}
              onClick={() => onPick(i, { x: 0, y: place.y, w: room.w, h: place.h })}>
              <span style={{ height: place.h }}>
                <Nazwa as="b" lines={1} max={Math.min(46, place.h * 0.62) / zoom()} width={room.w * 0.62} height={place.h}>{word}</Nazwa>
                <i className="ws-pas-cut"><Wycinek cut={cut} size={place.h * 1.22} turn={i % 2 ? 7 : -6} /></i>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
