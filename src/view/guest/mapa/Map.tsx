/**
 * „W pobliżu”: the town as a model on the whole screen. Over it one row of kinds (people and the ice are two of them), one card and one
 * row of buttons. What is within reach stands up as signs and lies in the deck, the rest are dots. The deck goes under the finger and
 * the map goes with it; „Lista” or a pull up makes it the whole list. „Zasięg” lends the screen to the rubber ring of minutes.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { data, districtAt, metresBetween, useQuery, useSession, useTown } from '../../api';
import type { EventCard, LatLng, Town, VenuePin } from '../../api/contract';
import { onBack, open } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Button, feel, Icon, Person, PinShape, Screen, TextButton, Wycinek, zoom } from '../../kit';
import { cityOf, CityMap, useTrail, type CityMapHandle, type MapMarker, type MapPin, type PinState } from '../../map';
import { lightOver } from '../../map/hours';
import { calm } from '../../motion';
import { router, sheets, useNav } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa, look, onTheme } from '../../theme';
import { sayWhere } from '../ekipa/go';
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
import { Found } from './Found';
import { startGoing, useGoing } from './going';
import { GoingBar } from './GoingBar';
import { Krag, type KragHandle } from './Krag';
import { lookAt } from './look';
import { useMe } from './me';
import { firstStop, groundPx, metresOf, reachOf, roomFor, STOPS, WHOLE } from './minutes';
import { useNews } from './news';
import { Panel, UNDER, type Pose } from './Panel';
import { closestFirst, discovered, extrasOf, heartOf, inTown, isPlain, isShut, openFirst, NO_FILTER, passes, usePlaces, type Category, type Filter } from './places';
import { formOf, Sign, WIDTH, type Spot } from './Sign';
import { hereId, Someone, type Here } from './Someone';
import './deck.css';
import './dial.css';
import './mapa.css';
import './ring.css';

const Quiet = lazy(() => import('../miasto/Quiet'));

/** The town, the town with the strip of kinds, the round things over the deck, a deck, the bar of a way, px. */
const TOWN = 66;
const TOP = 132;
const FLOATS = 70;
const DECK = { tall: 196, small: 156, row: 82, note: 178 } as const;
/** With bigger letters a card grows by so much for each whole size, px. */
const GROWS = 150;
const ROW_GROWS = 130;
/** A pin stands above its point: it takes so much of the room under the top bar, px. */
const HEAD = 46;
/** Closer to the chosen pin than this it is hardly seen, px. */
const COVERED = 36;
/** So near to the chosen pin I would stand on its name: the name goes over the pin, px. */
const BESIDE = 84;
/** The word that there is no network stands so long, then only its icon is left, ms. */
const SAID_MS = 5000;
const WAY = 262;
const LOW_PHONE = 740;
const SIDE = 20;
/** The model lies down before the ice comes, and the ice goes before it stands up, ms. */
const LIES_MS = 780;
/** A quarter that has come out of the ice so lately is what the guest has come to see, ms. */
const JUST_NOW = 20 * 60_000;
/** So much of the town is the town: one place far away does not make the whole of it a dot. */
const MOST_OF = 0.96;
/** The quarter around one place. */
const FIRST = 14.9;
/** My part of the town under the ice. */
const AROUND = 14.2;
/** A touched pin is seen from this close at least. */
const CLOSE = 15.6;
const NOBODY: never[] = [];

export default function Map(props: ScreenProps<'guest.map'>) {
  const { town } = useTown();
  // Another town is another map: nothing of the one before may stay on it.
  return <OfTown key={town.id} town={town} {...props} />;
}

