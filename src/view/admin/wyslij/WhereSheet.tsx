import { useState } from 'react';
import type { BroadcastLink, Id } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Button, Choice, Word } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { Finder } from './Finder';

type To = BroadcastLink['to'];

export default function WhereSheet({ params, close }: SheetProps<'send-where'>) {
  const t = useT(copy);
  const [to, setTo] = useState<To>(params.link.to);
  const [one, setOne] = useState<{ id: Id; name: string } | null>(
    params.link.to === 'venue' ? { id: params.link.venueId, name: params.name } : params.link.to === 'event' ? { id: params.link.eventId, name: params.name } : null,
  );
  const done = () => {
    if (to !== 'venue' && to !== 'event') return close({ link: { to }, name: '' });
    if (one) close({ link: to === 'venue' ? { to, venueId: one.id } : { to, eventId: one.id }, name: one.name });
  };
  return (
    <>
      <Word heading={2} height={62} style={{ margin: '6px 74px 4px 12px' }}>{t('after')}</Word>
      <Choice<To> axis="y" label={t('after')} height={410} value={to} onChange={(next) => { setTo(next); setOne(null); }}
        options={(['city', 'points', 'coupons', 'venue', 'event'] as const).map((id) => ({ id, name: t(id) }))} />
      {to === 'venue' || to === 'event' ? <Finder key={to} what={to} title={t(to)} id={one?.id ?? null} name={one?.name ?? ''} onPick={setOne} /> : null}
      <Button disabled={(to === 'venue' || to === 'event') && !one} onPress={done}>{t('set')}</Button>
    </>
  );
}
