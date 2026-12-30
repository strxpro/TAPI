/** After a stand was touched: the answer, whatever it is. Nothing is celebrated before the server has said so. */
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useSession } from '../../api';
import { ApiError, isApiError, type TapResult } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Block, Button, feel, Pair, Screen, Stack, toneFor, Word } from '../../kit';
import { router, sheets, useNav } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { noteBefore } from '../nagrody/seen';
import { copy } from './copy';
import { isRestored } from './fresh';
import { Party } from './Party';
import { Refusal } from './Refusal';
import { Scene } from './Scene';

/** Shorter than this nobody notices the wait. */
const PATIENCE = 500;

export default function Stamp({ params: { code }, entryKey, active }: ScreenProps<'guest.stamp'>) {
  const t = useT(copy);
  const me = useSession()?.me;
  const preview = useQuery('tap.preview', { code }, { staleMs: 0 });
  const tap = useMutation('tap.checkIn');
  const [won, setWon] = useState<TapResult | null>(null);
  const [covered, setCovered] = useState(false);
  /** The phone has reached the stand: the answer waits for that, never the other way round. */
  const [touched, setTouched] = useState(false);
  const flying = useNav().transition !== null;
  const [arrived] = useState(flying);
  /** The last screen fades with its phone where it was; ours starts from the same place once it is seen. */
  const [near, setNear] = useState(!arrived);
  useEffect(() => {
    if (near) return;
    const id = setTimeout(() => setNear(true), 130);
    return () => clearTimeout(id);
  }, [near]);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!touched || won) return;
    const id = setTimeout(() => setSlow(true), PATIENCE);
    return () => clearTimeout(id);
  }, [touched, won]);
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
  /** With the answer in hand the impact itself is felt; without it at least the contact. */
  const touch = () => {
    if (!won) feel('klocek');
    setTouched(true);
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
    return <Waiting points={points} name={preview.data.venue.name} venueId={preview.data.venue.id} label={t('waits')} onCollect={() => void collect()} onClose={leave} />;
  }
  return (
    <>
      {party && covered ? null : (
        <div className="tap-full" data-tone="action" role="status" aria-label={won ? undefined : t('touching')}>
          <Scene near={near} waiting={arrived} hit={party ? 1 : 0} busy={slow && !won ? t('touching') : undefined} onTouch={touch} stand={0.36} peek={0.2} />
        </div>
      )}
      {party ? <Party result={won} onCovered={() => setCovered(true)} /> : null}
    </>
  );
}

function Waiting({ points, name, venueId, label, onCollect, onClose }: { points: number; name: string; venueId: string; label: string; onCollect(): void; onClose(): void }) {
  const t = useT(copy);
  const f = useFormat();
  return (
    <Screen left={name} onClose={onClose} tone="action">
      <Stack>
        <Block tone={toneFor(venueId)} grow={3} pad="22px 20px 18px" onPress={onCollect} label={`${name}. ${label}: ${f.points(points)}. ${t('collect')}`}>
          <Word heading={1} valign="middle" align="middle">{`+${points}`}</Word>
          <Pair><span>{label}</span></Pair>
        </Block>
        <Button tone="flip" onPress={onCollect} grow={0.62}>{t('collect')}</Button>
      </Stack>
    </Screen>
  );
}
