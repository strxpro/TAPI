import { useRef, useState } from 'react';
import { data, useMutation, useProblem, useQuery, venueToday } from '../../api';
import { useT } from '../../i18n/core';
import { feel, Field, Hold, say, SheetHead, TextButton, Wait } from '../../kit';
import { BOOKING } from '../../config/business';
import { useVenueId } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import '../lokal/common.css';
import './ustawienia.css';
import { Trouble } from '../wyniki/Trouble';
import { copy } from './copy';

const same = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pl') === b.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pl');

export default function Remove({ close }: SheetProps<'venue-remove'>) {
  const t = useT(copy);
  const venueId = useVenueId() ?? '';
  const venue = useQuery('biz.venue.get', { venueId }, { enabled: venueId !== '' });
  const from = venueToday(data.serverNow(), venue.data?.timezone);
  const to = new Date(Date.parse(from) + (BOOKING.daysAhead + 1) * 86_400_000).toISOString().slice(0, 10);
  const days = useQuery('biz.bookings.days', { venueId, from, to }, { enabled: venue.data !== undefined });
  const [typed, setTyped] = useState('');
  const [wrong, setWrong] = useState(false);
  const field = useRef<HTMLDivElement>(null);
  const remove = useMutation('biz.venues.remove');
  const hide = useMutation('biz.venue.update');
  const problem = useProblem(remove.error ?? hide.error, data.serverNow());
  if (venue.status === 'error') return <Trouble error={venue.error} onAgain={venue.refetch} />;
  if (days.status === 'error') return <Trouble error={days.error} onAgain={days.refetch} />;
  if (!venue.data || !days.data) return <Wait blocks={[1.6, 0.6, 0.6]} />;
  const { name, hidden, status } = venue.data;
  const lost = days.data.reduce((sum, day) => sum + day.pending + day.confirmed, 0);

  const go = async () => {
    if (!same(typed, name)) {
      feel('odmowa');
      setWrong(true);
      field.current?.querySelector('input')?.focus();
      return false;
    }
    const done = await remove.run({ venueId, confirmName: typed.trim() });
    if (!done.ok) return false;
    // The settings under this sheet notice that the venue is gone and step out of it.
    say(t('removed', { name }));
    close(true);
    return true;
  };
  const onlyHide = async () => {
    const done = await hide.run({ venueId, patch: { hidden: true } });
    if (!done.ok) return;
    feel('zgoda');
    say(t('nowHidden'));
    close();
  };

  return (
    <div className="b-form">
      <SheetHead eyebrow={name} title={t('removeTitle')} sub={t('lose')} />
      {lost ? <div className="bu-lost" aria-label={`${lost} ${t('bookingsLost', { count: lost })}`} role="group"><b>{lost}</b><p>{t('bookingsLost', { count: lost })}</p><small>{t('guestsTold')}</small></div> : null}
      <div ref={field} className="b-hug">
        <p className="b-hint">{t('type', { name })}</p>
        <Field label={t('venueName')} name="confirm" autoComplete="off" autoCapitalize="words" maxLength={120} value={typed} disabled={remove.busy} error={wrong ? t('wrongName', { name }) : undefined} onChange={(value) => { setTyped(value); setWrong(false); }} />
      </div>
      <div className="b-hug">
        <Hold tone="card" height={58} pad="0 20px" label={t('holdSay', { name })} busy={remove.busy} onDone={go}><span className="b-hold">{t('delete')}</span></Hold>
        <p className="b-hint b-mid">{t('hold')}</p>
      </div>
      {problem ? <p className="b-wrong" role="alert">{problem.title}. {problem.body}</p> : null}
      {!hidden && status === 'verified' ? <div className="b-center"><TextButton disabled={hide.busy} onPress={() => void onlyHide()}>{t('justHide')}</TextButton></div> : null}
    </div>
  );
}
