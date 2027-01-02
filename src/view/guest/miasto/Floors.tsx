/**
 * Everything under the first screen, one floor after another: the stories, the surprise of the day, what one feels like, five cards
 * for today, the plan and the hours. A floor has its colour and its height from the start, and its inside only when somebody comes near.
 */
import { lazy, memo, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { feel, Icon, Pietro } from '../../kit';
import { useT } from '../../i18n/core';
import { router } from '../../shell/app';
import type { City, Room } from './data';
import { Drum } from './Drum';
import { PlanDoor } from './PlanDoor';
import { Rings, Voices } from './Rings';
import { Today } from './Today';
import { words } from './words';

const Niespodzianka = lazy(() => import('../zdrapka/Sekcja'));

/** So far under the screen a floor is made ready: a throw of a thumb does not outrun it. */
const NEAR = '900px 0px';

export default function Floors({ city, room }: { city: City; room: Room }) {
  return (
    <>
      <Rings city={city} room={room} hue={92} />
      <Pietro hue={37} full={false} id="prizes">
        <Suspense fallback={<div style={{ height: 440 }} />}><Niespodzianka active={city.active} /></Suspense>
      </Pietro>
      <When height={560}><Drum city={city} room={room} /></When>
      <When height={540}><Today city={city} room={room} hue={232} edge="tilt" /></When>
      <When height={300}>
        <Voices city={city} hue={60} />
        <PlanDoor city={city} room={room} hue={92} />
        <More />
      </When>
    </>
  );
}

/** Once near, always there: what has been built is not built again on the way back. */
function When({ height, children }: { height: number; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!el.current) return;
    const watch = new IntersectionObserver(([entry]) => entry?.isIntersecting && setNear(true), { root: el.current.closest('.k-view'), rootMargin: NEAR });
    watch.observe(el.current);
    return () => watch.disconnect();
  }, []);
  return near ? children : <div ref={el} style={{ height }} />;
}

/** The wheel of the day is heavy and seldom asked for, so it waits behind its question. */
const More = memo(function More() {
  const t = useT(words);
  return (
    <div className="od-more">
      <button type="button" className="od-line" data-press="" onClick={() => { feel('rosnie'); router.push('guest.hours', {}); }}><Icon name="clock" size={20} /><span>{t('openAtWhat')}</span><Icon name="next" size={16} weight={2.6} /></button>
    </div>
  );
});
