/**
 * The town behind the frames: the real map, faint, soft and in the light of the place, that goes where the carousel goes. Touched or
 * pulled by its button it grows sharp over the whole screen under the finger, and the carousel becomes the list „W pobliżu”.
 */
import { lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { metresBetween } from '../../api';
import type { Town, VenueCard } from '../../api/contract';
import { feel, Icon, PodpisLokalu, pressOf, ZnakLokalu } from '../../kit';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { kindText } from '../../i18n/kind';
import { cityOf, MapPiece, type MapPin, type PieceHandle, type PieceStage, type PinState } from '../../map';
import { clamp, lerp, onDraw, smooth, type Spring } from '../../motion';
import { onBack } from '../../feel/bridge';
import { router } from '../../shell/app';
import { barwa, look } from '../../theme';
import type { City, Room } from './data';
import { useLook } from './known';
import { openVenue } from './rows';
import type { WheelHandle } from './Wheel';
import { words } from './words';

const Wheel = lazy(() => import('./Wheel'));
const CORNERS = [0, 0, 0, 0] as const;
/** How much of the map is seen while it is only a background. */
const FAINT = { light: 0.34, dark: 0.4 };
const FLY_MS = 420;
/** The list on the full map takes this part of the room between the line at the top and the bar. */
const LIST = { tall: 0.46, low: 0.58 };
const IN_LIST = 20;
/** The sign one goes in through, px. */
const DOOR = 48;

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
  piece: RefObject<PieceHandle | null>;
  /** What lies on the map while it is a background: it goes away as the map opens. */
  above: RefObject<HTMLElement | null>;
  cap: RefObject<HTMLElement | null>;
  onPin(id: string): void;
}

