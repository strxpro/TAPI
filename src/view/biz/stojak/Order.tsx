import { useRef, useState } from 'react';
import { data, isApiError, useMutation, useProblem, useQuery } from '../../api';
import type { Address, StandDesign } from '../../api/contract';
import { findAlcohol, PRICES, TEXT } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, Choice, Count, feel, Field, Pair, Text } from '../../kit';
import { useVenueId } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';

type Key = keyof Address;
const KEYS = ['name', 'street', 'postCode', 'city', 'phone'] as const satisfies readonly Key[];

/** "ul. Józefa 98, 31-056 Kraków" → its parts. What cannot be read stays empty and is typed by hand. */
function partsOf(address: string): Pick<Address, 'street' | 'postCode' | 'city'> {
  const [, before = '', postCode = '', city = ''] = /^(.*?)[,\s]*(\d{2}-\d{3})\s*(.*)$/.exec(address) ?? [];
  if (postCode) return { street: before, postCode, city };
  const [street = '', town = ''] = address.split(/,\s*/);
  return { street, postCode: '', city: town };
}

export default function Order({ params, close }: SheetProps<'stand-order'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const venueId = useVenueId() ?? '';
  const venue = useQuery('biz.venue.get', { venueId }, { enabled: venueId !== '' }).data;
  const [color, setColor] = useState<StandDesign['color']>(params.color);
  const [quantity, setQuantity] = useState<'1' | '3'>('1');
  const [delivery, setDelivery] = useState<'courier' | 'handover'>('courier');
  const [caption, setCaption] = useState('');
  const [typed, setTyped] = useState<Partial<Address>>({});
  const [wrong, setWrong] = useState<Partial<Record<Key | 'caption', string>>>({});
  const box = useRef<HTMLFormElement>(null);
  const order = useMutation('biz.stands.order');
  const problem = useProblem(order.error, data.serverNow());

  const address: Address = { name: '', street: '', postCode: '', city: '', phone: '', ...(venue && { name: venue.name, phone: venue.phone ?? '', ...partsOf(venue.address) }), ...typed };
  const items = quantity === '3' ? PRICES.stand.three : PRICES.stand.one;
  const touch = () => order.error && order.reset();

  const submit = async () => {
    if (order.busy) return;
    const found: typeof wrong = {};
    const [drink] = findAlcohol(caption);
    if (drink) found.caption = words.errors.alcohol.title;
    for (const key of KEYS) if (!address[key].trim()) found[key] = t('need');
    if (!found.postCode && !/^\d{2}-\d{3}$/.test(address.postCode.trim())) found.postCode = t('postWrong');
    setWrong(found);
    const first = (['caption', ...KEYS] as const).find((key) => found[key]);
    if (first) return box.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
    const done = await order.run({ venueId, quantity: quantity === '3' ? 3 : 1, design: { color, caption: caption.trim() }, delivery, address });
    if (done.ok) {
      feel('zgoda');
      close(true);
    } else if (isApiError(done.error, 'limit')) {
      await data.refetch('biz.stands.list', { venueId });
    }
  };
  const field = (key: Key) => ({
    name: key,
    value: address[key],
    disabled: order.busy,
    error: wrong[key] ?? problem?.fields[`address.${key}`],
    onChange: (value: string) => {
      touch();
      setTyped({ ...typed, [key]: value });
      if (wrong[key]) setWrong({ ...wrong, [key]: undefined });
    },
  });

  return (
    <form ref={box} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 'var(--gap)' }} onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <Block tone="number" height={210} pad="18px 20px 16px">
        <div style={{ flex: 1, display: 'flex', marginRight: 60 }}>
          <Count value={items + PRICES.stand[delivery]} format={(sum) => f.money(Math.round(sum / 100) * 100)} heading={2} valign="middle" label={t('sum', { price: f.money(items + PRICES.stand[delivery]) })} />
        </div>
        <Text kind="small" style={{ marginTop: 10 }}>{t('invoice')}</Text>
      </Block>
      <Choice label={t('quantity')} value={quantity} onChange={setQuantity} height={70} options={[{ id: '1', name: t('one') }, { id: '3', name: t('three') }]} />
      <Choice label={t('color')} value={color} onChange={setColor} height={62} options={[{ id: 'black', name: t('black') }, { id: 'white', name: t('white') }]} />
      <Choice label={t('delivery')} value={delivery} onChange={setDelivery} height={62} options={[{ id: 'courier', name: t('courier') }, { id: 'handover', name: t('handover') }]} />
      <Pair kind="note"><span style={{ padding: '4px 16px 10px' }}>{delivery === 'courier' ? t('courierPrice', { price: f.money(PRICES.stand.courier) }) : t('handoverPrice')}</span></Pair>
      <Field label={t('name')} autoComplete="organization" maxLength={TEXT.venueName} {...field('name')} />
      <Field label={t('street')} autoComplete="street-address" maxLength={TEXT.address} {...field('street')} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr', gap: 'var(--gap)' }}>
        <Field label={t('postCode')} inputMode="numeric" autoComplete="postal-code" maxLength={6} {...field('postCode')} />
        <Field label={t('city')} autoComplete="address-level2" maxLength={TEXT.personName} {...field('city')} />
      </div>
      <Field label={t('phone')} type="tel" inputMode="tel" autoComplete="tel" maxLength={20} {...field('phone')} />
      <Field label={t('caption')} name="caption" value={caption} maxLength={TEXT.standCaption} disabled={order.busy} error={wrong.caption ?? problem?.fields['design.caption']} hint={t('captionHint')} onChange={(value) => { touch(); setCaption(value); setWrong({ ...wrong, caption: undefined }); }} />
      {problem && !Object.keys(problem.fields).length ? <div role="alert" style={{ padding: '6px 16px' }}><Text kind="small">{problem.title}. {problem.body}</Text></div> : null}
      <Button tone="yes" busy={order.busy} onPress={() => void submit()}>{t('send')}</Button>
      <button type="submit" hidden />
    </form>
  );
}