/** What the map is about. */
type Mode = 'places' | 'people' | 'ice';
type Item = DeckItem & ({ pin: VenuePin; event?: undefined; here?: undefined } | { pin?: undefined; event: EventCard; here?: undefined } | { pin?: undefined; event?: undefined; here: Here });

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
  const discovery = useMemo(() => discovered(all), [all]);
  const fogSeen = useQuery('tap.fog', { town: town.id }, { enabled: signedIn }).data;
  const friends = useQuery('friends.map', { town: town.id }, { enabled: signedIn }).data ?? NOBODY;
  const map = useRef<CityMapHandle>(null);
  const wheel = useRef<DialHandle>(null);
  const ring = useRef<KragHandle>(null);
  const [ground, setGround] = useState<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<Mode>('places');
  /** Flat, and the ice may come. */
  const [iced, setIced] = useState(false);
  /** Where the ring rests; `null` = nobody has touched it yet. */
  const [stop, setStop] = useState<number | null>(null);
  /** The ring is in the hand: so many of the nearest places are inside. */
  const [live, setLive] = useState<number | null>(null);
  const [pulling, setPulling] = useState(false);
  /** „Zasięg” is open: the ring lies on the town, and the card has made room for it. */
  const [ranging, setRanging] = useState(false);
  /** A low phone: the card is one row until it is touched. */
  const [unfolded, setUnfolded] = useState(false);
  /** Asked for by name from outside of the ring: it lies in the deck too, until the ring or the question changes. */
  const [extra, setExtra] = useState<string | null>(null);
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
  const row = small && !unfolded && (mode !== 'ice' || Boolean(chosen));
  const tall = Math.round(row ? DECK.row + (letters - 1) * ROW_GROWS : (small ? DECK.small : DECK.tall) + (letters - 1) * GROWS);
  const width = Math.min(safe.width - 2 * SIDE, 420);

  // Building the map takes a few frames: they belong to the movement that brings the screen, so it waits for the end.
  const still = useNav().transition === null;
  const [settled, setSettled] = useState(still);
  useEffect(() => {
    if (still) setSettled(true);
  }, [still]);
  useEffect(() => onTheme(() => setTheme(look())), []);

  /* ── what is on the map ── */

  const isEvents = filter.category === 'events' && mode === 'places';
  const lost = query.status === 'error';
  /** Nobody is here yet. */
  const empty = Boolean(query.data) && !all.length;
  const quiet = empty && !isEvents;
  const happening = useQuery('events.list', { town: town.id, limit: 30 }, { enabled: isEvents || empty });
  const events = useMemo(() => (happening.data?.items ?? []).filter((event) => !event.cancelled && inTown(event.place, town)), [happening.data, town]);
  const shown = useMemo(() => (isEvents ? [] : all.filter((pin) => passes(pin, filter))), [all, filter, isEvents]);
  const heart = useMemo(() => (all.length ? heartOf(all) : home.center), [all, home]);
  const from = me ?? base ?? heart;
  /** The ring lies around me; without me around the middle of the town. */
  const centre = me ?? heart;
  const byRing = useMemo(() => closestFirst(shown, centre), [shown, centre]);
  const fars = useMemo(() => byRing.map((pin) => metresBetween(centre, pin)), [byRing, centre]);
  const reach = useMemo(() => {
    const every = all.map((pin) => metresBetween(centre, pin)).sort((a, b) => a - b);
    // The card is away while the ring is there.
    return reachOf(roomFor(safe.width, safe.height - safe.top - TOP - HEAD - safe.nav - FLOATS), every[Math.ceil(every.length * MOST_OF) - 1] ?? 0);
  }, [all, centre, safe]);
  const rest = stop ?? firstStop(fars);
  const ringed = mode === 'places' && !isEvents && !going && !together && shown.length > 0;
  const within = (metres: number) => fars.filter((far) => far <= metres).length;
  const inside = ringed && rest !== WHOLE ? within(metresOf(STOPS[rest]!)) : byRing.length;
  const countIn = useCallback((metres: number) => {
    const some = byRing.filter((_, i) => fars[i]! <= metres);
    return { all: some.length, open: some.filter((pin) => pin.open).length };
  }, [byRing, fars]);
  const standing = useMemo(() => {
    const ids = new Set(byRing.slice(0, live ?? inside).map((pin) => pin.id));
    if (chosen) ids.add(chosen);
    return ids;
  }, [byRing, live, inside, chosen]);
  const dots = useMemo(() => shown.map((pin) => ({ id: pin.id, hue: pin, lat: pin.lat, lng: pin.lng })), [shown]);
  const nearest = useMemo(() => {
    const ids = ringed ? new Set(byRing.slice(0, inside).map((pin) => pin.id)) : null;
    if (extra) ids?.add(extra);
    return openFirst(shown.filter((pin) => (ids ? ids.has(pin.id) : !together || together.includes(pin.id))), from);
  }, [shown, byRing, inside, ringed, extra, together, from]);
  /** The list knows every place, the ring only says how far the deck goes. */
  const listed = useMemo(() => (ringed ? openFirst(shown, from) : nearest), [ringed, shown, from, nearest]);
  const people = useMemo((): Here[] => friends.flatMap(({ venue, lat, lng, people: some }) => some.map(({ person, since }) => ({ person, venue, lat, lng, since }))), [friends]);
  const items = useMemo((): Item[] => (mode === 'people'
    ? closestFirst(people, from).map((here) => ({ id: hereId(here.person.id), name: here.person.name, hue: here.venue, lat: here.lat, lng: here.lng, here }))
    : isEvents
      ? events.map((event) => ({ id: event.id, name: f.pick(event.title), hue: event.venue ?? ('culture' as const), lat: event.place.lat, lng: event.place.lng, event }))
      : nearest.map((pin) => ({ id: pin.id, name: pin.name, hue: pin, lat: pin.lat, lng: pin.lng, pin }))), [mode, people, from, isEvents, events, nearest, f]);
  const middle = items.find(({ id }) => id === chosen) ?? items[0] ?? null;
  const middleId = middle?.id ?? null;
  // Places that are already known: the map begins over the nearest one, so its first picture is the right one.
  const free = { width: safe.width, height: safe.height - safe.top - TOP - safe.nav - tall - UNDER - FLOATS, under: HEAD, low: small };
  /** Me and the nearest ones, their signs apart. */
  const near = () => lookAt(nearest, me, free);
  const view = useRef<(LatLng & { zoom?: number }) | undefined>(params.venueId && middle ? { lat: middle.lat, lng: middle.lng, zoom: FIRST } : nearest.length ? near() : undefined);
  const goNear = (ms?: number) => {
    if (!nearest.length) return;
    const { zoom: to, ...at } = near();
    void map.current?.flyTo(at, { zoom: to, ...(ms !== undefined && { ms }) });
  };
  useLight(entryKey, middle?.hue ?? null);

  const spots = useMemo(() => {
    const made: Record<string, Spot> = {};
    for (const event of events) if (isEvents) made[event.id] = { id: event.id, name: f.pick(event.title), kind: 'culture', hue: event.venue ?? 'culture', venue: event.venue, rating: null, cover: event.cover, shut: false, state: null, visited: false, offer: false, sponsored: false, note: f.day(event.startsAt) };
    for (const pin of shown) made[pin.id] = { id: pin.id, name: pin.name, kind: pin.kind, hue: pin, venue: pin, cover: pin.cover ?? null, shut: isShut(pin), state: pin.open ? null : f.state(pin), visited: pin.visited, offer: pin.offer, sponsored: pin.sponsored, note: t('open'), rating: pin.rating ? f.number(pin.rating, 1) : null };
    return made;
  }, [isEvents, events, shown, f, t]);
  const pins = useMemo((): MapPin[] => (mode === 'people' ? NOBODY : isEvents
    ? events.map((event) => ({ id: event.id, lat: event.place.lat, lng: event.place.lng, label: f.pick(event.title) }))
    // From the north on: what stands nearer to the eye covers what stands behind it.
    : shown.filter((pin) => !ringed || standing.has(pin.id)).sort((a, b) => b.lat - a.lat).map((pin) => ({ id: pin.id, lat: pin.lat, lng: pin.lng, label: pin.name, state: pin.visited ? 'visited' : isShut(pin) ? 'closed' : 'open', offer: pin.offer, sponsored: pin.sponsored }))), [mode, isEvents, events, shown, ringed, standing, f]);
  const renderPin = useCallback((pin: MapPin, state: PinState) => {
    const spot = spots[pin.id];
    return spot ? <Sign spot={spot} form={formOf(state)} count={state.count} others={state.count > 1 ? state.pins.map((one) => spots[one.id]?.kind ?? 'other') : NOBODY} above={middle !== null && pin.lat > middle.lat} covered={middle !== null && pin.id !== middle.id && metresBetween(pin, middle) / groundPx(pin.lat, state.zoom) < COVERED} lifted={me !== null && pin.id === middle?.id && metresBetween(pin, me) / groundPx(pin.lat, state.zoom) < BESIDE} /> : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spots, middleId, me]);

  // Until somebody takes the map in the hand, the ring stands in the middle of it. The places may come later than the map.
  const started = useRef(false);
  const framed = useRef(all.length > 0);
  useEffect(() => {
    if (!ready || started.current || going || params.venueId || framed.current || !all.length) return;
    framed.current = true;
    goNear(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, all.length]);
  // I am on the map now. Whoever asked for it sees themselves, otherwise the nearest places come around me.
  const wasMe = useRef(me !== null);
  const asked = useRef(false);
  useEffect(() => {
    if (!me || wasMe.current) return;
    wasMe.current = true;
    if (going || !ready) return;
    if (asked.current) void map.current?.flyTo(me, { zoom: CLOSE });
    else if (mode === 'places') goNear();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  /* ── places, people, ice ── */

  const { fog, busy: opening } = useNews(fogSeen, myId, { ready: ready && active && settled && iced && !dialing && !going, map });
  const toldNews = useRef(false);
  if (opening && iced) toldNews.current = true;
  useEffect(() => {
    if (mode !== 'ice') return setIced(false);
    const timer = setTimeout(() => setIced(true), calm() ? 60 : LIES_MS);
    return () => clearTimeout(timer);
  }, [mode]);
  const roll = (next: Mode) => {
    if (next === mode) return;
    setMode(next);
    setRanging(false);
    setChosen(null);
    setExtra(null);
    setTogether(null);
    setPose((now) => (now === 'low' ? 'deck' : now));
    started.current = true;
    if (next === 'places') return;
    setFilter(NO_FILTER);
    if (next === 'ice') setPose('deck');
    // My part of the town, or the one I know: not the whole of it from above.
    const known = [...(fogSeen?.places ?? [])].sort((a, b) => b.lastAt.localeCompare(a.lastAt))[0];
    if (next === 'ice') return void map.current?.flyTo(me ?? known ?? heart, { zoom: AROUND });
    if (people.length) void map.current?.fit(me ? [me, ...people] : people, { zoom: CLOSE, margin: 56 });
  };
  // Straight from a sign that has just been touched: the ice breaks at once. Older news waits under the word „Odkryte”.
  const came = useRef(false);
  useEffect(() => {
    if (!opening || came.current || !ready || !active || !settled || going || params.venueId) return;
    came.current = true;
    if ((fogSeen?.places ?? []).some((place) => Date.now() - Date.parse(place.lastAt) < JUST_NOW)) roll('ice');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opening, ready, active, settled]);
  const colors = lightOver(home.center, theme);

  const nobody = isEvents || mode === 'ice' || Boolean(going);
  const goal = going && all.find((pin) => pin.lat === going.lat && pin.lng === going.lng);
  const markers = useMemo((): MapMarker[] => [
    ...(nobody ? NOBODY : friends.map(({ venue, lat, lng, people: some }) => ({
      id: `friends-${venue.id}`, lat, lng, anchor: 'bottom' as const,
      node: (
        <button type="button" className="map-friends" data-big={mode === 'people' || undefined} data-by={mode === 'people' ? (some.some(({ person }) => hereId(person.id) === middleId) ? 'mine' : undefined) : venue.id === middleId && pose !== 'low' ? 'chosen' : undefined} aria-label={t('friendsAt', { count: some.length, venue: venue.name })} onClick={() => {
          feel('klocek');
          if (mode !== 'people') setMode('people'), setTogether(null);
          choose(hereId(some[0]!.person.id));
        }} {...barwa(venue)}>
          {some.slice(0, 3).map(({ person }) => <Person key={person.id} id={person.id} name={person.name} avatar={person.avatar} size={mode === 'people' ? 54 : 34} silent />)}
          {mode === 'people' ? <b>{venue.name}</b> : null}
        </button>
      ),
    }))),
    ...(going ? [{ id: 'goal', lat: going.lat, lng: going.lng, anchor: 'bottom' as const, node: <span className="map-goal" {...(goal && barwa(goal))}><PinShape size={54} /><Icon name="flag" size={24} weight={2.1} /></span> }] : NOBODY),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [friends, nobody, going, goal, middleId, pose, mode]);

  /* ── choosing ── */

  const whereIs = (id: string | null): LatLng | undefined => all.find((one) => one.id === id) ?? events.find((one) => one.id === id)?.place ?? people.find((one) => hereId(one.person.id) === id);
  const choose = (id: string) => {
    started.current = true;
    setRanging(false);
    setChosen(id);
    if (byRing.findIndex((pin) => pin.id === id) >= inside || !byRing.some((pin) => pin.id === id)) setExtra(id);
    setPose('deck');
    const to = whereIs(id);
    if (to) void map.current?.flyTo(to, { zoom: Math.max(CLOSE, map.current.zoom()) });
  };
  // What has been asked for is somewhere else in the town: the map shows it all.
  const sought = useRef(false);
  const change = (next: Partial<Filter>) => {
    setFilter((before) => ({ ...before, ...next }));
    setChosen(null);
    setExtra(null);
    setTogether(null);
    setPose((now) => (now === 'low' ? 'deck' : now));
    started.current = true;
    sought.current = true;
    setRanging(false);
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
  /** The ring is empty: out to the first place there is. */
  const wider = () => {
    feel('klocek');
    const next = STOPS.findIndex((minutes) => within(metresOf(minutes)) > 0);
    setStop(next < 0 ? WHOLE : next);
    sought.current = true;
  };
  /** The ring comes onto the town, and goes again with what it has caught in the deck. */
  const range = () => {
    feel('rosnie');
    started.current = true;
    setTogether(null);
    setExtra(null);
    setRanging(true);
    setPose('low');
  };
  const ranged = () => {
    feel('zatrzask');
    setRanging(false);
    setChosen(null);
    setPose('deck');
  };
  const wasRanging = useRef(false);
  useEffect(() => {
    if (ranging === wasRanging.current) return;
    wasRanging.current = ranging;
    if (ranging) ring.current?.frame();
    else if (!chosen && mode === 'places') goNear();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ranging]);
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
    const { venueId, kind } = params;
    if ((!venueId && !kind) || !query.data) return;
    const done = () => router.setParams<'guest.map'>(entryKey, {});
    const group = GROUPS.find(({ id }) => id === kind);
    if (group) {
      setMode('places');
      change({ ...NO_FILTER, category: group.id });
    }
    if (!venueId) return done();
    if (all.some((pin) => pin.id === venueId)) {
      setMode('places');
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
    asked.current = true;
    const at = await ask();
    if (!at) return;
    feel('klocek');
    started.current = true;
    // The first time the map goes there by itself, as soon as I am on it.
    if (me) void map.current?.flyTo(at, { zoom: Math.max(CLOSE, map.current.zoom()) });
  };
  const wayKey = going && `${going.lat},${going.lng}`;
  const showWay = () => going && void map.current?.fit(me ? [me, going] : [going], { zoom: 16.4, margin: 30 });
  useEffect(() => {
    if (!going) return;
    setPose('deck');
    showWay();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wayKey, me === null]);
  // The road along the streets this phone carries. A car and a tram have theirs in the maps: for them a straight line says where.
  const [road, setRoad] = useState<readonly LatLng[] | null>(null);
  useEffect(() => {
    setRoad(null);
    const gait = going?.mode;
    if (!going || !me || (gait !== 'walk' && gait !== 'bike')) return;
    let here = true;
    void Promise.all([import('../dojazd/trail'), import('../../map/streets')]).then(async ([{ streetsOf }, { findWay }]) => {
      const known = await streetsOf(town.id);
      const way = known && findWay(known.streets, me, going, gait);
      if (here && known && way) setRoad([me, ...way.line.map((spot) => known.streets.back(spot)), going]);
    }).catch(() => {});
    return () => void (here = false);
  }, [going, me, town.id]);
  const route = useMemo(() => (!going || !me ? null : road ? { kind: 'walk' as const, points: road, label: null } : { kind: 'straight' as const, points: [me, going] }), [going, me, road]);
  const district = useMemo(() => (me ? districtAt(me, all) : null), [me, all]);
  const myself = session?.me ?? null;
  const self = useMemo(() => <span className="map-self">{myself?.name ? <Person id={myself.id} name={myself.name} avatar={myself.avatar} size={38} silent /> : <b>{t('me')}</b>}</span>, [myself, t]);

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
    setMode('places');
    change({ category, kind: null });
  };
  const about = (next: Mode) => {
    feel(next === mode ? 'dotyk' : 'zatrzask');
    roll(next);
  };
  // The chosen one has grown by its name: only now is it known where its middle is.
  const strips = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const [row, one] = [strips.current, strips.current?.querySelector<HTMLElement>('[aria-checked=true]')];
    if (row && one) row.scrollTo({ left: one.offsetLeft - (row.clientWidth - one.offsetWidth) / 2, behavior: calm() ? 'auto' : 'smooth' });
    if (row) fade(row);
  }, [filter.category, mode, all.length, going]);
  const uncovered = async () => {
    const answer = await sheets.ask('uncovered', {});
    if (!answer) return;
    if (answer.forget) return forget();
    setMode('places');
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
  const top = (strip ? TOP : TOWN) + safe.top;
  const bottom = safe.nav + (going ? WAY : (pose === 'low' ? 0 : tall + UNDER) + FLOATS);
  /** The ring caught nothing: that is a word about the ring, not about the filters. */
  const gap = ringed && !nearest.length;
  /** The deck says how much has been uncovered, until a pin is touched. */
  const found = mode === 'ice' && !chosen && discovery.all > 0;
  const nothing = query.data && !lost && (isEvents ? happening.data && !events.length : !shown.length);
  const title = mode === 'people' ? t('friends') : together ? t('here', { count: nearest.length }) : isEvents ? t('events') : isPlain(filter) ? t(me ? 'near' : 'around') : t('results');
  const name = f.pick(town.name);
  /** The one number over the map. */
  const entered = nearest.filter((pin) => pin.open).length;
  const said = mode === 'people' ? t('ringPeople', { count: items.length }) : isEvents ? t('ringEvents', { count: items.length }) : together ? t('here', { count: nearest.length })
    : `${entered ? t('ringOpen', { count: entered }) : t('ringPlaces', { count: nearest.length })} ${rest === WHOLE || !ringed ? t('inTown') : me ? t('inRange', { min: STOPS[rest]! }) : t('inCentre')}`;
  const stretch = (by: 1 | -1) => {
    const next = Math.min(WHOLE, Math.max(0, rest + by));
    if (next === rest) return feel('kres');
    feel('klocek');
    ring.current?.pull(next);
  };
  const awayOf = (pin: VenuePin): number | null => (me ? metresBetween(me, pin) : null);
  const kinds = GROUPS.filter((group) => all.some((pin) => group.kinds.includes(pin.kind)));
  const note = lost ? <Note title={t('lost')} text={t('lostText')} action={t('retry')} busy={query.refreshing} onPress={query.refetch} />
    : quiet ? <Note title={o('quiet', { town: name })} action={t('quietMore')} onPress={toList} />
    : mode === 'people' ? (people.length ? null : <Note title={t('nobodyHere')} text={t('friendsText')} action={t('iAmHere')} onPress={() => (feel('dotyk'), void sayWhere())} other={<TextButton onPress={() => (feel('dotyk'), router.select('guest.crew'))}>{t('allFriends')}</TextButton>} />)
    : gap ? <Note title={t('ringEmpty')} action={t('ringWider')} onPress={wider} />
    : nothing ? <Note title={t(isEvents ? 'noEvents' : 'nothingHere')} action={t('showAll')} onPress={() => (feel('cofnij'), change(NO_FILTER))} />
    : null;
  return (
    <Screen nav className="map">
      <h1 className="k-sr">{t('title', { town: name })}</h1>
      <div className="map-all" data-low={small || undefined} data-dialing={dialing || undefined} data-pulling={pulling || undefined} data-mode={mode} data-going={going ? '' : undefined} data-bare={(!strip && !going) || undefined}>
        <span ref={probe} className="map-probe" aria-hidden="true" />
        <div ref={room} className="map-room" role="group" aria-label={t('map2', { town: name })} data-own-drag="" inert={pose === 'all' && seat !== 'away'}>
          <CityMap
            key={attempt} ref={map} className="map-city" town={town} theme={theme} locale={locale} pins={going ? NOBODY : pins} selectedId={pose === 'low' || pulling || found ? null : middleId} renderPin={renderPin} lean={mode === 'ice' ? 0 : 1} colors={colors} under={<div ref={setGround} />} {...(iced && { fog, trail })} user={me} userNode={self} markers={markers} route={route} paused={!active || !settled}
            padding={{ top: ranging ? top : top + HEAD /* The ring leans towards the eye: it takes the room of the signs, or its edge goes under the buttons. */, bottom, left: 0, right: 0 }} {...(view.current && { start: view.current })}
            onMove={({ center, zoom, byHand }) => {
              view.current = { ...center, zoom };
              setLevel(levelOf(zoom));
              wheel.current?.follow(zoom);
              if (!byHand) return;
              started.current = true;
              // The place of the card has gone off the map: the deck comes to what is under the eyes now.
              if (together || isEvents || !middle || onScreen(middle)) return;
              if (!me) setBase(center);
              if (mode === 'places') setChosen(closestFirst(nearest, center)[0]?.id ?? null);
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
            onTap={(at) => {
              const spot = map.current?.point(at);
              const dot = ringed && spot ? ring.current?.dotAt(spot) : null;
              if (dot) return feel('klocek'), choose(dot);
              if (ranging) return;
              if (mode === 'ice') {
                // A finger on the ice asks what breaks it there: the nearest place that is still under it.
                const under = chosen ? undefined : closestFirst(all.filter((pin) => !pin.visited && !pin.listed), at)[0];
                return under ? (feel('pekniecie'), setChosen(under.id), setExtra(under.id)) : setChosen(null);
              }
              if (together) setTogether(null);
              else if (!going) setPose((now) => (now === 'low' ? 'deck' : 'low')), setUnfolded(false);
            }}
            onReady={() => setReady(true)}
            onStatus={(status) => {
              setSketch(status === 'sketch');
              if (status === 'none') setBlank(true), setPose('all');
            }} onLink={(url) => void open.url(url, true)}
          />
        </div>
        <div ref={sky} className="map-sky" aria-hidden="true"><i /><i /></div>
        <Krag
          ref={ring} map={map} ground={ground} room={room} centre={centre} stop={rest} onStop={(next) => (started.current = true, setStop(next), setChosen(null), setExtra(null))}
          onPull={(metres) => setLive(metres === null ? null : within(metres))} onHold={setPulling} dots={dots} chosen={middleId} reach={reach} count={countIn}
          free={{ top, bottom }} width={safe.width} height={safe.height} hue="sweets" land={colors.land} flat={ringed && ready && !blank} shown={ranging && ringed && ready && pose !== 'all' && !dialing && !blank}
        />
        {blank || pose === 'all' ? null : (
          <Dial
            ref={wheel} map={map} level={level} free={{ top, bottom }} aim={aim} {...(middle && { hue: middle.hue })} onEnter={enter} onHold={setDialing} hint={ready && active && !opening && !going ? (toldNews.current ? 7000 : 1400) : null}
          />
        )}

        <Panel
          pose={seat} onPose={setPose} tall={note && small ? Math.max(tall, Math.round(DECK.note * letters)) : tall /* A sentence with its button is taller than a row of cards. */}
          over={() => (ranging ? (
            <div className="map-reach" role="group" aria-label={t('ring')}>
              <button type="button" data-press="" aria-label={t('reachLess')} disabled={rest === 0} onClick={() => stretch(-1)}><Icon name="minus" size={20} weight={2.6} /></button>
              <b>{t('reach')}</b>
              <button type="button" data-press="" aria-label={t('reachMore')} disabled={rest === WHOLE} onClick={() => stretch(1)}><Icon name="plus" size={20} weight={2.6} /></button>
              <button type="button" className="map-reached" data-press="" onClick={ranged}>{t('reachDone')}</button>
            </div>
          ) : (
            <>
              {mode === 'ice' || !items.length ? <span className="map-gap" /> : (
                <button type="button" className="map-list" data-press="" onClick={toList}><Icon name="menu" size={20} weight={2.4} /><span><b>{t('list')}</b><small>{said}</small></span></button>
              )}
              {ringed ? <button type="button" className="map-round" data-press="" onClick={range}><Icon name="walk" size={19} weight={2.3} /><small>{t('reach')}</small></button> : null}
              <button type="button" className="map-round" data-press="" data-on={me ? '' : undefined} data-busy={locating || undefined} aria-label={t('show')} onClick={() => void locate()}><Icon name="near" size={19} weight={2.3} /><small>{t('me')}</small></button>
            </>
          ))}
          deck={(pull) => (found && !note ? <Found places={discovery} tall={small ? 0 : tall - 20} small={small} onOpen={() => (feel('rosnie'), void uncovered())} /> : note ? <div className="deck-note" style={{ minHeight: small ? 0 : tall - 40 }}>{note}</div>
            : items.length ? (
              <Deck
                items={items} chosen={middleId} onChoose={(id) => (started.current = true, setChosen(id))} map={map} sky={sky} width={width} height={tall} pull={pull} label={title}
                card={(item, isMiddle) => (item.pin ? <Card pin={item.pin} distance={awayOf(item.pin)} middle={isMiddle} small={small} width={width} {...(row && { onUnfold: () => setUnfolded(true) })} /> : item.here ? <Someone here={item.here} small={small} width={width} distance={me && metresBetween(me, item.here)} /> : <EventOn event={item.event} middle={isMiddle} small={small} width={width} />)}
              />
            ) : <div className="deck-wait" style={{ height: tall }} aria-busy="true" />)}
          head={
            <>
              <h2>{title}</h2>
              {mode === 'places' && !empty ? <Sift extras={extras} onPress={() => void sift()} /> : null}
              <button type="button" className="near-back" data-press="" aria-label={t('map')} onClick={() => (feel('przeskok'), blank ? again() : setPose('deck'))}><Icon name="map" size={21} weight={2.2} /></button>
            </>
          }
          list={() => (mode === 'people' ? <div className="near-folk">{note}{items.map((item) => (item.here ? <Someone key={item.id} here={item.here} small width={width} distance={me && metresBetween(me, item.here)} /> : null))}</div> :
            <>
              {blank ? <Note title={t('blank')} text={t('blankText')} action={t('retry')} onPress={again} /> : null}
              {quiet ? <Suspense fallback={null}><Quiet city={{ town } as City} /></Suspense> : (gap ? null : note) ?? (isEvents ? <EventBands events={events} /> : (
                <>
                  <div className="near-open" role="radiogroup" aria-label={t('openNow')}>
                    {([true, false] as const).map((only) => <button key={String(only)} type="button" role="radio" data-press="" aria-checked={filter.open === only} onClick={() => (feel('zatrzask'), setFilter((was) => ({ ...was, open: only })))}>{t(only ? 'openNow' : 'allOfThem')}</button>)}
                  </div>
                  {me ? null : <button type="button" className="near-ask" data-press="" data-busy={locating || undefined} onClick={() => (feel('dotyk'), void ask())}><Icon name="near" size={22} weight={2.2} /><span>{t('askFar')}</span></button>}
                  <Bands pins={listed} awayOf={awayOf} />
                </>
              ))}
            </>
          )}
        />

        {strip ? (
          <div className="map-top">
            {extras ? <Sift extras={extras} onPress={() => void sift()} /> : null}
            <div ref={strips} onScroll={(event) => fade(event.currentTarget)} className="map-kinds" role="radiogroup" aria-label={t('category')}>
              <button type="button" role="radio" data-press="" aria-checked={mode === 'places' && filter.category === 'all'} onClick={() => pick('all')}><b>{t('all')}</b></button>
              {kinds.map(({ id, hue, thing }) => (
                <button key={id} type="button" role="radio" data-press="" aria-checked={mode === 'places' && filter.category === id} {...barwa(hue)} onClick={() => pick(id)}><Wycinek cut={thing} size={36} /><b>{o(id)}</b></button>
              ))}
              <button type="button" role="radio" data-press="" aria-checked={isEvents} {...barwa('culture')} onClick={() => pick('events')}><Icon name="calendar" size={22} weight={2.2} /><b>{t('events')}</b></button>
              {signedIn ? <button type="button" role="radio" data-press="" aria-checked={mode === 'people'} {...barwa('bar')} aria-label={people.length ? t('modePeople', { count: people.length }) : undefined} onClick={() => about('people')}><Icon name="people" size={22} weight={2.2} /><b>{t('mode_people')}</b></button> : null}
              {discovery.all ? <button type="button" role="radio" data-press="" aria-checked={mode === 'ice'} {...barwa('shop')} data-new={(opening && mode !== 'ice') || undefined} aria-label={opening && mode !== 'ice' ? t('newFound') : undefined} onClick={() => about('ice')}><Icon name="sparks" size={22} weight={2.2} /><b>{t('mode_ice')}</b></button> : null}
            </div>
          </div>
        ) : null}
        {sketch && !going && !blank && pose !== 'all' ? <Offline onAgain={() => (feel('dotyk'), setSketch(false), setAttempt((n) => n + 1))} /> : null}
        <TownPill note={district ?? ''} />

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

/** There is no network: said once in words, then only the sign of it stays. A touch says it again and tries once more. */
function Offline({ onAgain }: { onAgain(): void }) {
  const t = useT(copy);
  const [said, setSaid] = useState(true);
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(false), SAID_MS);
    return () => clearTimeout(timer);
  }, [said]);
  return (
    <div className="map-offline" data-small={said ? undefined : ''} role="status">
      <button type="button" data-press="" aria-label={t('sketch')} onClick={() => setSaid(true)}><Icon name="offline" size={18} weight={2.3} />{said ? <span>{t('sketch')}</span> : null}</button>
      {said ? <button type="button" className="map-again" data-press="" onClick={onAgain}>{t('sketchAgain')}</button> : null}
    </div>
  );
}

function Sift({ extras, onPress }: { extras: number; onPress(): void }) {
  const t = useT(copy);
  return <button type="button" className="map-sift" data-press="" data-on={extras || undefined} aria-label={extras ? t('filtersOn', { count: extras }) : t('filters')} onClick={() => (feel('dotyk'), onPress())}><Icon name="filter" size={20} weight={2.3} />{extras ? <b>{extras}</b> : null}</button>;
}

function Note({ title, text, action, busy, onPress, other }: { title: string; text?: string; action?: string; busy?: boolean; onPress?(): void; other?: ReactNode }) {
  return <div className="map-note" role="status"><p><b>{title}</b>{text ? <small>{text}</small> : null}</p>{action && onPress ? <div><Button size="small" busy={busy} onPress={onPress}>{action}</Button>{other}</div> : null}</div>;
}
