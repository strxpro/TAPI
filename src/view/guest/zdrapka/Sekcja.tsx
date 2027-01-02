/**
 * „Odbierz swoje nagrody” on „Odkrywaj”: the heading, the card of the day, what comes tomorrow and the door to the shop.
 *
 *   const Niespodzianka = lazy(() => import('../zdrapka/Sekcja'));
 *   <Pietro hue={37} full={false}><Suspense fallback={<i style={{ height: 440 }} />}><Niespodzianka active={active} /></Suspense></Pietro>
 */
import { useEffect, useRef, useState } from 'react';
import { useT } from '../../i18n/core';
import { Naglowek } from '../../kit';
import { copy } from './copy';
import { useDaily } from './daily';
import { DoSklepu, Pod } from './parts';
import { useShake } from './shake';
import { Zdrapka, type ZdrapkaHandle } from './Zdrapka';

/** Width of the card, px. */
const CARD = 212;

export default function Niespodzianka({ active }: { active: boolean }) {
  const t = useT(copy);
  const daily = useDaily(active);
  const card = useRef<ZdrapkaHandle>(null);
  const place = useRef<HTMLDivElement>(null);
  const live = useOnGlass(place, active);
  const { works, ask } = useShake(live && daily.status === 'ready' && !daily.shown, (force) => card.current?.shake(force));
  return (
    <div className="zd-section">
      <Naglowek>{t('title')}</Naglowek>
      <div ref={place} className="zd-place">
        {daily.status === 'ready' ? <Zdrapka ref={card} daily={daily} size={CARD} live={live} scrolls /> : <span className="zd-empty" style={{ width: CARD }} />}
      </div>
      <Pod daily={daily} shakes={works} ask={ask} onReveal={() => card.current?.open()} />
      <DoSklepu active={active} />
    </div>
  );
}

/** At least a third of it can be seen. */
function useOnGlass(place: React.RefObject<HTMLElement | null>, active: boolean): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = place.current;
    if (!active || !el) return setSeen(false);
    const eye = new IntersectionObserver(([one]) => setSeen(Boolean(one?.isIntersecting)), { threshold: 0.3 });
    eye.observe(el);
    return () => eye.disconnect();
  }, [active, place]);
  return active && seen;
}
