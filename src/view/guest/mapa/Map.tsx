/** The map: the city under its fog. A search and the kinds on top, places near at the bottom, a dial on both edges. */
import { useCallback, useEffect, useMemo, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { metresBetween, useQuery, useSession } from '../../api';
import type { EventCard, LatLng, VenuePin } from '../../api/contract';
import { CITY } from '../../config/business';
import { location, open, storage } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Chip, feel, Icon, Kafel, KIND_ICON, Person, PinShape, say, Screen, SearchField, VenueRow, type Press } from '../../kit';
import { CityMap, KRAKOW, type CityMapHandle, type MapMarker, type MapPin, type PinState } from '../../map';
import { router, sheets, useNav } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa, look, onTheme } from '../../theme';
import { rememberEvents } from '../miasto/known';
import { Card } from './Card';
import { copy } from './copy';
import { Dial, levelOf, type Aim } from './Dial';
import { Found, type Hit } from './Find';
import { startGoing, useGoing } from './going';
import { GoingBar } from './GoingBar';
import { useNews } from './news';
import { HEAD, Panel, tilesHeight, type Pose } from './Panel';
import { CATEGORIES, CATEGORY_KIND, closestFirst, extrasOf, heartOf, inCity, isPlain, NO_FILTER, passes, stars, useDiscovery, usePlaces, type Filter } from './places';
import { Ring } from './Ring';
import { formOf, Sign, WIDTH, type Spot } from './Sign';
import './mapa.css';

type Me = LatLng & { accuracyM: number };
const HINTED = 'tapi.map.dial';
/** The search with the chips, what floats above the panel, the card, the bar of a way, px. */
const TOP = 128;
const FLOATS = 74;
const CARD = 212;
const WAY = 262;
const LOW_PHONE = 700;
/** As many tiles as anybody pulls through with a thumb. The list has them all. */
const TILES = 14;
/** The part of the places the first look has to show, and the least zoom of it. */
const HEART = 0.75;
const NEAR_ENOUGH = 13;
const EVENT_KIND = 'culture';
const NOBODY: never[] = [];

