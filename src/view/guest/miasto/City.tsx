/**
 * „Odkrywaj”: one long way down through a town. The town at the top, then the places in their frames with the map under them, then
 * floor after floor: what one feels like, what goes on now, stories, a plan, events, a table and cards of the businesses.
 * The first screen is built at once, the floors one by one after it.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useProblem, useTown } from '../../api';
import type { Town, VenueCard } from '../../api/contract';
import { Offline, Pietra, Pietro, Problem, Screen, Wait } from '../../kit';
import { useFormat, useT } from '../../i18n/core';
import { calm } from '../../motion';
import { router, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { paint, type Barwa } from '../../theme';
import { NewYear } from '../pocztowka/rok/NewYear';
import { askedAt, useCity, useRoom } from './data';
import { copy } from './copy';
import { Top } from './Top';
import { TownPill } from './Town';
import './miasto.css';

const Floors = lazy(() => import('./Floors'));
const Quiet = lazy(() => import('./Quiet'));
const Ahead = lazy(() => import('../mapa/Ahead'));
/** The first screen has long been standing, ms. */
const RESTS = 1_600;

/** The light of the first floor below shines from under the first screen already; this one stands for the place in the middle. */
const SKY = 230;
const FIRST = SKY - 1;

export default function City(props: ScreenProps<'guest.city'>) {
  const { town } = useTown();
  // And it begins at the top, wherever one was in the last one.
  const shown = useRef(town.id);
  if (shown.current !== town.id) {
    shown.current = town.id;
    router.keepScroll(props.entryKey, 0);
  }
  // Another town is another screen: nothing of the one before may stay under its name.
  return <OfTown key={town.id} town={town} {...props} />;
}

/** The place in the middle, for coming back from it. */
const middle = new Map<string, string>();

function OfTown({ town, entryKey, active }: ScreenProps<'guest.city'> & { town: Town }) {
  const t = useT(copy);
  const f = useFormat();
  const { city, venues, district } = useCity(town, active);
  const box = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLElement>(null);
  const room = useRoom(probe);
  useScroll(entryKey, box);
  const problem = useProblem(venues.error);
  const [hue, setHue] = useState<Barwa | null>(FIRST);
  const [venue, setVenue] = useState<VenueCard | null>(null);
  useLight(entryKey, hue !== FIRST ? hue : (venue ?? (venues.status === 'error' || (venues.status === 'ready' && !city.venues.length) ? SKY : null)));

  const toTop = useCallback(() => box.current?.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }), []);
  useEffect(() => router.onReselect((tab) => tab === 'guest.city' && toTop()), [toTop]);
  const onVenue = useCallback((one: VenueCard) => {
    middle.set(town.id, one.id);
    setVenue(one);
  }, [town.id]);

  const old = venues.status === 'ready' && venues.old ? askedAt(venues.at) : null;
  const day = new Intl.DateTimeFormat(f.locale, { weekday: 'short', timeZone: town.timezone }).format(city.now).replace('.', '');
  const note = old ? t('asOf', { time: f.time(old) }) : [`${day}, ${f.time(new Date(city.now).toISOString())}`, district].filter(Boolean).join(' · ');
  const full = city.venues.length > 0;
  // The first screen praises, so a place that lives from alcohol is not in it. The list, the map and the search have it.
  const lead = useMemo(() => {
    const praised = city.venues.filter(({ alcohol }) => !alcohol);
    const shown = praised.length ? praised : city.venues;
    // And an open place shown in a photograph of itself goes before those with a picture that only gives the mood.
    const own = shown.filter(({ cover, open, sample }) => cover && open.open && !sample && cover.source?.kind !== 'mood');
    return { ...city, venues: [...own, ...shown.filter((one) => !own.includes(one))] };
  }, [city]);
  return (
    <div className="od">
      <Screen scroll scrollRef={box} className="od-screen">
        <Pietra onHue={setHue}>
          <Pietro hue={FIRST} full={false}>
            {venues.status === 'loading' || !room ? <Bones /> : venues.status === 'error' ? (
              venues.error.code === 'offline' ? <Offline onAgain={venues.refetch} /> : <Problem onAgain={venues.refetch}>{problem?.body}</Problem>
            ) : full ? (
              <Top city={lead} room={room} start={middle.get(town.id) ?? null} onVenue={onVenue} />
            ) : <Suspense fallback={<Wait rows={3} />}><Quiet city={city} /></Suspense>}
          </Pietro>
          {full && room ? <After><Floors city={city} room={room} venue={venue} box={box} onTop={toTop} /></After> : null}
        </Pietra>
      </Screen>
      <i ref={probe} className="od-probe" aria-hidden="true" />
      <Veil box={box} venue={venue} />
      <TownPill note={note} />
      {full && active ? <Later><Ahead /></Later> : null}
      <NewYear ready={full && active && room !== null} low={room?.low ?? 0} />
    </div>
  );
}

/** A strip of the light of the floor one is on, under the town, the search and the face: it repeats the sheets of `Pietra`. */
function Veil({ box, venue }: { box: RefObject<HTMLElement | null>; venue: VenueCard | null }) {
  const veil = useRef<HTMLDivElement>(null);
  const dye = useRef(venue);
  dye.current = venue;
  useEffect(() => {
    const [view, own, sky] = [box.current, veil.current, box.current?.querySelector('.pietra-sky')];
    if (!view || !own || !sky) return;
    const copy = () => {
      if (own.childElementCount !== sky.childElementCount) own.replaceChildren(...Array.from(sky.children, (sheet) => sheet.cloneNode(false)));
      const first = own.firstElementChild;
      if (first instanceof HTMLElement && dye.current) paint(first, dye.current);
      Array.from(sky.children, (sheet, i) => {
        const [from, to] = [sheet, own.children[i]];
        if (from instanceof HTMLElement && to instanceof HTMLElement) {
          to.style.transform = from.style.transform;
          to.style.visibility = from.style.visibility;
        }
      });
    };
    const scrolled = () => own.toggleAttribute('data-on', view.scrollTop > 6);
    const watch = new MutationObserver(copy);
    watch.observe(sky, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
    view.addEventListener('scroll', scrolled, { passive: true });
    copy();
    scrolled();
    return () => {
      watch.disconnect();
      view.removeEventListener('scroll', scrolled);
    };
  }, [box]);
  useEffect(() => {
    const first = veil.current?.firstElementChild;
    if (first instanceof HTMLElement && venue) paint(first, venue);
  }, [venue]);
  return <div ref={veil} className="od-veil" aria-hidden="true" />;
}

/** Nothing below the first screen is built before that has been painted. */
function After({ children }: { children: ReactNode }) {
  const [now, setNow] = useState(false);
  useEffect(() => {
    let timer = 0;
    const frame = requestAnimationFrame(() => (timer = window.setTimeout(() => setNow(true), 60)));
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, []);
  return now ? <Suspense fallback={<div className="od-below" />}>{children}</Suspense> : <div className="od-below" />;
}

function Later({ children }: { children: ReactNode }) {
  const [now, setNow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setNow(true), RESTS);
    return () => clearTimeout(timer);
  }, []);
  return now ? <Suspense fallback={null}>{children}</Suspense> : null;
}

/** The shape of the first screen while the data is on its way. */
const Bones = () => <div className="od-bones" aria-busy="true"><b /><b /><i /></div>;
