/**
 * „W pobliżu”: the town on the whole screen and its places from the nearest on, joined the way the first screen is. The deck goes
 * under the finger and the map goes with it; a touched pin brings its card; the deck pulled up is the whole list.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useLayoutEffect, useRef, useState } from 'react';
import { data, districtAt, metresBetween, useQuery, useSession, useTown } from '../../api';
import type { EventCard, LatLng, Town, VenuePin } from '../../api/contract';
import { onBack, open } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Button, feel, Icon, Person, PinShape, pressOf, Screen, Wycinek, zoom } from '../../kit';
import { cityOf, CityMap, useTrail, type CityMapHandle, type MapMarker, type MapPin, type PinState } from '../../map';
import { calm } from '../../motion';
import { router, sheets, useNav } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa, look, onTheme } from '../../theme';
import { openFriend } from '../ekipa/go';
import type { City } from '../miasto/data';
import { GROUPS } from '../miasto/groups';
import { rememberEvents } from '../miasto/known';
import { TownPill } from '../miasto/Town';
import { words } from '../miasto/words';
import { Bands, EventBands } from './Bands';
import { Card, EventOn } from './Card';
import { copy } from './copy';
import { Deck, type DeckItem } from './Deck';
import { Dial, levelOf, type Aim, type DialHandle } from './Dial';
import { startGoing, useGoing } from './going';
import { GoingBar } from './GoingBar';
import { useMe } from './me';
import { useNews } from './news';
import { Panel, UNDER, type Pose } from './Panel';
import { closestFirst, extrasOf, heartOf, inTown, isPlain, isShut, NO_FILTER, passes, useDiscovery, usePlaces, type Category, type Filter } from './places';
import { Ring } from './Ring';
import { formOf, Sign, WIDTH, type Spot } from './Sign';
import './deck.css';
import './dial.css';
import './mapa.css';
import './ring.css';

const Quiet = lazy(() => import('../miasto/Quiet'));

/** The town, the town with the strip of kinds, the round things over the deck, a deck, the bar of a way, px. */
const TOWN = 66;
const TOP = 132;
const FLOATS = 70;
/** On a low phone they stand at the sides, and the chosen pin between them. */
const ASIDE = 14;
const DECK = { tall: 196, small: 156 } as const;
/** With bigger letters a card grows by so much for each whole size, px. */
const GROWS = 150;
/** A pin stands above its point: it takes so much of the room under the top bar, px. */
const HEAD = 46;
/** Closer to the chosen pin than this it is hardly seen, px. */
const COVERED = 36;
/** The word that there is no network, under the strip. */
const NOTE = 44;
const WAY = 262;
const LOW_PHONE = 740;
const SIDE = 20;
/** The first look: the nearest place in the middle, the quarter around it. */
const FIRST = 14.9;
/** A touched pin is seen from this close at least. */
const CLOSE = 15.6;
/** Metres in a pixel. */
const groundPx = (lat: number, zoom: number): number => (78271.517 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
const NOBODY: never[] = [];

export default function Map(props: ScreenProps<'guest.map'>) {
  const { town } = useTown();
  // Another town is another map: nothing of the one before may stay on it.
  return <OfTown key={town.id} town={town} {...props} />;
}

type Item = DeckItem & ({ pin: VenuePin; event?: undefined } | { pin?: undefined; event: EventCard });

function OfTown({ town, params, entryKey, active }: ScreenProps<'guest.map'> & { town: Town }) {
  const t = useT(copy);
  const o = useT(words);
  const f = useFormat();
  const locale = useLocale();
  const { set: setTown } = useTown();
  const home = cityOf(town);
  const session = useSession();
  const myId = session?.me?.id ?? null;
  const signedIn = myId !== null;
  const { query, pins: all } = usePlaces();
  const discovery = useDiscovery(all);
  const fogSeen = useQuery('tap.fog', { town: town.id }, { enabled: signedIn }).data;
  const friends = useQuery('friends.map', { town: town.id }, { enabled: signedIn }).data ?? NOBODY;
  const map = useRef<CityMapHandle>(null);
  const wheel = useRef<DialHandle>(null);
  const room = useRef<HTMLDivElement>(null);
  const sky = useRef<HTMLDivElement>(null);
  const [theme, setTheme] = useState(look);
  const [filter, setFilter] = useState<Filter>(NO_FILTER);
  /** Whose card is in the middle; `null` = the nearest one. */
  const [chosen, setChosen] = useState<string | null>(params.venueId ?? null);
  const [pose, setPose] = useState<Exclude<Pose, 'away'>>('deck');
  /** Only these: places that stand in one building. */
  const [together, setTogether] = useState<readonly string[] | null>(null);
  const [level, setLevel] = useState(() => levelOf(home.zoom));
  const [dialing, setDialing] = useState(false);
  /** The canvas could not be drawn. Another try builds it again. */
  const [blank, setBlank] = useState(false);
  const [attempt, setAttempt] = useState(0);
  /** There is no network: the map is only what the app itself carries. */
  const [sketch, setSketch] = useState(false);
  const [ready, setReady] = useState(false);
  const going = useGoing();
  const { me, busy: locating, ask } = useMe(town, active);
  // Walking breaks the ice too. The path stays on this phone.
  const { trail, step, forget } = useTrail(myId);
  useEffect(() => {
    if (me) step(me);
  }, [me, step]);
  /** Nearest to what, until the guest is on the map: the middle of the town, or what the finger has brought into the middle. */
  const [base, setBase] = useState<LatLng | null>(null);
  /** What the phone keeps for itself: above the screen, and under the menu together with the menu. */
  const probe = useRef<HTMLSpanElement>(null);
  const [safe, setSafe] = useState({ top: 0, nav: 102, width: 390, height: 844 });
  useLayoutEffect(() => {
    const [own, frame] = [probe.current, room.current];
    if (own && frame) setSafe({ top: own.offsetWidth, nav: own.offsetHeight, width: frame.offsetWidth, height: frame.offsetHeight });
  }, []);
  // Bigger letters on the phone leave as little room as a low phone does.
  const letters = Math.max(1, zoom());
  const small = safe.height / letters < LOW_PHONE;
  const tall = Math.round((small ? DECK.small : DECK.tall) + (letters - 1) * GROWS);
  const width = Math.min(safe.width - 2 * SIDE, 420);

  // Building the map takes a few frames: they belong to the movement that brings the screen, so it waits for the end.
  const still = useNav().transition === null;
  const [settled, setSettled] = useState(still);
  useEffect(() => {
    if (still) setSettled(true);
  }, [still]);
  useEffect(() => onTheme(() => setTheme(look())), []);

  /* ── what is on the map ── */

  const isEvents = filter.category === 'events';
  const lost = query.status === 'error';
  /** Nobody is here yet. */
  const empty = Boolean(query.data) && !all.length;
  const quiet = empty && !isEvents;
  const happening = useQuery('events.list', { town: town.id, limit: 30 }, { enabled: isEvents || empty });
  const events = useMemo(() => (happening.data?.items ?? []).filter((event) => !event.cancelled && inTown(event.place, town)), [happening.data, town]);
  const shown = useMemo(() => (isEvents ? [] : all.filter((pin) => passes(pin, filter))), [all, filter, isEvents]);
  const heart = useMemo(() => (all.length ? heartOf(all) : home.center), [all, home]);
  const from = me ?? base ?? heart;
  const nearest = useMemo(() => closestFirst(together ? shown.filter((pin) => together.includes(pin.id)) : shown, from), [shown, together, from]);
  const items = useMemo((): Item[] => (isEvents
    ? events.map((event) => ({ id: event.id, name: f.pick(event.title), hue: event.venue ?? ('culture' as const), lat: event.place.lat, lng: event.place.lng, event }))
    : nearest.map((pin) => ({ id: pin.id, name: pin.name, hue: pin, lat: pin.lat, lng: pin.lng, pin }))), [isEvents, events, nearest, f]);
  const middle = items.find(({ id }) => id === chosen) ?? items[0] ?? null;
  const middleId = middle?.id ?? null;
  // Places that are already known: the map begins over the nearest one, so its first picture is the right one.
  const view = useRef<(LatLng & { zoom?: number }) | undefined>(middle ? { lat: middle.lat, lng: middle.lng, zoom: FIRST } : undefined);
  useLight(entryKey, middle?.hue ?? null);

  const spots = useMemo(() => {
    const made: Record<string, Spot> = {};
    for (const event of events) if (isEvents) made[event.id] = { id: event.id, name: f.pick(event.title), kind: 'culture', hue: event.venue ?? 'culture', venue: event.venue, rating: null, cover: event.cover, shut: false, state: null, visited: false, offer: false, sponsored: false, note: f.day(event.startsAt) };
    for (const pin of shown) made[pin.id] = { id: pin.id, name: pin.name, kind: pin.kind, hue: pin, venue: pin, cover: pin.cover ?? null, shut: isShut(pin), state: pin.open ? null : f.state(pin), visited: pin.visited, offer: pin.offer, sponsored: pin.sponsored, note: t('open'), rating: pin.rating ? f.number(pin.rating, 1) : null };
    return made;
  }, [isEvents, events, shown, f, t]);
  const pins = useMemo((): MapPin[] => (isEvents
    ? events.map((event) => ({ id: event.id, lat: event.place.lat, lng: event.place.lng, label: f.pick(event.title) }))
    : shown.map((pin) => ({ id: pin.id, lat: pin.lat, lng: pin.lng, label: pin.name, state: pin.visited ? 'visited' : isShut(pin) ? 'closed' : 'open', offer: pin.offer, sponsored: pin.sponsored }))), [isEvents, events, shown, f]);
  const renderPin = useCallback((pin: MapPin, state: PinState) => {
    const spot = spots[pin.id];
    return spot ? <Sign spot={spot} form={formOf(state)} count={state.count} others={state.count > 1 ? state.pins.map((one) => spots[one.id]?.kind ?? 'other') : NOBODY} above={middle !== null && pin.lat > middle.lat} covered={middle !== null && pin.id !== middle.id && metresBetween(pin, middle) / groundPx(pin.lat, state.zoom) < COVERED} /> : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spots, middleId]);

  // Until somebody takes the map in the hand, it stands over the place whose card is in the middle.
  const started = useRef(false);
  const settledAt = useRef<string | null>(middleId);
  useEffect(() => {
    const handle = map.current;
    if (!ready || started.current || !middle || !handle || going || params.venueId || settledAt.current === middle.id) return;
    const first = settledAt.current === null;
    settledAt.current = middle.id;
    void handle.flyTo(middle, { zoom: first ? FIRST : Math.max(FIRST, handle.zoom()), ...(first && { ms: 0 }) });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, middleId]);

  const { fog, busy: opening } = useNews(fogSeen, myId, { ready: ready && active && settled && !dialing && !going, map });
  // What is new has been shown: back to the place whose card is in the middle.
  const showed = useRef(false);
  const toldNews = useRef(false);
  useEffect(() => {
    if (opening) return void (showed.current = toldNews.current = true);
    if (!showed.current) return;
    showed.current = false;
    if (!started.current && middle && !going) void map.current?.flyTo(middle, { zoom: FIRST });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opening]);
  const nobody = isEvents || Boolean(going);
  const goal = going && all.find((pin) => pin.lat === going.lat && pin.lng === going.lng);
  const markers = useMemo((): MapMarker[] => [
    ...(nobody ? NOBODY : friends.map(({ venue, lat, lng, people }) => ({
      id: `friends-${venue.id}`, lat, lng, anchor: 'bottom' as const,
      node: (
        <button type="button" className="map-friends" data-by={venue.id === middleId && pose !== 'low' ? 'chosen' : undefined} aria-label={t('friendsAt', { count: people.length, venue: venue.name })} onClick={(event) => {
          const only = people.length === 1 ? people[0]?.person.id : undefined;
          if (!only) return feel('dotyk'), void folk();
          feel('rosnie');
          openFriend(only, pressOf(event, event.currentTarget));
        }}>
          {people.slice(0, 3).map(({ person }) => <Person key={person.id} id={person.id} name={person.name} avatar={person.avatar} size={34} silent />)}
        </button>
      ),
    }))),
    ...(going ? [{ id: 'goal', lat: going.lat, lng: going.lng, anchor: 'bottom' as const, node: <span className="map-goal" {...(goal && barwa(goal))}><PinShape size={54} /><Icon name="flag" size={24} weight={2.1} /></span> }] : NOBODY),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [friends, nobody, going, goal, middleId, pose]);

  /* ── choosing ── */

  const whereIs = (id: string | null): LatLng | undefined => all.find((one) => one.id === id) ?? events.find((one) => one.id === id)?.place;
  const choose = (id: string) => {
    started.current = true;
    setChosen(id);
    setPose('deck');
    const to = whereIs(id);
    if (to) void map.current?.flyTo(to, { zoom: Math.max(CLOSE, map.current.zoom()) });
  };
  // What has been asked for is somewhere else in the town: the map shows it all.
  const sought = useRef(false);
  const change = (next: Partial<Filter>) => {
    setFilter((before) => ({ ...before, ...next }));
    setChosen(null);
    setTogether(null);
    setPose((now) => (now === 'low' ? 'deck' : now));
    started.current = true;
    sought.current = true;
  };
  const onScreen = (one: LatLng): boolean => {
    const at = map.current?.point(one);
    return Boolean(at && at.x > 0 && at.x < safe.width && at.y > top && at.y < safe.height - bottom);
  };
  useEffect(() => {
    if (!sought.current || !middle) return;
    sought.current = false;
    if (!onScreen(middle)) void map.current?.flyTo(middle, { zoom: Math.min(CLOSE, Math.max(FIRST, map.current.zoom())) });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, items]);
  /** Through the door on the map itself: the window of the pin becomes the screen. */
  const enter = (id: string) => {
    const at = whereIs(id);
    const point = at && map.current?.point(at);
    const frame = room.current?.getBoundingClientRect();
    const w = WIDTH.door;
    const rect = point && frame ? { x: frame.left + point.x - w / 2, y: frame.top + point.y - w * 1.06, width: w, height: w * 1.046 } : null;
    const event = events.find((one) => one.id === id);
    if (event) rememberEvents([event]);
    const morph = rect && { id: `${event ? 'event' : 'venue'}-${id}`, rect };
    if (event) router.push('guest.event', { eventId: id }, morph ? { morph } : {});
    else router.push('guest.venue', { venueId: id }, morph ? { morph } : {});
  };
  // Asked for from another screen. A place of another town takes the whole map there.
  useEffect(() => {
    const { venueId } = params;
    if (!venueId || !query.data) return;
    const done = () => router.setParams<'guest.map'>(entryKey, {});
    if (all.some((pin) => pin.id === venueId)) {
      setFilter(NO_FILTER);
      setTogether(null);
      choose(venueId);
      return done();
    }
    let here = true;
    void data.ask('venues.get', { venueId }).then((answer) => {
      if (!here) return;
      if (answer.ok && answer.value.town && answer.value.town.id !== town.id) void setTown(answer.value.town.id);
      else done();
    });
    return () => void (here = false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, all, query.data]);

  /* ── where I am ── */

  const locate = async () => {
    const at = await ask();
    if (!at) return;
    setTogether(null);
    if (!me) feel('klocek');
    void map.current?.flyTo(at, { zoom: CLOSE });
  };
  const wayKey = going && `${going.lat},${going.lng}`;
  const showWay = () => going && void map.current?.fit(me ? [me, going] : [going], { zoom: 16.4, margin: 30 });
  useEffect(() => {
    if (!going) return;
    setPose('deck');
    showWay();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wayKey, me === null]);
  const route = useMemo(() => (going && me ? { kind: 'straight' as const, points: [me, going] } : null), [going, me]);
  const district = useMemo(() => (me ? districtAt(me, all) : null), [me, all]);

  /* ── the dial ── */

  const aim = (): Aim | null => {
    const centre = map.current?.center();
    // The one in the middle of the deck, while it is seen; otherwise the closest to the middle of the map.
    const pick = middle && pose !== 'low' && onScreen(middle) ? middleId : centre && closestFirst(pins, centre)[0]?.id;
    const at = pick ? whereIs(pick) : undefined;
    const spot = pick ? spots[pick] : undefined;
    return pick && at && spot ? { id: pick, name: spot.name, lat: at.lat, lng: at.lng, district: all.find((pin) => pin.id === pick)?.district ?? null } : null;
  };

  /* ── the rest of the buttons ── */

  const pick = (category: Category) => {
    feel('zatrzask');
    change({ category, kind: null });
  };
  // The chosen one has grown by its name: only now is it known where its middle is.
  const strips = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const [row, one] = [strips.current, strips.current?.querySelector<HTMLElement>('[aria-checked=true]')];
    if (row && one) row.scrollTo({ left: one.offsetLeft - (row.clientWidth - one.offsetWidth) / 2, behavior: calm() ? 'auto' : 'smooth' });
    if (row) fade(row);
  }, [filter.category, all.length, going]);
  const uncovered = async () => {
    const answer = await sheets.ask('uncovered', {});
    if (!answer) return;
    if (answer.forget) return forget();
    setFilter(NO_FILTER);
    setTogether(null);
    if (answer.venueId) return choose(answer.venueId);
    const there = all.filter((pin) => pin.district === answer.district);
    if (there.length) void map.current?.fit(there, { zoom: 15.5 });
  };
  const sift = async () => {
    const answer = await sheets.ask('map-filters', { filter });
    if (answer) change(answer);
  };
  async function folk() {
    if (!friends.length) return router.select('guest.crew');
    const answer = await sheets.ask('map-friends', {});
    if (!answer) return;
    setFilter(NO_FILTER);
    setTogether(null);
    choose(answer.venueId);
  }
  const again = () => {
    feel('dotyk');
    setBlank(false);
    setPose('deck');
    setAttempt((n) => n + 1);
  };
  const toList = () => (feel('przeskok'), setPose('all'));
  // „Wstecz” folds the list first.
  useEffect(() => (active && pose === 'all' && !blank ? onBack(() => setPose('deck')) : undefined), [active, pose, blank]);

  /* ── the picture ── */

  const extras = extrasOf(filter);
  const seat = going ? 'away' : pose;
  /** Without places there is nothing to sift, only what happens in the town. */
  const strip = !going && !lost && !(empty && !events.length);
  const top = (strip ? TOP : TOWN) + safe.top + (sketch && !going ? NOTE : 0);
  const bottom = safe.nav + (going ? WAY : (pose === 'low' ? 0 : tall + UNDER) + (small ? ASIDE : FLOATS));
  const { quarters, places } = discovery;
  const numbers = { q: quarters.seen, qs: quarters.all, p: places.seen, ps: places.all };
  const nothing = query.data && !lost && (isEvents ? happening.data && !events.length : !shown.length);
  const title = together ? t('here', { count: nearest.length }) : isEvents ? t('events') : isPlain(filter) ? t(me ? 'near' : 'around') : t('results');
  const name = f.pick(town.name);
  const awayOf = (pin: VenuePin): number | null => (me ? metresBetween(me, pin) : null);
  const kinds = GROUPS.filter((group) => all.some((pin) => group.kinds.includes(pin.kind)));
  const count = friends.reduce((sum, { people }) => sum + people.length, 0);
  const note = lost ? <Note title={t('lost')} text={t('lostText')} action={t('retry')} busy={query.refreshing} onPress={query.refetch} />
    : quiet ? <Note title={o('quiet', { town: name })} action={t('quietMore')} onPress={toList} />
    : nothing ? <Note title={t(isEvents ? 'noEvents' : 'nothingHere')} action={t('showAll')} onPress={() => (feel('cofnij'), change(NO_FILTER))} />
    : null;
  return (
    <Screen nav className="map">
      <h1 className="k-sr">{t('title', { town: name })}</h1>
      <div className="map-all" data-low={small || undefined} data-dialing={dialing || undefined} data-going={going ? '' : undefined} data-bare={(!strip && !going) || undefined}>
        <span ref={probe} className="map-probe" aria-hidden="true" />
        <div ref={room} className="map-room" role="group" aria-label={t('map2', { town: name })} data-own-drag="" inert={pose === 'all' && seat !== 'away'}>
          <CityMap
            key={attempt} ref={map} className="map-city" town={town} theme={theme} locale={locale} pins={going ? NOBODY : pins} selectedId={pose === 'low' ? null : middleId} renderPin={renderPin} fog={fog} trail={trail} user={me} markers={markers} route={route} paused={!active || !settled}
            padding={{ top: top + HEAD, bottom, left: 0, right: 0 }} {...(view.current && { start: view.current })}
            onMove={({ center, zoom, byHand }) => {
              view.current = { ...center, zoom };
              setLevel(levelOf(zoom));
              wheel.current?.follow(zoom);
              if (!byHand) return;
              started.current = true;
              // The place of the card has gone off the map: the deck comes to what is under the eyes now.
              if (together || isEvents || !middle || onScreen(middle)) return;
              if (!me) setBase(center);
              setChosen(closestFirst(shown, center)[0]?.id ?? null);
            }}
            onPin={(pin, state) => {
              if (formOf(state) === 'door') {
                feel('zatrzask');
                return enter(pin.id);
              }
              feel('klocek');
              setTogether(null);
              choose(pin.id);
            }}
            onGroup={(group) => {
              feel('klocek');
              setChosen(group[0]?.id ?? null);
              if (!isEvents) setTogether(group.map((pin) => pin.id));
              setPose('deck');
            }}
            onTap={() => {
              if (together) setTogether(null);
              else if (!going) setPose((now) => (now === 'low' ? 'deck' : 'low'));
            }}
            onReady={() => setReady(true)}
            onStatus={(status) => {
              setSketch(status === 'sketch');
              if (status === 'none') setBlank(true), setPose('all');
            }} onLink={(url) => void open.url(url, true)}
          />
        </div>
        <div ref={sky} className="map-sky" aria-hidden="true"><i /><i /></div>
        {blank || pose === 'all' ? null : (
          <Dial
            ref={wheel} map={map} level={level} free={{ top, bottom }} aim={aim} {...(middle && { hue: middle.hue })} onEnter={enter} onHold={setDialing} hint={ready && active && !opening && !going ? (toldNews.current ? 7000 : 1400) : null}
          />
        )}

        <Panel
          pose={seat} onPose={setPose} tall={tall}
          over={() => (
            <>
              {empty || lost || !places.all ? null : <button type="button" className="map-ring" data-press="" data-wait={!query.data || undefined} aria-label={`${t('progressLabel', numbers)}. ${places.seen ? '' : t('none')}`} onPointerDown={() => feel('ugiecie')} onClick={() => void uncovered()}>
                <Ring value={places.all ? places.seen / places.all : 0} size={54} stroke={6}><b>{places.seen}</b><small>/{places.all}</small></Ring>
              </button>}
              <button type="button" className="map-round" data-press="" aria-label={count ? t('friendsHere', { count }) : t('friends')} onClick={() => (feel('dotyk'), void folk())}><Icon name="people" size={23} weight={2.1} />{count ? <b>{count}</b> : null}</button>
              <button type="button" className="map-list" data-press="" aria-label={t('list')} onClick={toList}><Icon name="up" size={18} weight={2.8} /><span>{t('list')}</span>{items.length ? <b>{items.length}</b> : null}</button>
              <button type="button" className="map-round" data-press="" data-on={me ? '' : undefined} data-busy={locating || undefined} aria-label={t('show')} onClick={() => (feel('dotyk'), void locate())}><Icon name="near" size={22} weight={2.1} /></button>
            </>
          )}
          deck={(pull) => (note ? <div className="deck-note" style={{ minHeight: small ? 0 : tall - 40 }}>{note}</div>
            : items.length ? (
              <Deck
                items={items} chosen={middleId} onChoose={(id) => (started.current = true, setChosen(id))} map={map} sky={sky} width={width} height={tall} pull={pull} label={title}
                card={(item, isMiddle) => (item.pin ? <Card pin={item.pin} distance={awayOf(item.pin)} middle={isMiddle} small={small} width={width} /> : <EventOn event={item.event} middle={isMiddle} small={small} width={width} />)}
              />
            ) : <div className="deck-wait" style={{ height: tall }} aria-busy="true" />)}
          head={
            <>
              <h2>{title}{items.length ? <b>{items.length}</b> : null}</h2>
              <button type="button" className="near-back" data-press="" aria-label={t('map')} onClick={() => (feel('przeskok'), blank ? again() : setPose('deck'))}><Icon name="map" size={21} weight={2.2} /></button>
            </>
          }
          list={() => (
            <>
              {blank ? <Note title={t('blank')} text={t('blankText')} action={t('retry')} onPress={again} /> : null}
              {quiet ? <Suspense fallback={null}><Quiet city={{ town } as City} /></Suspense> : note ?? (isEvents ? <EventBands events={events} /> : (
                <>
                  {me ? null : <button type="button" className="near-ask" data-press="" data-busy={locating || undefined} onClick={() => (feel('dotyk'), void ask())}><Icon name="near" size={22} weight={2.2} /><span>{t('askFar')}</span></button>}
                  <Bands pins={nearest} awayOf={awayOf} />
                </>
              ))}
            </>
          )}
        />

        {strip ? (
          <div className="map-top">
            {empty ? null : <button type="button" className="map-sift" data-press="" data-on={extras || undefined} aria-label={extras ? t('filtersOn', { count: extras }) : t('filters')} onClick={() => (feel('dotyk'), void sift())}><Icon name="filter" size={20} weight={2.3} />{extras ? <b>{extras}</b> : null}</button>}
            <div ref={strips} onScroll={(event) => fade(event.currentTarget)} className="map-kinds" role="radiogroup" aria-label={t('category')}>
              <button type="button" role="radio" data-press="" aria-checked={filter.category === 'all'} aria-label={t('all')} onClick={() => pick('all')}>{filter.category === 'all' ? <b>{t('all')}</b> : <Dots />}</button>
              {kinds.map(({ id, hue, thing }) => (
                <button key={id} type="button" role="radio" data-press="" aria-checked={filter.category === id} aria-label={o(id)} {...barwa(hue)} onClick={() => pick(id)}><Wycinek cut={thing} size={34} />{filter.category === id ? <b>{o(id)}</b> : null}</button>
              ))}
              <button type="button" role="radio" data-press="" aria-checked={isEvents} aria-label={t('events')} {...barwa('culture')} onClick={() => pick('events')}><Icon name="calendar" size={23} weight={2.2} />{isEvents ? <b>{t('events')}</b> : null}</button>
            </div>
          </div>
        ) : null}
        {sketch && !going && !blank && pose !== 'all' ? <button type="button" className="map-offline" data-press="" onClick={() => (feel('dotyk'), setSketch(false), setAttempt((n) => n + 1))}><Icon name="offline" size={18} weight={2.3} /><span>{t('sketch')}</span><b>{t('sketchAgain')}</b></button> : null}
        <TownPill note={district ? t('youAre', { district }) : all.length ? t('suggestVenues', { count: all.length }) : ''} />

        {going ? <div className="map-foot" {...(goal && barwa(goal))}><GoingBar to={going} me={me} onCentre={() => (feel('dotyk'), showWay())} onAsk={() => void ask().then(() => startGoing(going))} /></div> : null}
      </div>
    </Screen>
  );
}

/** The strip melts away on the side where there is more of it. */
function fade(row: HTMLElement): void {
  row.toggleAttribute('data-before', row.scrollLeft > 6);
  row.toggleAttribute('data-after', row.scrollLeft + row.clientWidth < row.scrollWidth - 6);
}
const Dots = () => <svg width="22" height="22" viewBox="0 0 22 22" fill="currentColor" aria-hidden="true"><circle cx="6" cy="6" r="4" /><circle cx="16" cy="6" r="4" /><circle cx="6" cy="16" r="4" /><circle cx="16" cy="16" r="4" /></svg>;

function Note({ title, text, action, busy, onPress }: { title: string; text?: string; action?: string; busy?: boolean; onPress?(): void }) {
  return <div className="map-note" role="status"><p><b>{title}</b>{text ? <small>{text}</small> : null}</p>{action && onPress ? <Button size="small" busy={busy} onPress={onPress}>{action}</Button> : null}</div>;
}