export const Under = memo(function Under({ city, room, at, y, height, tip, chosen, piece, above, cap, onPin }: UnderProps) {
  const t = useT(words);
  const f = useFormat();
  const locale = useLocale();
  const { venues, town, active } = city;
  const theme = useLook();
  const host = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<PieceStage>('shut');
  const zoom = useMemo(() => Math.max(cityOf(town).zoom, 15), [town]);
  const [start] = useState(() => ({ lat: chosen.lat, lng: chosen.lng, zoom }));
  const pins = useMemo<MapPin[]>(() => venues.map(({ id, name, lat, lng }) => ({ id, label: name, lat, lng })), [venues]);
  const byId = useMemo(() => new Map(venues.map((venue) => [venue.id, venue])), [venues]);
  const shut = stage === 'shut';
  const wheel = useRef<WheelHandle>(null);
  const [dialing, setDialing] = useState(false);

  /* The map follows the carousel, not the other way round, and nothing is rendered on the way. */
  const flying = useRef(false);
  const leading = useRef(false);
  /** Where the map begins on the screen, read when it starts to open. */
  const edge = useRef(0);
  const live = useRef({ venues, zoom, faint: FAINT[theme], rim: 0 });
  const list = Math.round((room.low - room.top) * (room.height > 740 ? LIST.tall : LIST.low));
  // The map is laid out for the whole screen; behind a low tip its sheet begins this much under the edge of the window.
  live.current = { venues, zoom, faint: FAINT[theme], rim: Math.max(0, tip - (room.top + room.low - list) / 2) };
  const draw = useCallback(() => {
    const handle = piece.current;
    const open = handle?.open.p ?? 0;
    const [over, veil] = [above.current, cap.current];
    host.current?.style.setProperty('--seen', lerp(live.current.faint, 1, smooth(open, 0, 0.55)).toFixed(3));
    if (veil) {
      // The soft edge goes up with the edge of the map, and only then away.
      if (open && !edge.current) edge.current = host.current?.getBoundingClientRect().top ?? 0;
      if (!open) edge.current = 0;
      veil.style.transform = `translateY(${lerp(live.current.rim, -edge.current, open).toFixed(1)}px)`;
      veil.style.opacity = (1 - smooth(open, 0.45, 0.95)).toFixed(3);
    }
    if (over) {
      over.style.opacity = (1 - smooth(open, 0, 0.3)).toFixed(3);
      over.style.transform = open ? `translateY(${(-24 * open).toFixed(1)}px)` : '';
      over.style.visibility = open > 0.31 ? 'hidden' : 'visible';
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
  }, [at, above, cap, piece]);
  useLayoutEffect(draw, [draw, theme]);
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
  }, [byId, onPin, zoom, piece]);

  // „Wstecz” folds the map first. Leaving the tab folds it too, so that nobody comes back to a screen without a way out.
  const fold = useCallback(() => piece.current?.fold(), [piece]);
  useEffect(() => (shut || !active ? undefined : onBack(fold)), [shut, active, fold]);
  useEffect(() => {
    if (!active) piece.current?.put(false);
  }, [active, piece]);

  const full = useMemo(() => ({ top: room.top, bottom: room.height - room.low + list }), [room, list]);
  const sign = useCallback((pin: MapPin, { selected, count }: PinState) => {
    const venue = byId.get(pin.id);
    if (!venue) return null;
    // Behind the frames it is a town and nothing more.
    if (shut) return null;
    return (
      <span className="od-sign" data-selected={selected || undefined}>
        <ZnakLokalu venue={venue} size={selected ? 48 : 34} rim />
        {count > 1 ? <b>{count}</b> : null}
      </span>
    );
  }, [byId, shut]);
  /** Through the door, past the last level of the wheel: the place grows out of its own pin. */
  const enter = (venue: VenueCard) => {
    const at = piece.current?.map?.point(venue) ?? { x: room.width / 2, y: (full.top + room.height - full.bottom) / 2 };
    const rect = { x: at.x - DOOR / 2, y: at.y - DOOR / 2, width: DOOR, height: DOOR };
    openVenue(venue)({ point: at, rect, morph: { id: `venue-${venue.id}`, rect } });
  };
  const from = city.at ?? chosen;
  const nearest = useMemo(() => [...venues].sort((a, b) => metresBetween(from, a) - metresBetween(from, b)).slice(0, IN_LIST), [venues, from]);

  return (
    <div ref={host} className="od-map" data-open={!shut || undefined} data-dialing={dialing || undefined} style={{ top: y, height }} role="group" aria-label={t('map', { town: f.pick(town.name) })}>
      <MapPiece
        ref={piece} town={town} height={height} tip={tip} corners={CORNERS} full={full} start={start} follow={false} theme={theme} locale={locale}
        pins={pins} selectedId={chosen.id} renderPin={sign} pinAnchor="center" onPin={(pin) => go(pin.id)} onStage={setStage} onMove={({ zoom: now }) => wheel.current?.moved(now)}
        user={city.at} button={false} swipe="page"
      >
        {({ grip }) => (shut ? null : (<>
          {stage === 'full' && active ? <Suspense fallback={null}><Wheel ref={wheel} piece={piece} room={room} chosen={chosen} venues={venues} free={full} onEnter={enter} onHold={setDialing} /></Suspense> : null}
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
                    <PodpisLokalu venue={venue} size={44} note={[city.at || venue.id !== chosen.id ? f.distance(metresBetween(from, venue)) : kindText(venue, locale), f.open(venue.open, { timeZone: town.timezone })].join(' · ')} />
                  </button>
                  <button type="button" className="od-in" data-press="" aria-label={t('enterNamed', { name: venue.name })} onClick={(event) => { feel('rosnie'); openVenue(venue)(pressOf(event, event.currentTarget)); }}><Icon name="next" size={18} weight={2.6} /></button>
                </li>
              ))}
            </ul>
          </section>
        </>))}
      </MapPiece>
      {shut ? <button type="button" className="od-unfold" data-press="" aria-label={t('mapUnfold')} style={{ touchAction: 'none' }} onPointerDown={(event) => piece.current?.grip.onPointerDown(event)} onClick={() => piece.current?.unfold()}><Icon name="map" size={21} weight={2.2} /></button> : null}
    </div>
  );
});
