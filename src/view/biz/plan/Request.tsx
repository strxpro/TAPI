import { data, isApiError, useMutation, useQuery } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, SheetHead } from '../../kit';
import { useVenueId } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import '../lokal/common.css';
import { copy } from './copy';
import { InvoiceFields } from './Fields';
import { priceOf, priceWords } from './price';
import { useInvoice } from './useInvoice';
import './plan.css';

export default function Request({ params: { plan, period }, close }: SheetProps<'plan-request'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const venueId = useVenueId() ?? '';
  const state = useQuery('biz.plan.get', { venueId }, { enabled: venueId !== '' }).data;
  const send = useMutation('biz.plan.request');
  const form = useInvoice(venueId, send.error, send.busy, () => send.error && send.reset());
  const { problem } = form;
  const price = state ? priceOf(plan, period, state.proMonthGrosze) : null;
  const submit = async () => {
    if (send.busy) return;
    const invoice = form.check();
    if (!invoice) return;
    const done = await send.run({ venueId, plan, period, invoice });
    if (done.ok) {
      feel('zgoda');
      close(true);
    } else if (isApiError(done.error, 'conflict')) {
      // One is waiting already: the screen under this sheet shows it.
      await data.refetch('biz.plan.get', { venueId });
    }
  };
  return (
    <form ref={form.box} noValidate className="bp-form" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <SheetHead title={price === null ? plan.toUpperCase() : `${plan.toUpperCase()}, ${priceWords(t, f, price, period)}`} sub={words.legal.cardsOff} />
      <InvoiceFields field={form.field} />
      {problem && !Object.keys(problem.fields).length ? <p className="b-wrong" role="alert">{problem.title}. {problem.body}</p> : null}
      <Button busy={send.busy} onPress={() => void submit()}>{t('send')}</Button>
      <button type="submit" hidden />
    </form>
  );
}
