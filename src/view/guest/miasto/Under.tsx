/**
 * The town under the frames: a strip of the real map that goes where the carousel goes, and moves the carousel when a sign on it is
 * touched. Pulled up or touched it grows over the whole screen under the finger, and the carousel becomes the list „W pobliżu”.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { metresBetween } from '../../api';
import type { Town, VenueCard } from '../../api/contract';
import { feel, Icon, PodpisLokalu, pressOf, ZnakLokalu } from '../../kit';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { cityOf, MapPiece, type MapPin, type PieceHandle, type PieceStage, type PinState } from '../../map';
import { clamp, lerp, onDraw, smooth, type Spring } from '../../motion';
import { onBack } from '../../feel/bridge';
import { router } from '../../shell/app';
import { barwa, look, onTheme } from '../../theme';
import type { City, Room } from './data';
import { openVenue } from './rows';
import { words } from './words';

const CORNERS = [34, 34, 0, 0] as const;
const FLY_MS = 420;
/** The list on the full map takes this part of the room between the line at the top and the bar. */
const LIST = { tall: 0.46, low: 0.58 };
const IN_LIST = 20;

const useLook = () => {
  const [now, set] = useState(look);
  useEffect(() => onTheme(() => set(look())), []);
  return now;
};

export interface UnderProps {
  city: City;
  room: Room;
  /** Which place is in the middle, between two while it moves. */
  at: Spring;
  y: number;
  height: number;
  /** Where the tip of the frame points, px from the top of the map. */
  tip: number;
  chosen: VenueCard;
  /** What lies on the map while it is a strip: it goes away as the map opens. */
  above: RefObject<HTMLElement | null>;
  below: RefObject<HTMLElement | null>;
  onPin(id: string): void;
}

