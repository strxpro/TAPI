/**
 * The town behind the frames: a small ready picture of it, faint, soft and in the light of the place, that goes where the carousel
 * goes. Touched, it opens „W pobliżu” over the same place: there is one real map in the app, with its ice, its pins and its wheel.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { VenueCard } from '../../api/contract';
import { feel, Icon } from '../../kit';
import { useFormat, useT } from '../../i18n/core';
import { Backdrop, hasBackdrop, type BackdropHandle } from '../../map/Backdrop';
import { clamp, lerp, onDraw, type Spring } from '../../motion';
import { router } from '../../shell/app';
import { foretell } from '../../shell/light';
import type { City, Room } from './data';
import { useLook } from './known';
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
  /** Something stands on the lower edge of the map: its button and its sources go so much higher. */
  lift: number;
  chosen: VenueCard;
}
/** „W pobliżu” with this place in the middle, out of what was touched. */
export function openMap(venue: VenueCard): void {
  feel('rosnie');
  foretell('guest.map', venue);
  router.open({ name: 'guest.map', params: { venueId: venue.id } });
}

export const Under = memo(function Under({ city, room, at, y, height, tip, lift, chosen }: UnderProps) {
  const t = useT(words);
  const f = useFormat();
  const { venues, town } = city;
  const theme = useLook();
  const picture = useRef<BackdropHandle>(null);
  const [start] = useState(() => ({ lat: chosen.lat, lng: chosen.lng }));

  /* The town follows the carousel, not the other way round, and nothing is rendered on the way. */
  const live = useRef(venues);
  live.current = venues;
  const was = useRef(NaN);
  const draw = useCallback(() => {
    if (at.p === was.current) return;
    was.current = at.p;
    const all = live.current;
    const low = clamp(Math.floor(at.p), 0, all.length - 1);
    const part = clamp(at.p - low, 0, 1);
    const [a, b] = [all[low], all[low + 1] ?? all[low]];
    if (a && b) picture.current?.look({ lat: lerp(a.lat, b.lat, part), lng: lerp(a.lng, b.lng, part) });
  }, [at]);
  useLayoutEffect(() => {
    was.current = NaN;
    draw();
  }, [draw, venues]);
  useEffect(() => onDraw(draw), [draw]);

  const open = () => openMap(chosen);
  return (
    <div className="od-map" style={{ top: y, height, '--lift': `${lift}px` } as CSSProperties} role="group" aria-label={t('map', { town: f.pick(town.name) })}>
      <div className="od-town-behind" onClick={open}>
        <Backdrop ref={picture} town={town.id} theme={theme} seen={FAINT[theme]} width={room.width} height={height} tip={tip} start={start} />
      </div>
      {hasBackdrop(town.id) ? <span className="od-credit-map">© OpenStreetMap</span> : null}
      <button type="button" className="od-unfold" data-press="" aria-label={t('mapOpen')} onClick={open}><Icon name="map" size={18} weight={2.4} /><small>{t('mapWord')}</small></button>
    </div>
  );
});
