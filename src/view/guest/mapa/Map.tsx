/** The map: the city under its fog, a search and the kinds on top, "Odkryta mapa" or the chosen place at the bottom. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { data, useQuery, useSession } from '../../api';
import type { EventCard, LatLng, VenuePin } from '../../api/contract';
import { CITY } from '../../config/business';
import { location, open } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Chip, feel, Icon, IconButton, KIND_ICON, say, Screen, SearchField, SectionHead, VenueRow } from '../../kit';
import { CityMap, distanceM, type CityMapHandle, type MapPin } from '../../map';
import { router, sheets, useNav } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { look, onTheme } from '../../theme';
import { EVENT_ICON, EventLine, VenueLine } from '../miasto/rows';
import { rememberVenues } from '../miasto/known';
import { Card } from './Card';
import { copy } from './copy';
import { inCity, KINDS, useDiscovery, usePlaces, type Category } from './places';
import { Ring } from './Ring';
import './mapa.css';

type Me = LatLng & { accuracyM: number };
const CATEGORIES: readonly Category[] = ['all', 'food', 'coffee', 'night', 'events', 'other'];
const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').toLowerCase();

export default function Map({ params, entryKey, active }: ScreenProps<'guest.map'>) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const w = glossary[locale];
  const signedIn = Boolean(useSession()?.me);
  const { query, pins: all, cards } = usePlaces();
  const discovery = useDiscovery(all);
  const fog = useQuery('tap.fog', {}, { enabled: signedIn }).data;
  const map = useRef<CityMapHandle>(null);
  const [theme, setTheme] = useState(look);
  const [category, setCategory] = useState<Category>('all');
  const [chosen, setChosen] = useState<string | null>(null);
  const [q, setQ] = useState('');
  /** Shown as a list: all of them, or the ones that stand in one building. */
  const [listed, setListed] = useState<'all' | readonly string[] | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [locating, setLocating] = useState(false);
  // Building the map takes a few frames: they belong to the movement that brings the screen, so it waits for the end.
  const still = useNav().transition === null;
  const [settled, setSettled] = useState(still);
  useEffect(() => {
    if (still) setSettled(true);
  }, [still]);
  const view = useRef<(LatLng & { zoom?: number }) | undefined>(undefined);
  useEffect(() => onTheme(() => setTheme(look())), []);

  const isEvents = category === 'events';
  const happening = useQuery('events.list', { limit: 30 }, { enabled: isEvents });
  const events = useMemo(() => (happening.data?.items ?? []).filter((event) => !event.cancelled && inCity(event.place)), [happening.data]);
  const shown = useMemo(() => (category === 'all' ? all : category === 'events' ? [] : all.filter((pin) => KINDS[category].includes(pin.kind))), [all, category]);
  const pins = useMemo(
    (): MapPin[] =>
      isEvents
        ? events.map((event) => ({ id: event.id, lat: event.place.lat, lng: event.place.lng, label: f.pick(event.title), icon: EVENT_ICON[event.kind] }))
        : shown.map((pin) => {
            const rating = cards.get(pin.id)?.rating;
            return {
              id: pin.id, lat: pin.lat, lng: pin.lng, label: pin.name, state: pin.visited ? 'visited' : pin.open ? 'open' : 'closed', offer: pin.offer, sponsored: pin.sponsored,
              ...(rating ? { text: rating.average.toLocaleString(f.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) } : { icon: KIND_ICON[pin.kind] }),
            };
          }),
    [isEvents, events, shown, cards, f],
  );
  const venue = shown.find((pin) => pin.id === chosen) ?? null;
  const event = isEvents ? events.find((one) => one.id === chosen) ?? null : null;

  const choose = (id: string | null, at?: LatLng) => {
    setChosen(id);
    const to = at ?? all.find((one) => one.id === id) ?? events.find((one) => one.id === id)?.place;
    if (id && to) void map.current?.flyTo(to, { zoom: Math.max(15, map.current.zoom()) });
  };
  useEffect(() => {
    const { venueId } = params;
    if (!venueId || !all.some((pin) => pin.id === venueId)) return;
    setCategory('all');
    setListed(null);
    choose(venueId);
    router.setParams<'guest.map'>(entryKey, {});
  }, [params, all]);
  useEffect(() => {
    if (chosen && !venue && !event) setChosen(null);
  }, [chosen, venue, event]);

  const busy = useRef(false);
  const locate = async () => {
    if (busy.current) return;
    if (me) return void map.current?.flyTo(me, { zoom: 15.5 });
    busy.current = true;
    try {
      const allowed = await location.permission();
      if (allowed === 'blocked') {
        if (await sheets.ask('where', { off: true })) void open.settings();
        return;
      }
      if (allowed !== 'granted' && !(await sheets.ask('where', { off: false }))) return;
      setLocating(true);
      const found = await location.get({ precise: true, maxAgeMs: 60_000, timeoutMs: 12_000 }).catch(() => ({ status: 'timeout' }) as const);
      if (found.status === 'ok') {
        if (!inCity(found)) return void say(t('away'));
        setMe({ lat: found.lat, lng: found.lng, accuracyM: found.accuracyM });
        setListed(null);
        feel('klocek');
        return void map.current?.flyTo(found, { zoom: 15.5 });
      }
      feel('opor');
      if (found.status === 'timeout') return void say(t('noSignal'));
      setLocating(false);
      if (await sheets.ask('where', { off: true })) void open.settings();
    } finally {
      busy.current = false;
      setLocating(false);
    }
  };

  const near = useMemo(() => (venue ? [...shown].sort((a, b) => a.lng - b.lng) : []), [shown, venue]);
  const step = (by: 1 | -1) => {
    const at = near.findIndex((pin) => pin.id === chosen);
    const next = near[(at + by + near.length) % near.length];
    if (next) choose(next.id);
  };
  const rows = isEvents || listed === null ? [] : listed === 'all' ? shown : shown.filter((pin) => listed.includes(pin.id));
  const words = plain(q.trim());
  const byName = (pin: VenuePin) => plain(pin.name).startsWith(words) ? 0 : plain(pin.name).includes(words) ? 1 : 2;
  const found = words
    ? all.filter((pin) => plain(`${pin.name} ${cards.get(pin.id)?.district ?? ''} ${w.venueKinds[pin.kind]}`).includes(words)).sort((a, b) => byName(a) - byName(b)).slice(0, 6)
    : [];
  const lost = query.status === 'error';

  const jump = (pin: VenuePin) => {
    feel('przeskok');
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setQ('');
    setCategory('all');
    setListed(null);
    choose(pin.id);
  };
  const uncovered = async () => {
    const answer = await sheets.ask('uncovered', {});
    if (!answer) return;
    const there = all.filter((pin) => cards.get(pin.id)?.district === answer.district);
    setCategory('all');
    setListed(null);
    setChosen(null);
    if (there.length) void map.current?.fit(there, { zoom: 15.5 });
  };
  const { quarters, places, share } = discovery;
  const numbers = { q: quarters.seen, qs: quarters.all, p: places.seen, ps: places.all };
  const covered = Boolean(listed);

  return (
    <Screen nav className="map">
      <h1 className="k-sr">{t('title')}</h1>
      <div className="map-room" role="group" aria-label={t('map2')} data-own-drag="" inert={covered}>
        <CityMap
          ref={map} className="map-city" theme={theme} locale={locale} pins={pins} selectedId={chosen} fog={fog ?? null} fogOpacity={theme === 'dark' ? 0.6 : 0.42} user={me} paused={!active || !settled || covered}
          padding={{ top: 150, bottom: venue ? 398 : 216, left: 0, right: 0 }} {...(view.current && { start: view.current })}
          onMove={({ center, zoom }) => void (view.current = { ...center, zoom })}
          onPin={(pin) => (feel('klocek'), choose(pin.id))}
          onGroup={(group) => (isEvents ? choose(group[0]?.id ?? null) : (setChosen(null), setListed(group.map((pin) => pin.id))))}
          onTap={() => (setChosen(null), setQ(''))}
          onReady={(ready) => {
            if (!view.current && !chosen) void ready.fit(all, { zoom: 14.4, ms: 0, margin: 34 });
          }}
          onStatus={(status) => status === 'none' && setListed('all')} onLink={(url) => void open.url(url, true)}
        />
      </div>

      {covered ? (
        <div className="map-list">
          {isEvents ? events.map((one, i) => <EventLine key={one.id} event={one} now={data.serverNow()} turn={i} />) : (
            <>
              <SectionHead aside={listed === 'all' ? rows.length : undefined}>{listed === 'all' ? t('places') : t('here', { count: rows.length })}</SectionHead>
              <div role="list" aria-label={t('places')}>
                {rows.map((pin, i) => <div role="listitem" key={pin.id}><Row pin={pin} turn={i} me={me} /></div>)}
              </div>
            </>
          )}
        </div>
      ) : null}

      <div className="map-top">
        <div className="map-find">
          <SearchField value={q} onChange={setQ} label={t('search')} placeholder={t('searchHint')} clearLabel={t('clear')} />
          <IconButton icon={covered ? 'map' : 'menu'} label={t(covered ? 'map' : 'list')} onPress={() => (feel('przeskok'), setChosen(null), setListed(covered ? null : 'all'))} />
        </div>
        {words ? (
          <div className="map-found" role="list" aria-label={t('search')}>
            {found.map((pin) => (
              <button key={pin.id} type="button" role="listitem" onClick={() => jump(pin)}>
                <Icon name={KIND_ICON[pin.kind]} size={17} /><span><b>{pin.name}</b><small>{[w.venueKinds[pin.kind], cards.get(pin.id)?.district].filter(Boolean).join(' · ')}</small></span>
              </button>
            ))}
            {found.length ? null : <p>{t('nothing')}</p>}
          </div>
        ) : (
          <div className="k-chips" data-line="" role="group" aria-label={t('category')}>
            {CATEGORIES.map((id) => <Chip key={id} on={category === id} onPress={() => (setCategory(id), setChosen(null))}>{t(id)}</Chip>)}
          </div>
        )}
      </div>

      {covered ? null : (
        <div className="map-foot">
          <button type="button" className="map-me" data-press="" data-on={me ? '' : undefined} data-busy={locating || undefined} aria-label={t('show')} onClick={() => (feel('dotyk'), void locate())}><Icon name="near" size={21} weight={1.9} /></button>
          {lost ? (
            <div className="map-lost" role="alert"><b>{t('lost')}</b><p>{t('lostText')}</p><Button size="small" busy={query.refreshing} onPress={query.refetch}>{t('retry')}</Button></div>
          ) : venue ? (
            <Card key="card" pin={venue} card={cards.get(venue.id) ?? null} distance={me ? distanceM(me, venue) : null} now={data.serverNow()} onClose={() => setChosen(null)} onStep={near.length > 1 ? step : null} />
          ) : event ? (
            <EventAt event={event} />
          ) : isEvents && happening.data && !events.length ? (
            <p className="map-quiet">{t('noEvents')}</p>
          ) : (
            <button type="button" className="map-score" data-press="" data-wait={!query.data || undefined} aria-label={`${t('progressLabel', numbers)}. ${places.seen ? '' : t('none')}`} onPointerDown={() => feel('ugiecie')} onClick={() => void uncovered()}>
              <Ring value={share} size={46} stroke={4.5}><b>{Math.round(share * 100)}</b></Ring>
              <span><b>{t('uncovered')}</b><small>{query.data ? (quarters.seen ? t('progress', numbers) : t('none')) : CITY.name}</small></span>
              <Icon name="up" size={18} weight={2} />
            </button>
          )}
        </div>
      )}
    </Screen>
  );
}

