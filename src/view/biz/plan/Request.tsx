import { useRef, useState } from 'react';
import { data, isApiError, useMutation, useProblem, useQuery, useSession } from '../../api';
import type { InvoiceData } from '../../api/contract';
import { TEXT } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, feel, Field, Pair, Text, Word } from '../../kit';
import { useVenueId } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { goodNip, priceOf, priceWords } from './price';

type Key = keyof InvoiceData;

export default function Request({ params: { plan, period }, close }: SheetProps<'plan-request'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const venueId = useVenueId() ?? '';
  const state = useQuery('biz.plan.get', { venueId }, { enabled: venueId !== '' }).data;
  const me = useSession()?.me;
  const last = state?.request?.invoice;
  const [typed, setTyped] = useState<Partial<InvoiceData>>({});
  const [wrong, setWrong] = useState<Partial<Record<Key, string>>>({});
  const box = useRef<HTMLFormElement>(null);
  const invoice: InvoiceData = {
    company: typed.company ?? last?.company ?? '', nip: typed.nip ?? last?.nip ?? '', address: typed.address ?? last?.address ?? '', email: typed.email ?? last?.email ?? me?.email ?? '',
  };
  const send = useMutation('biz.plan.request');
  const problem = useProblem(send.error, data.serverNow());
  const price = state ? priceOf(plan, period, state.proMonthGrosze) : null;

  const put = (key: Key) => (value: string) => {
    setTyped({ ...typed, [key]: value });
    if (wrong[key]) setWrong({ ...wrong, [key]: undefined });
    if (send.error) send.reset();
  };
  const submit = async () => {
    if (send.busy) return;
    const found: Partial<Record<Key, string>> = {};
    for (const key of ['company', 'nip', 'address', 'email'] as const) if (!invoice[key].trim()) found[key] = t('need');
    if (!found.nip && !goodNip(invoice.nip)) found.nip = t('nipWrong');
    if (!found.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(invoice.email.trim())) found.email = t('mailWrong');
    setWrong(found);
    const first = Object.keys(found)[0];
    if (first) return box.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
    const done = await send.run({ venueId, plan, period, invoice });
    if (done.ok) {
      feel('zgoda');
      close(true);
    } else if (isApiError(done.error, 'conflict')) {
      // One is waiting already: the screen under this sheet shows it.
      await data.refetch('biz.plan.get', { venueId });
    }
  };
  const errorOf = (key: Key) => wrong[key] ?? problem?.fields[`invoice.${key}`];
  const field = (key: Key) => ({ name: key, value: invoice[key], onChange: put(key), error: errorOf(key), disabled: send.busy });

  return (
    <form ref={box} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 'var(--gap)' }} onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <Block tone={plan === 'vip' ? 'open' : 'number'} height={190} pad="18px 20px 16px">
        <Word heading={2} lines={1} style={{ margin: '0 60px 10px 0' }}>{plan.toUpperCase()}</Word>
        <Pair><span>{price === null ? '' : priceWords(t, f, price, period)}</span></Pair>
      </Block>
      <Text kind="small" style={{ padding: '8px 16px 10px' }}>{words.legal.cardsOff}</Text>
      <Field label={t('company')} autoComplete="organization" maxLength={TEXT.address} {...field('company')} />
      <Field label={t('nip')} inputMode="numeric" autoComplete="off" maxLength={16} {...field('nip')} />
      <Field label={t('address')} autoComplete="street-address" maxLength={TEXT.address} {...field('address')} />
      <Field label={t('email')} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" maxLength={200} {...field('email')} />
      {problem && !Object.keys(problem.fields).length ? <div role="alert" style={{ padding: '6px 16px' }}><Text kind="small">{problem.title}. {problem.body}</Text></div> : null}
      <Button tone="yes" busy={send.busy} onPress={() => void submit()}>{t('send')}</Button>
      <button type="submit" hidden />
    </form>
  );
}
