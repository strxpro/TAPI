import { useRef, useState } from 'react';
import { data, isApiError, useMutation, useProblem, useQuery } from '../../api';
import { makeLink, type Address, type StandDesign } from '../../api/contract';
import { findAlcohol, PRICES, TEXT } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Field, Icon, Segments, SheetHead, Steps, TextButton, type IconName } from '../../kit';
import { useVenueId } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { Stand3D, type Stand3DHandle } from '../../stand';
import { Ask, Picks } from '../lokal/common';
import { copy } from './copy';
import './stojak.css';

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
  const locale = useLocale();
  const words = glossary[locale];
  const venueId = useVenueId() ?? '';
  const venue = useQuery('biz.venue.get', { venueId }, { enabled: venueId !== '' }).data;
  const list = useQuery('biz.stands.list', { venueId }, { enabled: venueId !== '' }).data;
  const [step, setStep] = useState<'how' | 'yours'>('how');
  const stand = useRef<Stand3DHandle>(null);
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

  const total = items + PRICES.stand[delivery];
  const paint = (next: StandDesign['color']) => {
    feel('zatrzask');
    setColor(next);
    stand.current?.faceFront();
  };
  const go = (next: typeof step) => {
    setStep(next);
    box.current?.closest('.sheet-scroll, [data-sheet]')?.scrollTo({ top: 0 });
  };

  const how: [IconName, string, string][] = [['tap', t('how1'), t('how1Text')], ['coin', t('how2'), t('how2Text')], ['offline', t('how3'), t('how3Text')]];
  if (step === 'how') {
    return (
      <div className="b-form">
        <SheetHead eyebrow="TAPI Smart Stand" title={t('standTitle')} sub={t('standText')} />
        <Steps at={1} of={2} label={t('step', { now: 1, all: 2 })} />
        <Ask name={t('how')}>
          <ul className="bs-how">
            {how.map(([icon, name, text], i) => (
              <li key={icon} className="k-rise" style={{ '--turn': i } as object}><span className="k-square"><Icon name={icon} size={17} /></span><div><b>{name}</b><p>{text}</p></div></li>
            ))}
          </ul>
        </Ask>
        <Button arrow onPress={() => go('yours')}>{t('choose')}</Button>
      </div>
    );
  }
  const code = list?.stands.find((one) => one.active) ?? list?.stands[0];
  return (
    <form ref={box} noValidate className="b-form k-rise" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <SheetHead eyebrow="TAPI Smart Stand" title={t('chooseTitle')} />
      <Steps at={2} of={2} label={t('step', { now: 2, all: 2 })} />
      <div className="bs-stage" data-own-drag="">
        <Stand3D ref={stand} venue={venue?.name ?? ''} payload={code ? makeLink('stand', code.code) : ''} color={color} caption={caption} lang={locale} autoplay="sway" onTouch={() => feel('bum')} style={{ position: 'absolute', inset: '0 40px 34px' }} />
      </div>
      <Ask name={t('color')}>
        <div className="bs-colors" role="radiogroup" aria-label={t('color')}>
          {(['black', 'white'] as const).map((id) => (
            <button key={id} type="button" role="radio" aria-checked={color === id} data-press="" onClick={() => paint(id)}><i data-color={id} />{t(id)}</button>
          ))}
        </div>
      </Ask>
      <Field label={t('caption')} name="caption" value={caption} maxLength={TEXT.standCaption} disabled={order.busy} error={wrong.caption ?? problem?.fields['design.caption']} hint={t('captionHint')} onChange={(value) => { touch(); setCaption(value); setWrong({ ...wrong, caption: undefined }); }} />
      <Ask name={t('quantity')}><Picks label={t('quantity')} value={quantity} onChange={setQuantity} options={[{ id: '1', name: t('one') }, { id: '3', name: t('three') }]} /></Ask>
      <Ask name={t('delivery')}><Segments label={t('delivery')} value={delivery} onChange={setDelivery} options={[{ id: 'courier', name: t('courier') }, { id: 'handover', name: t('handover') }]} /></Ask>
      <Ask name={t('sendTo')}>
        <div className="bs-fields">
          <Field label={t('name')} autoComplete="organization" maxLength={TEXT.venueName} {...field('name')} />
          <Field label={t('street')} autoComplete="street-address" maxLength={TEXT.address} {...field('street')} />
          <div>
            <Field label={t('postCode')} inputMode="numeric" autoComplete="postal-code" maxLength={6} {...field('postCode')} />
            <Field label={t('city')} autoComplete="address-level2" maxLength={TEXT.personName} {...field('city')} />
          </div>
          <Field label={t('phone')} type="tel" inputMode="tel" autoComplete="tel" maxLength={20} {...field('phone')} />
        </div>
      </Ask>
      <div className="bs-bill">
        <p><span>{t('ours')}, {t(quantity === '3' ? 'three' : 'one')}</span><span>{f.money(items)}</span></p>
        <p><span>{delivery === 'courier' ? t('courier') : t('handoverPrice')}</span><span>{f.money(PRICES.stand[delivery])}</span></p>
        <p data-sum=""><span>{t('together')}</span><b className="k-pop" key={total}>{f.money(total)}</b></p>
        <small>{t('invoice')}</small>
      </div>
      {problem && !Object.keys(problem.fields).length ? <p className="b-wrong" role="alert">{problem.title}. {problem.body}</p> : null}
      <Button busy={order.busy} onPress={() => void submit()}>{t('send')}</Button>
      <div className="b-center"><TextButton onPress={() => go('how')}>{t('backHow')}</TextButton></div>
      <button type="submit" hidden />
    </form>
  );
}