const EventAt = ({ event }: { event: EventCard }) => <div className="map-event" key={event.id}><EventLine event={event} now={data.serverNow()} /></div>;

/** The same row as in the city; a place whose card has not come yet stands with what its pin knows. */
function Row({ pin, turn, me }: { pin: VenuePin; turn: number; me: LatLng | null }) {
  const t = useT(copy);
  const w = glossary[useLocale()];
  const card = usePlaces().cards.get(pin.id);
  if (card) return <VenueLine venue={me ? { ...card, distanceM: distanceM(me, pin) } : card} turn={turn} onOpen={(press) => (rememberVenues([card]), router.push('guest.venue', { venueId: pin.id }, press))} />;
  return (
    <VenueRow id={pin.id} name={pin.name} photo={null} icon={KIND_ICON[pin.kind]} kind={w.venueKinds[pin.kind]} open={{ text: t(pin.open ? 'open' : 'closed'), now: pin.open }} ad={pin.sponsored ? t('ad') : null}
      label={[pin.name, w.venueKinds[pin.kind], t(pin.open ? 'open' : 'closed'), pin.sponsored ? t('ad') : ''].filter(Boolean).join(', ')} morph={`venue-${pin.id}`} turn={turn} onPress={(press) => router.push('guest.venue', { venueId: pin.id }, press)} />
  );
}
