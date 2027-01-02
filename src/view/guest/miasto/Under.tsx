/**
 * The town behind the frames: a small ready picture of it, faint, soft and in the light of the place, that goes where the carousel
 * goes. Touched, it opens „W pobliżu” over the same place: there is one real map in the app.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { feel } from '../../kit';
import { useFormat, useT } from '../../i18n/core';
import { Backdrop, hasBackdrop, type BackdropHandle } from '../../map/Backdrop';
import { clamp, lerp, onDraw, type Spring } from '../../motion';
import { router } from '../../shell/app';
import { foretell } from '../../shell/light';
import type { City, Room } from './data';
import { useLook } from './known';
import type { Slide } from './slides';
import { words } from './words';

/** How much of the map is seen: it is only a background. */
const FAINT = { light: 0.34, dark: 0.4 };

export interface UnderProps {
  city: City;
  room: Room;
  /** Which place is in the middle, between two while it moves. */
  at: Spring;
  y: number;
  height: number;
  /** Where the tip of the frame points, px from the top of the map. */
  tip: number;
  /** Something stands on the lower edge of the map: its sources go so much higher. */
  lift: number;
  slides: readonly Slide[];
  chosen: Slide;
}
/** „W pobliżu” with this place in the middle, out of what was touched. */
export function openMap({ venue, event, hue }: Slide): void {
  const place = venue ?? event.venue;
  feel('rosnie');
  foretell('guest.map', place ?? hue);
  router.open({ name: 'guest.map', params: place ? { venueId: place.id } : {} });
}

export const Under = memo(function Under({ city: { town }, room, at, y, height, tip, lift, slides, chosen }: UnderProps) {
  const t = useT(words);
  const f = useFormat();
  const theme = useLook();
  const picture = useRef<BackdropHandle>(null);
  const [start] = useState(() => chosen.at);

  /* The town follows the carousel, not the other way round, and nothing is rendered on the way. */
  const live = useRef(slides);
  live.current = slides;
  const was = useRef(NaN);
  const draw = useCallback(() => {
    if (at.p === was.current) return;
    was.current = at.p;
    const all = live.current;
    const low = clamp(Math.floor(at.p), 0, all.length - 1);
    const part = clamp(at.p - low, 0, 1);
    const [a, b] = [all[low]?.at, (all[low + 1] ?? all[low])?.at];
    if (a && b) picture.current?.look({ lat: lerp(a.lat, b.lat, part), lng: lerp(a.lng, b.lng, part) });
  }, [at]);
  useLayoutEffect(() => {
    was.current = NaN;
    draw();
  }, [draw, slides]);
  useEffect(() => onDraw(draw), [draw]);

  return (
    <div className="od-map" style={{ top: y, height, '--lift': `${lift}px` } as CSSProperties} role="group" aria-label={t('map', { town: f.pick(town.name) })}>
      <div className="od-town-behind" onClick={() => openMap(chosen)}>
        <Backdrop ref={picture} town={town.id} theme={theme} seen={FAINT[theme]} width={room.width} height={height} tip={tip} start={start} />
      </div>
      {hasBackdrop(town.id) ? <span className="od-credit-map">© OpenStreetMap</span> : null}
    </div>
  );
});
