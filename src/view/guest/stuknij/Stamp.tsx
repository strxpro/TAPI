/** After a stand was touched: the answer, whatever it is. Nothing is celebrated before the server has said so. */
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useSession } from '../../api';
import { ApiError, isApiError, type TapResult } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Button, feel, Icon, Screen } from '../../kit';
import { router, sheets, useNav } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { noteBefore } from '../nagrody/seen';
import { copy } from './copy';
import { isRestored } from './fresh';
import { Party } from './Party';
import { Refusal } from './Refusal';
import { Night, Reading } from './Night';

/** The frame is seen reading at least this long: an answer without a question looks like a mistake. */
const READING = 420;

export default function Stamp({ params: { code }, entryKey, active }: ScreenProps<'guest.stamp'>) {
  const t = useT(copy);
  const me = useSession()?.me;
  const preview = useQuery('tap.preview', { code }, { staleMs: 0 });
  const tap = useMutation('tap.checkIn');
  const [won, setWon] = useState<TapResult | null>(null);
  /** The screen stands and the frame has read: the answer waits for that, never the other way round. */
  const [touched, setTouched] = useState(false);
  const still = useNav().transition === null;
  useEffect(() => {
    if (!still || touched) return;
    const id = setTimeout(() => setTouched(true), READING);
    return () => clearTimeout(id);
  }, [still, touched]);
  const party = won !== null && touched;
  const asked = useRef(false);

  const collect = async () => {
    asked.current = true;
    const done = await tap.run({ code });
    if (!done.ok) return done.error ? feel('odmowa') : undefined;
    if (me) noteBefore(me.id, done.value.balance - done.value.earned);
    setWon(done.value);
  };
  // Whoever touched the stand has already said what they want. An account is asked for with the points in sight.
  useEffect(() => {
    if (me && active && !asked.current && !isRestored(entryKey)) void collect();
  }, [me, active]);

  const again = async () => {
    const typed = await sheets.ask('type-code', {});
    if (typed) router.replace('guest.stamp', { code: typed.code, via: 'typed' });
  };
  const leave = () => void router.back();

  const venue = won?.venue ?? preview.data?.venue ?? null;
  const manual = me === null || (me !== undefined && isRestored(entryKey) && !asked.current);
  const error = tap.error ?? (manual && preview.status === 'error' ? preview.error : null);
  if (!won && error && !isApiError(error, 'not_signed_in')) {
    return <Refusal error={error} venue={venue} busy={tap.busy || preview.refreshing} onRetry={() => (tap.error ? void collect() : preview.refetch())} onType={() => void again()} onClose={leave} />;
  }
  if (!won && manual && preview.data && !tap.busy) {
    const { nextTapAt, points } = preview.data;
    if (nextTapAt) return <Refusal error={new ApiError('too_soon', { nextAt: nextTapAt })} venue={venue} busy={false} onRetry={() => void collect()} onType={() => void again()} onClose={leave} />;
    return <Waiting points={points} name={preview.data.venue.name} onCollect={() => void collect()} onClose={leave} />;
  }
  if (!party) return <div className="tap-full" role="status" aria-label={t('touching')}><Reading label={t('touching')} /></div>;
  return <Party result={won} />;
}

/** Opened from a link by somebody without an account: what waits here, before anything is asked. */
function Waiting({ points, name, onCollect, onClose }: { points: number; name: string; onCollect(): void; onClose(): void }) {
  const t = useT(copy);
  return (
    <Night>
      <Screen onClose={onClose}>
        <div className="tap-mid">
          <span className="tap-coin"><Icon name="star" size={42} weight={1.5} /></span>
          <h1 className="tap-plus">{`+${points}`}</h1>
          <p className="tap-where"><b>{name}</b>{t('waits')}</p>
        </div>
        <Button onPress={onCollect}>{t('collect')}</Button>
      </Screen>
    </Night>
  );
}
