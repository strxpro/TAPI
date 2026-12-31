import { useLayoutEffect, useRef, useState } from 'react';
import type { VenueKind } from '../api/contract';
import { feel } from '../feel/feel';
import type { Picture } from './okno/picture';
import { cutOf, refOf } from './okno/picture';
import { PIN, pinPath } from './okno/shape';
import { watchSize } from './okno/watch';
import { Wycinek } from './okno/Wycinek';
import { pressOf, type Press } from './press';
import { Rzecz } from './Rzecz';

export interface Przystanek {
  id: string;
  /** "19:30" */
  time: string;
  /** Without a name it is a free place: the outline of a pin with `ask` in it. */
  name?: string;
  /** "co tu?" */
  ask?: string;
  picture?: Picture;
  kind?: VenueKind;
  label?: string;
  morph?: string;
}
export interface DrogaProps {
  stops: readonly Przystanek[];
  onStop(id: string, press: Press): void;
  /** px; the stops share it. By itself as much as they need. */
  height?: number;
  label: string;
  /** Low phones: smaller stickers. */
  small?: boolean;
}

/** A day as a road: what already stands on it is a sticker, what is free is an empty pin. Left, right, left. */
export function Droga({ stops, onStop, height, label, small = false }: DrogaProps) {
  const host = useRef<HTMLOListElement>(null);
  const [wide, setWide] = useState(350);
  useLayoutEffect(() => {
    if (!host.current) return;
    setWide(host.current.clientWidth);
    return watchSize(host.current, ({ w }) => setWide(w));
  }, []);
  const n = stops.length;
  const w = small ? 84 : 120;
  const H = Math.max(n * w * 0.92, height ?? n * (w + 26));
  const at = (i: number): [number, number] => [n === 1 ? wide / 2 : i % 2 ? wide - w * 0.62 : w * 0.62, (H / Math.max(1, n)) * (i + 0.5)];
  const road = stops.reduce((d, _, i) => {
    const [x, y] = at(i);
    if (!i) return `M${x} ${y}`;
    const [px, py] = at(i - 1);
    const middle = (py + y) / 2;
    return `${d}C${px} ${middle} ${x} ${middle} ${x} ${y}`;
  }, '');
  return (
    <ol ref={host} className="droga" aria-label={label} style={{ height: H }}>
      <svg className="droga-line" aria-hidden="true" viewBox={`0 0 ${wide} ${H}`} style={{ width: wide, height: H }}><path d={road} /></svg>
      {stops.map(({ id, time, name, ask, picture, kind, label: spoken, morph }, i) => {
        const [x, y] = at(i);
        const side = n === 1 ? 'under' : i % 2 ? 'left' : 'right';
        const cut = cutOf(picture);
        return (
          <li key={id} style={{ left: x - w / 2, top: y - (w * PIN) / 2, width: w, height: w * PIN }}>
            <button
              type="button"
              data-press=""
              {...(morph && { 'data-morph': morph })}
              aria-label={spoken ?? [time, name ?? ask].filter(Boolean).join(', ')}
              onClick={(event) => {
                feel('wybor');
                onStop(id, pressOf(event, event.currentTarget, morph));
              }}
            >
              {name ? (
                <>
                  <span className="droga-thing">{cut || !refOf(picture) ? <Wycinek cut={cut} {...(kind && { kind })} size={w} edge /> : <Rzecz picture={picture ?? null} size={w * 0.98} />}</span>
                  <span className="droga-says" data-side={side} style={{ maxWidth: Math.max(96, wide - w - 34) }}><b>{time}</b><span>{name}</span></span>
                </>
              ) : (
                <>
                  <svg className="droga-free" viewBox={`0 0 ${w} ${w * PIN}`} aria-hidden="true"><path d={pinPath(w)} /></svg>
                  <span className="droga-ask"><b>{time}</b>{ask ? <small>{ask}</small> : null}</span>
                </>
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
