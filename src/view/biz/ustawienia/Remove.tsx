/** Taking a venue out of TAPI: what goes with it, until when it can be stopped, its name in the owner's own hand, and a hold. */
import { useRef, useState, type CSSProperties } from 'react';
import { data, useMutation, useProblem, useQuery, venueToday } from '../../api';
import { useT } from '../../i18n/core';
import { feel, Hold, Nazwa, Okno, say, TextButton, Wait } from '../../kit';
import { HOLD_MS } from '../../motion';
import { BOOKING } from '../../config/business';
import { useVenueId } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { DANGER } from '../../guest/ustawienia/parts';
import { Pole, Written } from '../../guest/ustawienia/Pole';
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
  const { name, hidden, status, photos, kind } = venue.data;
  const lost = days.data.reduce((sum, day) => sum + day.pending + day.confirmed, 0);

  const go = async () => {
    if (!same(typed, name)) {
      feel('odmowa');
      setWrong(true);
      field.current?.querySelector('textarea')?.focus();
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
    <Pole hue={DANGER}>
      <Nazwa as="h1" max={58} lines={3}>{t('removeAsk', { name })}</Nazwa>
      <span className="bu-pin" aria-hidden="true" data-gone={remove.busy || undefined} style={{ '--hold': `${HOLD_MS}ms` } as CSSProperties}><Okno photo={photos[0] ?? null} kind={kind} hue={venue.data} size={104} /></span>
      <p>{t('lose')}</p>
      {lost ? <p className="bu-lost"><b>{lost} {t('bookingsLost', { count: lost })}</b><span>{t('guestsTold')}</span></p> : null}
      <div ref={field} className="bu-sign">
        <Written label={t('venueName')} name="confirm" autoComplete="off" autoCapitalize="words" enterKeyHint="done" example={name} max={120} value={typed} disabled={remove.busy} wrong={wrong ? t('wrongName', { name }) : undefined} onChange={(value) => { setTyped(value); setWrong(false); }} />
        <p role={wrong ? 'alert' : undefined}>{wrong ? t('wrongName', { name }) : t('writeName')}</p>
      </div>
      <Hold height={62} pad="0 20px" label={t('holdSay', { name })} busy={remove.busy} onDone={go}><span className="pole-hold">{t('holdNow')}</span></Hold>
      {problem ? <p role="alert">{problem.title}. {problem.body}</p> : <p className="bu-until">{t('undoUntil')}</p>}
      {!hidden && status === 'verified' ? (
        <div className="bu-hide">
          <p>{t('hideText')}</p>
          <TextButton disabled={hide.busy || remove.busy} onPress={() => void onlyHide()}>{t('justHide')}</TextButton>
        </div>
      ) : null}
    </Pole>
  );
}
