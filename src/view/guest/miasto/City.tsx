/**
 * „Odkrywaj”: the town at the top, then what goes on today and the places in their frames, then a few floors with one thing each
 * (Floors.tsx). The first screen is built at once, every floor when somebody comes near it.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useProblem, useTown } from '../../api';
import type { Town } from '../../api/contract';
import { Offline, Pietra, Pietro, Problem, Screen, Wait } from '../../kit';
import { useFormat, useT } from '../../i18n/core';
import { calm } from '../../motion';
import { router, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import type { Barwa } from '../../theme';
import { NewYear } from '../pocztowka/rok/NewYear';
import { askedAt, useCity, useRoom } from './data';
import { copy } from './copy';
import { leadOf, type Slide } from './slides';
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

/** What stands in the middle, for coming back to it. */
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
  const [slide, setSlide] = useState<Slide | null>(null);
  useLight(entryKey, hue !== FIRST ? hue : (slide?.hue ?? (venues.status === 'error' || (venues.status === 'ready' && !city.venues.length) ? SKY : null)));

  const toTop = useCallback(() => box.current?.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }), []);
  useEffect(() => router.onReselect((tab) => tab === 'guest.city' && toTop()), [toTop]);
  const onSlide = useCallback((one: Slide) => {
    middle.set(town.id, one.id);
    setSlide(one);
  }, [town.id]);

  const old = venues.status === 'ready' && venues.old ? askedAt(venues.at) : null;
  const day = new Intl.DateTimeFormat(f.locale, { weekday: 'short', timeZone: town.timezone }).format(city.now).replace('.', '');
  const note = old ? t('asOf', { time: f.time(old) }) : [`${day}, ${f.time(new Date(city.now).toISOString())}`, district].filter(Boolean).join(' · ');
  const full = city.venues.length > 0;
  const slides = useMemo(() => leadOf(city), [city]);
  return (
    <div className="od">
      <Screen scroll scrollRef={box} className="od-screen">
        <Pietra onHue={setHue} veil={slide?.hue ?? true}>
          <Pietro hue={FIRST} full={false}>
            {venues.status === 'loading' || !room || !city.eventsKnown ? <Bones /> : venues.status === 'error' ? (
              venues.error.code === 'offline' ? <Offline onAgain={venues.refetch} /> : <Problem onAgain={venues.refetch}>{problem?.body}</Problem>
            ) : full ? (
              <Top city={city} slides={slides} room={room} start={middle.get(town.id) ?? null} onSlide={onSlide} />
            ) : <Suspense fallback={<Wait rows={3} />}><Quiet city={city} /></Suspense>}
          </Pietro>
          {full && room ? <After><Floors city={city} room={room} /></After> : null}
        </Pietra>
      </Screen>
      <i ref={probe} className="od-probe" aria-hidden="true" />
      <TownPill note={note} />
      {full && active ? <Later><Ahead /></Later> : null}
      <NewYear ready={full && active && room !== null} low={room?.low ?? 0} />
    </div>
  );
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
