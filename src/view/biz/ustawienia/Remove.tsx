import { useRef, useState } from 'react';
import { data, useMutation, useProblem, useQuery, venueToday } from '../../api';
import { useT } from '../../i18n/core';
import { Block, feel, Field, Hold, say, Text, TextButton, Wait, Word } from '../../kit';
import { BOOKING } from '../../config/business';
import { useVenueId } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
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
  const [tries, setTries] = useState(0);
  const field = useRef<HTMLDivElement>(null);
  const remove = useMutation('biz.venues.remove');
  const hide = useMutation('biz.venue.update');
  const problem = useProblem(remove.error ?? hide.error, data.serverNow());
  if (venue.status === 'error') return <Trouble error={venue.error} height={360} onAgain={venue.refetch} />;
  if (days.status === 'error') return <Trouble error={days.error} height={360} onAgain={days.refetch} />;
  if (!venue.data || !days.data) return <Wait blocks={[1.6, 0.5, 0.8]} height={440} />;
  const { name, hidden, status } = venue.data;
  const lost = days.data.reduce((sum, day) => sum + day.pending + day.confirmed, 0);

  const go = async () => {
    if (!same(typed, name)) {
      feel('odmowa');
      setWrong(true);
      setTries(tries + 1);
      field.current?.querySelector('input')?.focus();
      return;
    }
    const done = await remove.run({ venueId, confirmName: typed.trim() });
    if (!done.ok) return;
    // The settings under this sheet notice that the venue is gone and step out of it.
    say(t('removed', { name }));
    close(true);
  };
  const onlyHide = async () => {
    const done = await hide.run({ venueId, patch: { hidden: true } });
    if (!done.ok) return;
    feel('zgoda');
    say(t('nowHidden'));
    close();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--gap)' }}>
      <Block tone="no" height={lost ? 270 : 220} pad="18px 20px 18px">
        {lost ? (
          <>
            <Word heading={2} valign="middle" lines={1} label={`${lost} ${t('bookingsLost', { count: lost })}`} style={{ marginRight: 60 }}>{String(lost)}</Word>
            <Text style={{ margin: '8px 0 10px' }}>{t('bookingsLost', { count: lost })}</Text>
            <Text kind="small">{t('guestsTold')} {t('lose')}</Text>
          </>
        ) : (
          <>
            <Word heading={2} valign="middle" lines={2} style={{ marginRight: 60 }}>{t('removeTitle')}</Word>
            <Text kind="small" style={{ marginTop: 10 }}>{t('lose')}</Text>
          </>
        )}
      </Block>
      <Text style={{ padding: '8px 18px 6px' }}>{t('type', { name })}</Text>
      <div ref={field}>
        <Field label={t('venueName')} name="confirm" autoComplete="off" autoCapitalize="words" maxLength={120} value={typed} disabled={remove.busy} error={wrong ? t('wrongName', { name }) : undefined} onChange={(value) => { setTyped(value); setWrong(false); }} />
      </div>
      {/* A filled block empties when its work ends; a wrong name starts none, so it comes back as a new one. */}
      <Hold key={tries} tone="no" height={124} pad="16px 22px 16px"  label={t('holdSay', { name })} busy={remove.busy} onDone={() => void go()}>
        <Word valign="middle" lines={1}>{t('delete')}</Word>
        <Text kind="small" style={{ marginTop: 8 }}>{t('hold')}</Text>
      </Hold>
      {problem ? <div role="alert" style={{ padding: '6px 16px' }}><Text kind="small">{problem.title}. {problem.body}</Text></div> : null}
      {!hidden && status === 'verified' ? <div className="k-text k-small" style={{ textAlign: 'center' }}><TextButton disabled={hide.busy} onPress={() => void onlyHide()}>{t('justHide')}</TextButton></div> : null}
    </div>
  );
}