export const Under = memo(function Under({ city, room, at, y, height, tip, chosen, above, below, onPin }: UnderProps) {
  const t = useT(words);
  const f = useFormat();
  const locale = useLocale();
  const w = glossary[locale];
  const { venues, town, active } = city;
  const theme = useLook();
  const piece = useRef<PieceHandle>(null);
  const [stage, setStage] = useState<PieceStage>('shut');
  const zoom = useMemo(() => Math.max(cityOf(town).zoom, 15), [town]);
  const [start] = useState(() => ({ lat: chosen.lat, lng: chosen.lng, zoom }));
  const pins = useMemo<MapPin[]>(() => venues.map(({ id, name, lat, lng }) => ({ id, label: name, lat, lng })), [venues]);
  const byId = useMemo(() => new Map(venues.map((venue) => [venue.id, venue])), [venues]);
  const shut = stage === 'shut';

  /* The map follows the carousel, not the other way round, and nothing is rendered on the way. */
  const flying = useRef(false);
  const leading = useRef(false);
  const live = useRef({ venues, zoom });
  live.current = { venues, zoom };
  const draw = useCallback(() => {
    const handle = piece.current;
    const open = handle?.open.p ?? 0;
    const [over, under] = [above.current, below.current];
    if (over) {
      over.style.opacity = (1 - smooth(open, 0, 0.3)).toFixed(3);
      over.style.transform = open ? `translateY(${(-24 * open).toFixed(1)}px)` : '';
      over.style.visibility = open > 0.31 ? 'hidden' : 'visible';
    }
    if (under) {
      under.style.opacity = (1 - smooth(open, 0, 0.3)).toFixed(3);
      under.style.visibility = open > 0.31 ? 'hidden' : 'visible';
    }
    const map = handle?.map;
    if (!map) return;
    if (at.still) {
      flying.current = false;
      if (leading.current) map.look(null);
      leading.current = false;
      return;
    }
    if (flying.current) return;
    const { venues: all, zoom: close } = live.current;
    const low = clamp(Math.floor(at.p), 0, all.length - 1);
    const part = clamp(at.p - low, 0, 1);
    const [a, b] = [all[low], all[low + 1] ?? all[low]];
    if (!a || !b) return;
    leading.current = true;
    map.look({ lat: lerp(a.lat, b.lat, part), lng: lerp(a.lng, b.lng, part), zoom: open > 0.01 ? map.zoom() : close });
  }, [at, above, below]);
  useEffect(() => onDraw(draw), [draw]);

  const go = useCallback((id: string) => {
    const venue = byId.get(id);
    if (!venue) return;
    feel('wybor');
    // Straight there, also past ten others: the carousel comes from its own side.
    flying.current = true;
    const map = piece.current?.map;
    void map?.flyTo(venue, { zoom: piece.current && piece.current.open.p > 0.5 ? map.zoom() : zoom, ms: FLY_MS });
    onPin(id);
  }, [byId, onPin, zoom]);

  // „Wstecz” folds the map first. Leaving the tab folds it too, so that nobody comes back to a screen without a way out.
  const fold = useCallback(() => piece.current?.fold(), []);
  useEffect(() => (shut || !active ? undefined : onBack(fold)), [shut, active, fold]);
  useEffect(() => {
    if (!active) piece.current?.put(false);
  }, [active]);

  const list = Math.round((room.low - room.top) * (room.height > 740 ? LIST.tall : LIST.low));
  const full = useMemo(() => ({ top: room.top, bottom: room.height - room.low + list }), [room, list]);
  const sign = useCallback((pin: MapPin, { selected, count }: PinState) => {
    const venue = byId.get(pin.id);
    if (!venue) return null;
    // Under the tip of the frame the place itself is above; the ground keeps only its mark.
    if (selected && shut) return <i className="od-spot" />;
    return (
      <span className="od-sign" data-selected={selected || undefined}>
        <ZnakLokalu venue={venue} size={selected ? 48 : 34} rim />
        {count > 1 ? <b>{count}</b> : null}
      </span>
    );
  }, [byId, shut]);
  const from = city.at ?? chosen;
  const nearest = useMemo(() => [...venues].sort((a, b) => metresBetween(from, a) - metresBetween(from, b)).slice(0, IN_LIST), [venues, from]);

  return (
    <div className="od-map" data-open={!shut || undefined} style={{ top: y, height }} role="group" aria-label={t('map', { town: f.pick(town.name) })}>
      <MapPiece
        ref={piece} town={town} height={height} tip={tip} corners={CORNERS} full={full} start={start} follow={false} theme={theme} locale={locale}
        pins={pins} selectedId={chosen.id} renderPin={sign} pinAnchor="center" onPin={(pin) => go(pin.id)} onStage={setStage}
        user={city.at} button={false} swipe="page"
      >
        {({ grip }) => (shut ? null : (
          <section className="od-list" style={{ height: list + room.height - room.low, paddingBottom: room.height - room.low }} aria-label={t('nearby')}>
            <header {...grip}>
              <i aria-hidden="true" />
              <h2>{t('nearby')}</h2>
              <button type="button" data-press="" onClick={() => { feel('dotyk'); router.select('guest.map'); }}>{t('mapAll')}<Icon name="next" size={14} weight={2.8} /></button>
              <button type="button" className="od-fold" data-press="" aria-label={t('mapFold')} onClick={fold}><Icon name="down" size={20} weight={2.6} /></button>
            </header>
            <ul>
              {nearest.map((venue) => (
                <li key={venue.id} data-on={venue.id === chosen.id || undefined} {...barwa(venue)}>
                  <button type="button" data-press="" aria-pressed={venue.id === chosen.id} onClick={() => go(venue.id)}>
                    <PodpisLokalu venue={venue} size={44} note={[city.at || venue.id !== chosen.id ? f.distance(metresBetween(from, venue)) : w.venueKinds[venue.kind], f.open(venue.open, { timeZone: town.timezone })].join(' · ')} />
                  </button>
                  <button type="button" className="od-in" data-press="" aria-label={t('enterNamed', { name: venue.name })} onClick={(event) => { feel('rosnie'); openVenue(venue)(pressOf(event, event.currentTarget)); }}><Icon name="next" size={18} weight={2.6} /></button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </MapPiece>
      {shut ? <button type="button" className="od-unfold" data-press="" aria-label={t('mapUnfold')} style={{ touchAction: 'none' }} onPointerDown={(event) => piece.current?.grip.onPointerDown(event)} onClick={() => piece.current?.unfold()}><Icon name="up" size={20} weight={2.6} /></button> : null}
    </div>
  );
});
