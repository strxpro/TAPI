import type { CSSProperties } from 'react';
import type { VenueCard } from '@tapi/api/contract';
import { KRAKOW_OUTLINE as KRAKOW } from '@tapi/map/outline';
import { toneFor } from '@tapi/theme/tokens';
import m from '@/styles/home.module.css';

/** The drawing of Kraków from the app. x and y in tens of metres, measured from the middle of the shown part. */
const MIDDLE = { lat: 50.0525, lng: 19.9455 };
const at = (lng: number, lat: number): [number, number] => [(lng - MIDDLE.lng) * 7_150, (MIDDLE.lat - lat) * 11_130];
const path = (line: readonly (readonly [number, number])[]): string =>
  line.map(([lng, lat], i) => `${i ? 'L' : 'M'}${at(lng, lat).map((n) => n.toFixed(1)).join(' ')}`).join('');

/** The city under fog with the places a visit would uncover. Real positions, the order of the list. */
export function FogMap({ venues }: { venues: VenueCard[] }) {
  const spots = venues.map((venue) => ({ id: venue.id, tone: toneFor(venue.id), xy: at(venue.lng, venue.lat) }))
    .filter(({ xy: [x, y] }) => Math.abs(x) < 95 && Math.abs(y) < 125);
  // Far from each other first, so the holes open all over the map.
  const open: typeof spots = [];
  while (open.length < Math.min(6, spots.length)) {
    const next = spots.filter((s) => !open.includes(s)).map((s) => ({ s, d: Math.min(...open.map((o) => Math.hypot(o.xy[0] - s.xy[0], o.xy[1] - s.xy[1])), 999) })).sort((a, b) => b.d - a.d)[0];
    if (!next) break;
    open.push(next.s);
  }
  const [me] = open;
  return (
    <svg className={m.map} viewBox="-100 -125 200 250" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <clipPath id="odkryte">
        {open.map(({ id, xy: [x, y] }, i) => <circle key={id} className={m.hole} style={{ '--n': i } as CSSProperties} cx={x} cy={y} r={i % 2 ? 40 : 47} />)}
      </clipPath>
      <g clipPath="url(#odkryte)">
        <rect className={m.land} x="-400" y="-400" width="800" height="800" />
        <path className={m.river} d={path(KRAKOW.river)} strokeWidth={KRAKOW.riverM / 6} />
        {KRAKOW.parks.map((park, i) => <path key={i} className={m.park} d={`${path(park)}Z`} />)}
        <path className={m.ring} d={path(KRAKOW.ring)} />
        {KRAKOW.borders.map((line, i) => <path key={i} className={m.road} d={path(line)} />)}
        {spots.map(({ id, tone, xy: [x, y] }) => id === me?.id ? null : <g key={id} data-tone={tone}><circle className={m.spot} cx={x} cy={y} r="8" /></g>)}
      </g>
      {me && <circle data-seat="" cx={me.xy[0]} cy={me.xy[1]} r="11" />}
    </svg>
  );
}
