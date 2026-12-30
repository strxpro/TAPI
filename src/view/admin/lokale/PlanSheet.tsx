import { useState } from 'react';
import { data, isApiError, toUtc, toVenueTime, useMutation, useProblem, useQuery, venueToday } from '../../api';
import type { AdminVenue, PlanId } from '../../api/contract';
import { PRICES } from '../../config/business';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, Choice, Field, say, Wait, Word } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { Refused, Trouble } from '../ludzie/shared';
import { copy } from './copy';

type Span = 'month' | 'quarter' | 'year';
const MONTHS: Record<Span, number> = { month: 1, quarter: 3, year: 12 };

/** The same day some months on, or the last day of a shorter month. */
function after(date: string, months: number): string {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

export default function PlanSheet({ params: { venueId }, close }: SheetProps<'admin-plan'>) {
  const query = useQuery('admin.venues.get', { venueId });
  if (query.status === 'loading') return <Wait blocks={[1, 1]} height={300} />;
  if (query.status === 'error' || !query.data) return <Trouble error={query.error} onAgain={query.refetch} height={300} />;
  return <Form of={query.data} close={close} />;
}

function Form({ of: { venue, plan: now }, close }: { of: AdminVenue; close(): void }) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  const save = useMutation('admin.venues.setPlan');
  const today = venueToday(data.serverNow());
  // A paid period goes on from where it ends; a trial and nothing start today.
  const from = now.by === 'paid' && now.until && Date.parse(now.until) > data.serverNow() ? toVenueTime(now.until).date : today;
  const usual = (plan: PlanId) => (plan === 'pro' ? now.proMonthGrosze : plan === 'vip' ? PRICES.vip.month : 0);
  const [plan, setPlan] = useState<PlanId>(now.plan === 'base' ? 'pro' : now.plan);
  const [span, setSpan] = useState<Span | null>('month');
  const [until, setUntil] = useState(after(from, 1));
  const [price, setPrice] = useState(String(usual(now.plan === 'base' ? 'pro' : now.plan) / 100));
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const problem = useProblem(save.error);
  const refused = isApiError(save.error, 'invalid') ? (problem?.fields ?? {}) : {};
  const zloty = /^\d{1,5}([.,]\d{1,2})?$/.test(price.trim()) ? Math.round(Number(price.trim().replace(',', '.')) * 100) : null;
  const paid = plan !== 'base';
  const past = paid && until !== '' && until < today;
  const send = async () => {
    setTried(true);
    if (paid && (!until || past || zloty === null)) return;
    const done = await save.run({ venueId: venue.id, plan, until: paid ? toUtc(until, '23:59') : null, monthGrosze: paid ? (zloty ?? 0) : 0, note: note.trim() });
    if (!done.ok) return;
    say(t('didSet', { plan: words.plan[plan].name }));
    close();
  };
  return (
    <>
      <Block tone="block" height={104} pad="20px 82px 16px 22px"><Word heading={2} maxSize={64}>{venue.name}</Word></Block>
      <Choice<PlanId> label={t('plan')} value={plan} height={118} activeTone="lime" onChange={(next) => { setPlan(next); setPrice(String(usual(next) / 100)); }}
        options={(['base', 'pro', 'vip'] as const).map((id) => ({ id, name: words.plan[id].name }))} />
      {paid ? (
        <>
          <Choice<Span> label={t('howLong')} value={span} height={64} letters="text" onChange={(next) => { setSpan(next); setUntil(after(from, MONTHS[next])); }}
            options={(['month', 'quarter', 'year'] as const).map((id) => ({ id, name: t(id) }))} />
          <Field label={t('toDay')} type="date" value={until} min={today} onChange={(next) => { setUntil(next); setSpan(null); }}
            error={past ? words.fields.in_past : tried && !until ? t('whichDay') : refused.until} />
          <Field label={t('price')} inputMode="decimal" value={price} onChange={setPrice} hint={zloty === 0 ? t('gift') : undefined} error={tried && zloty === null ? t('whichPrice') : refused.monthGrosze} />
        </>
      ) : null}
      <Field label={t('note')} hint={t('noteHint')} value={note} onChange={setNote} maxLength={300} error={refused.note} />
      <Refused error={save.error} />
      <Button busy={save.busy} onPress={() => void send()}>{t('set', { plan: words.plan[plan].name })}</Button>
    </>
  );
}
