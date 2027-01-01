/**
 * The town behind the frames: the real map, faint, soft and in the light of the place, that goes where the carousel goes. Touched, it
 * opens „W pobliżu” over the same place: there is one full map in the app, with its ice, its pins and its wheel.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { VenueCard } from '../../api/contract';
import { feel, Icon } from '../../kit';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { cityOf, MapPiece, type MapPin, type PieceHandle } from '../../map';
import { clamp, lerp, onDraw, type Spring } from '../../motion';
import { router } from '../../shell/app';
import { foretell } from '../../shell/light';
import type { City, Room } from './data';
import { useLook } from './known';
import { words } from './words';

const CORNERS = [0, 0, 0, 0] as const;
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
  const locale = useLocale();
  const { venues, town } = city;
  const theme = useLook();
  const piece = useRef<PieceHandle>(null);
  const zoom = useMemo(() => Math.max(cityOf(town).zoom, 15), [town]);
  const [start] = useState(() => ({ lat: chosen.lat, lng: chosen.lng, zoom }));
  const pins = useMemo<MapPin[]>(() => venues.map(({ id, name, lat, lng }) => ({ id, label: name, lat, lng })), [venues]);

  /* The map follows the carousel, not the other way round, and nothing is rendered on the way. */
  const leading = useRef(false);
  const live = useRef({ venues, zoom });
  live.current = { venues, zoom };
  const draw = useCallback(() => {
    const map = piece.current?.map;
    if (!map) return;
    if (at.still) {
      if (leading.current) map.look(null);
      leading.current = false;
      return;
    }
    const { venues: all, zoom: close } = live.current;
    const low = clamp(Math.floor(at.p), 0, all.length - 1);
    const part = clamp(at.p - low, 0, 1);
    const [a, b] = [all[low], all[low + 1] ?? all[low]];
    if (!a || !b) return;
    leading.current = true;
    map.look({ lat: lerp(a.lat, b.lat, part), lng: lerp(a.lng, b.lng, part), zoom: close });
  }, [at]);
  useLayoutEffect(draw, [draw, theme]);
  useEffect(() => onDraw(draw), [draw]);

  const full = useMemo(() => ({ top: room.top, bottom: room.height - room.low }), [room]);
  const open = () => openMap(chosen);
  return (
    <div className="od-map" style={{ top: y, height, '--seen': FAINT[theme], '--lift': `${lift}px` } as CSSProperties} role="group" aria-label={t('map', { town: f.pick(town.name) })}>
      <MapPiece
        ref={piece} town={town} height={height} tip={tip} corners={CORNERS} full={full} start={start} follow={false} theme={theme} lean={1} locale={locale}
        pins={pins} selectedId={chosen.id} renderPin={nothing} pinAnchor="center" user={city.at} button={false} swipe="page" onAsk={open}
      />
      <button type="button" className="od-unfold" data-press="" aria-label={t('mapOpen')} onClick={open}><Icon name="map" size={18} weight={2.4} /><small>{t('mapWord')}</small></button>
    </div>
  );
});
/** Behind the frames it is a town and nothing more. */
const nothing = () => null;
