/** „Niespodzianka dnia” on the whole screen: the same card, as big as the phone allows. Here any scratch is a scratch. */
import { useCallback, useRef, useState } from 'react';
import { useQuery, useSession } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Count, Problem, Screen, Wait } from '../../kit';
import { router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { copy } from './copy';
import { useDaily } from './daily';
import { DoSklepu, Pod } from './parts';
import { useShake } from './shake';
import { Zdrapka, type ZdrapkaHandle } from './Zdrapka';

/** What stands above and under the card, px. */
const AROUND = 390;

export default function Ekran({ active }: ScreenProps<'guest.surprise'>) {
  const t = useT(copy);
  const f = useFormat();
  const daily = useDaily(active);
  const card = useRef<ZdrapkaHandle>(null);
  const session = useSession();
  const balance = useQuery('points.get', {}, { enabled: active && Boolean(session?.me?.termsAccepted && !session.me.blocked) }).data?.balance;
  // The server counts the points at the first touch. Here they count when they have flown over, so nothing is given away.
  const [landed, setLanded] = useState(false);
  const before = useRef(balance);
  if (!daily.touched || landed) before.current = balance;
  const onHome = useCallback(() => setLanded(true), []);
  const { works, ask } = useShake(active && daily.status === 'ready' && !daily.shown, (force) => card.current?.shake(force));
  const size = Math.round(Math.max(190, Math.min(innerWidth - 48, 350, innerHeight - AROUND)));
  return (
    <div className="zd-screen" {...barwa(37)}>
      <Screen ground="full" onClose={() => router.back()} right={before.current === undefined ? null : <b className="zd-balance" data-punkty="" aria-label={t('have', { points: f.points(before.current) })}><Count value={before.current} format={f.points} land="szept" /></b>}>
        <h1 className="naglowek" data-long="">{t('name')}</h1>
        {daily.status === 'loading' ? <Wait rows={3} /> : daily.status === 'error' ? <Problem onAgain={daily.again} /> : (
          <>
            <div className="zd-place"><Zdrapka ref={card} daily={daily} size={size} live={active} scrolls={false} onHome={onHome} /></div>
            <Pod daily={daily} shakes={works} ask={ask} onReveal={() => card.current?.open()} />
          </>
        )}
        <DoSklepu active={active} />
      </Screen>
    </div>
  );
}