export default function Map({ params, entryKey, active }: ScreenProps<'guest.map'>) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const w = glossary[locale];
  const session = useSession();
  const myId = session?.me?.id ?? null;
  const signedIn = myId !== null;
  const { query, pins: all } = usePlaces();
  const discovery = useDiscovery(all);
  const fogSeen = useQuery('tap.fog', {}, { enabled: signedIn }).data;
  const here = useQuery('friends.here', {}, { enabled: signedIn }).data?.friends ?? NOBODY;
  const ranking = useQuery('friends.ranking', { period: 'month' }, { enabled: signedIn }).data?.rows ?? NOBODY;
  const map = useRef<CityMapHandle>(null);
  const room = useRef<HTMLDivElement>(null);
  const [theme, setTheme] = useState(look);
  const [filter, setFilter] = useState<Filter>(NO_FILTER);
  const [chosen, setChosen] = useState<string | null>(null);
  /** Where the pin stood when it was touched: the window of the card flies from there. */
  const [from, setFrom] = useState<{ x: number; y: number; w: number } | null>(null);
  const [q, setQ] = useState('');
  const [low] = useState(() => window.innerHeight < LOW_PHONE);
  // A low phone starts with the map: the tiles would leave a strip of it.
  const [pose, setPose] = useState<Exclude<Pose, 'away'>>(low ? 'low' : 'tiles');
  /** Only these: places that stand in one building. */
  const [together, setTogether] = useState<readonly string[] | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [locating, setLocating] = useState(false);
  const [centre, setCentre] = useState<LatLng>(KRAKOW.center);
  const [level, setLevel] = useState(() => levelOf(KRAKOW.zoom));
  const [dialing, setDialing] = useState(false);
  const [hint, setHint] = useState(false);
  /** The canvas could not be drawn. Another try builds it again. */
  const [blank, setBlank] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  const going = useGoing();
  const tile = low ? 126 : 142;
  const [more, setMore] = useState(0);
  /** What the phone keeps for itself: above the screen, and under the menu together with the menu. */
  const probe = useRef<HTMLSpanElement>(null);
  const [safe, setSafe] = useState({ top: 0, nav: 102 });
  useLayoutEffect(() => {
    if (probe.current) setSafe({ top: probe.current.offsetWidth, nav: probe.current.offsetHeight });
  }, []);

  // Building the map takes a few frames: they belong to the movement that brings the screen, so it waits for the end.
  const still = useNav().transition === null;
  const [settled, setSettled] = useState(still);
  useEffect(() => {
    if (still) setSettled(true);
  }, [still]);
  const view = useRef<(LatLng & { zoom?: number }) | undefined>(undefined);
  useEffect(() => onTheme(() => setTheme(look())), []);

  /* ── what is on the map ── */

  const isEvents = filter.category === 'events';
  const happening = useQuery('events.list', { limit: 30 }, { enabled: isEvents });
  const events = useMemo(() => (happening.data?.items ?? []).filter((event) => !event.cancelled && inCity(event.place)), [happening.data]);
  const shown = useMemo(() => (isEvents ? [] : all.filter((pin) => passes(pin, filter))), [all, filter, isEvents]);
  const spots = useMemo(() => {
    const made: Record<string, Spot> = {};
    if (isEvents) {
      for (const event of events) {
        made[event.id] = { id: event.id, name: f.pick(event.title), kind: EVENT_KIND, hue: EVENT_KIND, icon: 'calendar', rating: null, cover: event.cover, open: true, visited: false, offer: false, sponsored: false, note: f.day(event.startsAt), friends: NOBODY };
      }
    } else {
      for (const pin of shown) {
        made[pin.id] = {
          id: pin.id, name: pin.name, kind: pin.kind, hue: pin.kind, icon: KIND_ICON[pin.kind], cover: pin.cover ?? null, open: pin.open, visited: pin.visited, offer: pin.offer, sponsored: pin.sponsored, note: t('open'),
          rating: pin.rating ? stars(pin.rating, f.locale) : null,
          friends: here.filter((one) => one.venue?.id === pin.id).map((one) => one.person),
        };
      }
    }
    return made;
  }, [isEvents, events, shown, here, f, t]);
  const pins = useMemo(
    (): MapPin[] =>
      isEvents
        ? events.map((event) => ({ id: event.id, lat: event.place.lat, lng: event.place.lng, label: f.pick(event.title) }))
        : shown.map((pin) => ({ id: pin.id, lat: pin.lat, lng: pin.lng, label: pin.name, state: pin.visited ? 'visited' : pin.open ? 'open' : 'closed', offer: pin.offer, sponsored: pin.sponsored })),
    [isEvents, events, shown, f],
  );
  const renderPin = useCallback(
    (pin: MapPin, state: PinState) => {
      const spot = spots[pin.id];
      return spot ? <Sign spot={spot} form={formOf(state)} count={state.count} others={state.count > 1 ? state.pins.map((one) => spots[one.id]?.kind ?? 'other') : NOBODY} /> : null;
    },
    [spots],
  );
  // The first look: the heart of it, near enough to see houses. A place far away does not make the city small.
  const started = useRef(false);
  useEffect(() => {
    const handle = map.current;
    if (!ready || started.current || !all.length || !handle) return;
    started.current = true;
    if (chosen || going || params.venueId) return;
    const mid = heartOf(all);
    void handle.fit(closestFirst(all, mid).slice(0, Math.ceil(all.length * HEART)), { zoom: 14.4, ms: 0, margin: 34 });
    if (handle.zoom() < NEAR_ENOUGH) void handle.flyTo(mid, { zoom: NEAR_ENOUGH, ms: 0 });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, all]);
  const venue = shown.find((pin) => pin.id === chosen) ?? null;
  const event = isEvents ? events.find((one) => one.id === chosen) ?? null : null;
  const order = me ?? centre;
  const nearest = useMemo(() => closestFirst(together ? shown.filter((pin) => together.includes(pin.id)) : shown, order), [shown, together, order]);

  const { fog, bursts, busy: opening } = useNews(fogSeen, myId, { ready: ready && active && settled && !dialing && !going, map });
  const markers = useMemo((): MapMarker[] => [
    ...bursts,
    ...here.filter((one) => !one.venue).map((one) => ({ id: `friend-${one.person.id}`, lat: one.lat, lng: one.lng, anchor: 'bottom' as const, node: <button type="button" className="map-friend" aria-label={one.person.name} onClick={() => void people()}><Person id={one.person.id} name={one.person.name} avatar={one.person.avatar} size={38} silent /></button> })),
    ...(going ? [{ id: 'goal', lat: going.lat, lng: going.lng, anchor: 'bottom' as const, node: <span className="map-goal"><PinShape size={54} /><Icon name="flag" size={24} weight={2.1} /></span> }] : []),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [bursts, here, going]);

  /* ── choosing ── */

  const whereIs = (id: string | null): LatLng | undefined => all.find((one) => one.id === id) ?? events.find((one) => one.id === id)?.place;
  /** The pin on the screen: the middle of its window, and its width there. */
  const boxOf = (id: string, width: number) => {
    const at = whereIs(id);
    const point = at && map.current?.point(at);
    const frame = room.current?.getBoundingClientRect();
    return point && frame ? { x: frame.left + point.x, y: frame.top + point.y - width * 0.53, w: width } : null;
  };
  const choose = (id: string | null, state?: PinState) => {
    setFrom(id ? boxOf(id, state ? WIDTH[formOf(state)] : WIDTH.small) : null);
    setChosen(id);
    const to = whereIs(id);
    if (id && to) void map.current?.flyTo(to, { zoom: Math.max(15.6, map.current.zoom()) });
  };
  const change = (next: Partial<Filter>) => {
    setFilter((before) => ({ ...before, ...next }));
    setChosen(null);
    setTogether(null);
    sought.current = true;
  };
  // What has been asked for is somewhere else in the city: the map shows it all.
  const sought = useRef(false);
  useEffect(() => {
    const frame = room.current;
    if (!sought.current || !pins.length || !frame) return;
    sought.current = false;
    const seen = pins.some((pin) => {
      const at = map.current?.point(pin);
      return at && at.x > 0 && at.x < frame.offsetWidth && at.y > top && at.y < frame.offsetHeight - bottom;
    });
    if (!seen) void map.current?.fit(pins, { zoom: 15.6 });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, pins]);
  const enter = (id: string) => {
    const box = boxOf(id, WIDTH.door);
    const morph = box && { rect: { x: box.x - box.w / 2, y: box.y - box.w * 0.53, width: box.w, height: box.w * 1.046 } };
    const event = events.find((one) => one.id === id);
    if (event) {
      rememberEvents([event]);
      router.push('guest.event', { eventId: id }, morph ? { morph: { id: `event-${id}`, ...morph } } : {});
    } else router.push('guest.venue', { venueId: id }, morph ? { morph: { id: `venue-${id}`, ...morph } } : {});
  };
  useEffect(() => {
    const { venueId } = params;
    if (!venueId || !all.some((pin) => pin.id === venueId)) return;
    setFilter(NO_FILTER);
    setTogether(null);
    setPose('tiles');
    choose(venueId);
    router.setParams<'guest.map'>(entryKey, {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, all]);
  useEffect(() => {
    if (chosen && !venue && !event) setChosen(null);
  }, [chosen, venue, event]);

  /* ── where I am ── */

  const find = async (quiet: boolean): Promise<Me | null> => {
    const found = await location.get({ precise: true, maxAgeMs: quiet ? 120_000 : 60_000, timeoutMs: 12_000 }).catch(() => ({ status: 'timeout' }) as const);
    if (found.status === 'ok') {
      if (!inCity(found)) {
        if (!quiet) say(t('away'));
        return null;
      }
      const at = { lat: found.lat, lng: found.lng, accuracyM: found.accuracyM };
      setMe(at);
      return at;
    }
    if (quiet) return null;
    feel('opor');
    if (found.status === 'timeout') {
      say(t('noSignal'));
      return null;
    }
    setLocating(false);
    if (await sheets.ask('where', { off: true })) void open.settings();
    return null;
  };
  // Allowed before: the order of the tiles and the blue dot are right from the start. Nothing is asked here.
  useEffect(() => {
    void location.permission().then((allowed) => (allowed === 'granted' ? find(true) : null), () => null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const busy = useRef(false);
  const locate = async () => {
    if (busy.current) return;
    if (me) return void map.current?.flyTo(me, { zoom: 15.6 });
    busy.current = true;
    try {
      const allowed = await location.permission();
      if (allowed === 'blocked') {
        if (await sheets.ask('where', { off: true })) void open.settings();
        return;
      }
      if (allowed !== 'granted' && !(await sheets.ask('where', { off: false }))) return;
      setLocating(true);
      const at = await find(false);
      if (!at) return;
      setTogether(null);
      feel('klocek');
      void map.current?.flyTo(at, { zoom: 15.6 });
    } finally {
      busy.current = false;
      setLocating(false);
    }
  };
  // On the way the dot goes with the guest; anywhere else one reading is enough.
  const walking = going !== null && active && me !== null;
  useEffect(() => {
    if (!walking) return;
    const timer = setInterval(() => document.visibilityState === 'visible' && void find(true), 7_000);
    return () => clearInterval(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walking]);
  const wayKey = going && `${going.lat},${going.lng}`;
  const showWay = () => going && void map.current?.fit(me ? [me, going] : [going], { zoom: 16.4, margin: 64 });
  useEffect(() => {
    if (!going) return;
    setChosen(null);
    setPose('tiles');
    showWay();
    if (!me) void location.permission().then((allowed) => (allowed === 'granted' ? find(true) : null), () => null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wayKey, me === null]);
  const route = useMemo(() => (going && me ? { kind: 'straight' as const, points: [me, going] } : null), [going, me]);

  /* ── the dial ── */

  const aim = (): Aim | null => {
    const middle = map.current?.center();
    const pick = whereIs(chosen) ? chosen : middle && closestFirst(pins, middle)[0]?.id;
    const at = pick ? whereIs(pick) : undefined;
    const spot = pick ? spots[pick] : undefined;
    return pick && at && spot ? { id: pick, name: spot.name, lat: at.lat, lng: at.lng, district: all.find((pin) => pin.id === pick)?.district ?? null } : null;
  };
  useEffect(() => {
    if (!ready || !active || opening || storage.get(HINTED)) return;
    const show = setTimeout(() => {
      void storage.set(HINTED, '1');
      setHint(true);
    }, 1400);
    return () => clearTimeout(show);
  }, [ready, active, opening]);
  useEffect(() => {
    if (!hint) return;
    const hide = setTimeout(() => setHint(false), 6500);
    return () => clearTimeout(hide);
  }, [hint]);

  /* ── the rest of the buttons ── */

  const jump = (hit: Hit) => {
    feel('przeskok');
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setQ('');
    setTogether(null);
    if (hit.type === 'venue') {
      setFilter(NO_FILTER);
      setPose('tiles');
      const { id } = hit;
      const at = all.find((pin) => pin.id === id);
      setFrom(null);
      setChosen(id);
      if (at) void map.current?.flyTo(at, { zoom: Math.max(16.2, map.current.zoom()) });
    } else if (hit.type === 'event') router.push('guest.event', { eventId: hit.id });
    else {
      const next: Filter = { ...NO_FILTER, ...(hit.type === 'kind' ? { kind: hit.kind } : hit.type === 'trait' ? { traits: [hit.trait] } : { district: hit.district }) };
      setChosen(null);
      setFilter(next);
      setPose('tiles');
      const left = all.filter((pin) => passes(pin, next));
      if (left.length) void map.current?.fit(left, { zoom: 15.6 });
    }
  };
  const uncovered = async () => {
    const answer = await sheets.ask('uncovered', {});
    if (!answer) return;
    const there = all.filter((pin) => pin.district === answer.district);
    setFilter(NO_FILTER);
    setTogether(null);
    setChosen(null);
    if (there.length) void map.current?.fit(there, { zoom: 15.5 });
  };
  const sift = async () => {
    const answer = await sheets.ask('map-filters', { filter });
    if (answer) change(answer);
  };
  async function people() {
    if (!here.length) return router.select('guest.crew');
    const answer = await sheets.ask('map-friends', {});
    if (!answer) return;
    setFilter(NO_FILTER);
    if (answer.venueId && all.some((pin) => pin.id === answer.venueId)) choose(answer.venueId);
    else void map.current?.flyTo(answer, { zoom: 16.2 });
  }
  const again = () => {
    feel('dotyk');
    setBlank(false);
    setPose('tiles');
    setAttempt((n) => n + 1);
  };
  const neighbours = useMemo(() => (venue ? [...shown].sort((a, b) => a.lng - b.lng) : []), [shown, venue]);
  const step = (by: 1 | -1) => {
    const at = neighbours.findIndex((pin) => pin.id === chosen);
    const next = neighbours[(at + by + neighbours.length) % neighbours.length];
    if (next) choose(next.id);
  };

  /* ── the picture ── */

  const lost = query.status === 'error';
  const extras = extrasOf(filter);
  const seat = going ? 'away' : venue || event ? 'away' : pose;
  const top = TOP + safe.top;
  const bottom = safe.nav + (going ? WAY : venue ? CARD : event ? 150 : (pose === 'low' ? HEAD : tilesHeight(tile + more)) + FLOATS);
  const myPlace = ranking.findIndex((row) => row.me) + 1;
  const { quarters, places } = discovery;
  const numbers = { q: quarters.seen, qs: quarters.all, p: places.seen, ps: places.all };
  const title = together ? t('here', { count: nearest.length }) : isEvents ? `${t('events')} · ${events.length}` : isPlain(filter) ? t(me ? 'near' : 'around') : t('results', { count: shown.length });
  const nothing = query.data && !lost && (isEvents ? happening.data && !events.length : !shown.length);
  const locateButton = <button type="button" className="map-round" data-press="" data-on={me ? '' : undefined} data-busy={locating || undefined} aria-label={t('show')} onClick={() => (feel('dotyk'), void locate())}><Icon name="near" size={21} weight={1.9} /></button>;
  const awayOf = (pin: VenuePin): string | null => (me ? f.distance(metresBetween(me, pin)) : null);

  return (
    <Screen nav className="map">
      <h1 className="k-sr">{t('title')}</h1>
      <div className="map-all" data-dialing={dialing || undefined} data-low={low || undefined} style={{ '--grip-top': `calc(50% + ${Math.round((top - bottom) / 2)}px)` } as CSSProperties}>
        <span ref={probe} className="map-probe" aria-hidden="true" />
        <div ref={room} className="map-room" role="group" aria-label={t('map2')} data-own-drag="" inert={pose === 'all' && seat !== 'away'}>
          <CityMap
            key={attempt} ref={map} className="map-city" theme={theme} locale={locale} pins={going ? NOBODY : pins} selectedId={chosen} renderPin={renderPin} fog={fog} user={me} markers={markers} route={route} paused={!active || !settled}
            padding={{ top, bottom, left: 0, right: 0 }} {...(view.current && { start: view.current })}
            onMove={({ center, zoom, byHand }) => {
              if (byHand) started.current = true;
              view.current = { ...center, zoom };
              setCentre(center);
              setLevel(levelOf(zoom));
            }}
            onPin={(pin, state) => {
              if (formOf(state) === 'door') {
                feel('zatrzask');
                return enter(pin.id);
              }
              feel('klocek');
              setTogether(null);
              choose(pin.id, state);
            }}
            onGroup={(group) => {
              feel('klocek');
              if (isEvents) return choose(group[0]?.id ?? null);
              setChosen(null);
              setTogether(group.map((pin) => pin.id));
              setPose('tiles');
            }}
            onTap={() => {
              if (q) setQ('');
              else if (chosen) setChosen(null);
              else if (together) setTogether(null);
              else if (!going && pose === 'tiles') setPose('low');
            }}
            onReady={() => setReady(true)}
            onStatus={(status) => status === 'none' && (setBlank(true), setPose('all'))} onLink={(url) => void open.url(url, true)}
          />
        </div>
        {blank || pose === 'all' ? null : (
          <Dial
            map={map} level={level} aim={aim} onEnter={enter} onHold={setDialing} hint={hint && !chosen && !going}
            onHinted={() => {
              setHint(false);
              if (!storage.get(HINTED)) void storage.set(HINTED, '1');
            }}
          />
        )}

        <div className="map-top">
          <div className="map-find">
            <SearchField value={q} onChange={setQ} label={t('search')} placeholder={t('searchHint')} clearLabel={t('clear')} />
          </div>
          {q.trim() ? (
            <Found q={q} pins={all} onHit={jump} />
          ) : going ? null : (
            <div className="k-chips" data-line="" role="group" aria-label={t('category')}>
              <button type="button" className="map-sift" data-press="" data-on={extras || undefined} aria-label={extras ? t('filtersOn', { count: extras }) : t('filters')} onClick={() => (feel('dotyk'), void sift())}><Icon name="filter" size={19} weight={2.1} />{extras ? <b>{extras}</b> : null}</button>
              {CATEGORIES.map((id) => (
                <Chip key={id} on={filter.category === id} onPress={() => (change({ category: id, kind: null }), setPose((now) => (now === 'low' ? 'tiles' : now)))}>
                  {id === 'all' ? null : <span className="map-dot" {...barwa(CATEGORY_KIND[id])}><PinShape size={13} /></span>}{t(id)}
                </Chip>
              ))}
            </div>
          )}
        </div>

        <Panel
          pose={seat} onPose={setPose} title={title} tile={tile} more={more} onTaller={(by) => setMore((now) => Math.max(now, by))} first={nearest[0]?.id ?? ''}
          over={
            <>
              <button type="button" className="map-ring" data-press="" data-wait={!query.data || undefined} aria-label={`${t('progressLabel', numbers)}. ${places.seen ? '' : t('none')}`} onPointerDown={() => feel('ugiecie')} onClick={() => void uncovered()}>
                <Ring value={discovery.share} size={50} stroke={5}><b>{quarters.seen}</b><small>/{quarters.all}</small></Ring>
              </button>
              <button type="button" className="map-round" data-press="" aria-label={here.length ? t('friendsHere', { count: here.length }) : t('friends')} onClick={() => (feel('dotyk'), void people())}><Icon name="people" size={22} weight={1.9} />{here.length ? <b>{here.length}</b> : null}</button>
              {myPlace && ranking.length > 1 ? <button type="button" className="map-rank" data-press="" aria-label={t('rankingLabel', { place: myPlace, all: ranking.length })} onClick={() => (feel('dotyk'), router.push('guest.ranking'))}><Icon name="crown" size={18} weight={2} />{t('ranking', { place: myPlace })}</button> : null}
              {locateButton}
            </>
          }
          tiles={
            lost ? <Note title={t('lost')} text={t('lostText')} action={t('retry')} busy={query.refreshing} onPress={query.refetch} />
            : nothing ? <Note title={isEvents ? t('noEvents') : all.length ? t('nothingHere') : t('empty')} {...(all.length > 0 && { action: t('showAll'), onPress: () => (feel('cofnij'), change(NO_FILTER)) })} />
            : isEvents ? events.slice(0, TILES).map((one) => (
              <div key={one.id} className="near-tile"><Kafel title={f.pick(one.title)} note={f.day(one.startsAt)} photo={one.cover} kind={EVENT_KIND} height={tile} onPress={() => choose(one.id)} /></div>
            ))
            : query.data ? nearest.slice(0, TILES).map((pin) => (
              <div key={pin.id} className="near-tile">
                <Kafel title={pin.name} note={[awayOf(pin) ?? w.venueKinds[pin.kind], pin.open ? null : t('closed'), pin.sponsored ? t('ad') : null].filter(Boolean).join(' · ')} photo={pin.cover} kind={pin.kind} dim={!pin.open} mine={pin.visited} height={tile} onPress={() => (feel('klocek'), choose(pin.id))} label={[pin.name, w.venueKinds[pin.kind], awayOf(pin), t(pin.open ? 'open' : 'closed'), pin.sponsored ? t('ad') : null].filter(Boolean).join(', ')} />
              </div>
            ))
            : [0, 1, 2].map((i) => <div key={i} className="near-tile"><Kafel title=" " wait height={tile} /></div>)
          }
          list={() => (
            <>
              {blank ? <Note title={t('blank')} text={t('blankText')} action={t('retry')} onPress={again} /> : null}
              {lost ? <Note title={t('lost')} text={t('lostText')} action={t('retry')} busy={query.refreshing} onPress={query.refetch} />
                : nothing ? <Note title={isEvents ? t('noEvents') : all.length ? t('nothingHere') : t('empty')} {...(all.length > 0 && { action: t('showAll'), onPress: () => (feel('cofnij'), change(NO_FILTER)) })} /> : (
                <div role="list" aria-label={t('places')}>
                  {isEvents ? events.map((one) => <div role="listitem" key={one.id}><EventAt event={one} onPress={() => enter(one.id)} /></div>)
                    : nearest.map((pin, i) => <div role="listitem" key={pin.id}><Row pin={pin} turn={i} away={awayOf(pin)} /></div>)}
                </div>
              )}
            </>
          )}
        />

        {going ? <div className="map-foot"><GoingBar to={going} me={me} onCentre={() => (feel('dotyk'), showWay())} onAsk={() => void locate().then(() => startGoing(going))} /></div>
          : venue ? <div className="map-foot"><div className="map-foot-over">{locateButton}</div><Card key="card" pin={venue} from={from} distance={me ? metresBetween(me, venue) : null} onClose={() => setChosen(null)} onStep={neighbours.length > 1 ? step : null} /></div>
          : event ? <div className="map-foot"><div className="map-foot-over">{locateButton}</div><EventAt event={event} onPress={() => enter(event.id)} /></div> : null}
      </div>
    </Screen>
  );
}

function Note({ title, text, action, busy, onPress }: { title: string; text?: string; action?: string; busy?: boolean; onPress?(): void }) {
  return <div className="map-note" role="status"><p><b>{title}</b>{text ? <small>{text}</small> : null}</p>{action && onPress ? <Button size="small" busy={busy} onPress={onPress}>{action}</Button> : null}</div>;
}

function EventAt({ event, onPress }: { event: EventCard; onPress(): void }) {
  const f = useFormat();
  return (
    <button type="button" className="map-event" data-press="" data-morph={`event-${event.id}`} {...barwa(EVENT_KIND)} onPointerDown={() => feel('ugiecie')} onClick={onPress}>
      <span className="map-event-day"><Icon name="calendar" size={24} weight={1.9} /></span>
      <span><b>{f.pick(event.title)}</b><small>{f.moment(event.startsAt)} · {event.place.name}</small></span>
      <Icon name="next" size={20} weight={2.2} />
    </button>
  );
}

/** One place on the list, from what its pin knows. */
function Row({ pin, turn, away }: { pin: VenuePin; turn: number; away: string | null }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  return (
    <VenueRow
      id={pin.id} name={pin.name} photo={pin.cover ?? null} icon={KIND_ICON[pin.kind]} kind={[w.venueKinds[pin.kind], pin.rating ? `★ ${stars(pin.rating, f.locale)}` : null].filter(Boolean).join(' · ')} open={{ text: t(pin.open ? 'open' : 'closed'), now: pin.open }} ad={pin.sponsored ? t('ad') : null}
      place={[pin.district, away].filter(Boolean).join(' · ') || null} label={[pin.name, w.venueKinds[pin.kind], t(pin.open ? 'open' : 'closed'), away, pin.sponsored ? t('ad') : ''].filter(Boolean).join(', ')}
      morph={`venue-${pin.id}`} turn={turn} onPress={(press: Press) => router.push('guest.venue', { venueId: pin.id }, press)}
    />
  );
}
