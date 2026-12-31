/** After a stand was touched: the answer, whatever it is. Nothing is celebrated before the server has said so. */
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useSession } from '../../api';
import { ApiError, isApiError, type TapResult, type VenueCard } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Button, feel, Okno, PodpisLokalu, ZnakLokalu } from '../../kit';
import { router, sheets, useNav } from '../../shell/app';
import { useLight } from '../../shell/light';
import { Mark } from '../../shell/Logo';
import type { ScreenProps } from '../../shell/routes';
import { PinDots } from '../nagrody/PinDots';
import { noteBefore } from '../nagrody/seen';
import { copy } from './copy';
import { isRestored } from './fresh';
import { Party } from './Party';
import { Refusal } from './Refusal';
import { Black, SCAN_HUE, sizes, Stage } from './Stage';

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
  useLight(entryKey, venue ?? SCAN_HUE);
  /** The colour of the place has already run over the screen while the stand was being read. */
  const coloured = useRef(false);
  useEffect(() => {
    if (venue) coloured.current = true;
  }, [venue]);
  const was = coloured.current ? undefined : SCAN_HUE;

  const manual = me === null || (me !== undefined && isRestored(entryKey) && !asked.current);
  const error = tap.error ?? (manual && preview.status === 'error' ? preview.error : null);
  const refusal = { venue, busy: tap.busy || preview.refreshing, onType: () => void again(), onClose: leave };
  if (!won && error && !isApiError(error, 'not_signed_in')) {
    return <Refusal {...refusal} error={error} onRetry={() => (tap.error ? void collect() : preview.refetch())} />;
  }
  if (!won && manual && preview.data && !tap.busy) {
    const { nextTapAt, points } = preview.data;
    if (nextTapAt) return <Refusal {...refusal} error={new ApiError('too_soon', { nextAt: nextTapAt })} onRetry={() => void collect()} />;
    return <Waiting points={points} venue={preview.data.venue} onCollect={() => void collect()} onClose={leave} />;
  }
  if (!party) return <Reading venue={venue} onClose={leave} />;
  return <Party result={won} {...(was !== undefined && { was })} />;
}

/** The stand is being asked: dots run round the pin, and as soon as it says whose it is, the colour of the place runs out of it. */
function Reading({ venue, onClose }: { venue: VenueCard | null; onClose(): void }) {
  const t = useT(copy);
  const [{ pin }] = useState(sizes);
  return (
    <Stage hue={venue ?? SCAN_HUE} was={SCAN_HUE} head={venue ? <PodpisLokalu venue={venue} size={44} /> : null} onClose={onClose}>
      <div className="sk-reading" role="status" aria-label={t('touching')}>
        <PinDots size={pin} part={0} busy>
          <Black size={pin}>{venue ? <ZnakLokalu key="venue" venue={venue} size={Math.min(96, pin * 0.46)} className="sk-sign" /> : <Mark size={pin * 0.4} />}</Black>
        </PinDots>
        <p className="sk-touching" aria-hidden="true">{t('touching')}</p>
      </div>
    </Stage>
  );
}

/** Opened from a link by somebody without an account: what waits here, before anything is asked. */
function Waiting({ points, venue, onCollect, onClose }: { points: number; venue: VenueCard; onCollect(): void; onClose(): void }) {
  const t = useT(copy);
  const [{ pin, big }] = useState(sizes);
  return (
    <Stage hue={venue} head={<PodpisLokalu venue={venue} size={44} />} onClose={onClose} sheet={<Button onPress={onCollect}>{t('collect')}</Button>}>
      <PinDots size={pin} part={0}><Okno size={pin} cut={null} photo={venue.cover} kind={venue.kind} hue={venue} /></PinDots>
      <h1 className="sk-plus" style={{ fontSize: big }}>{`+${points}`}</h1>
      <p className="sk-lead">{t('waits')}</p>
    </Stage>
  );
}
