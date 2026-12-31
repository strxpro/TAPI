import { useState } from 'react';
import type { BroadcastLink, Id } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Button, OptionCard, SheetHead, type IconName } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { Finder } from './Finder';
import './send.css';

type To = BroadcastLink['to'];
const TO: readonly [To, IconName][] = [['city', 'home'], ['points', 'star'], ['coupons', 'ticket'], ['venue', 'shop'], ['event', 'calendar']];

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
    <div className="wys-form">
      <SheetHead title={t('after')} />
      <div className="wys-options" role="radiogroup" aria-label={t('after')}>
        {TO.map(([id, icon]) => <OptionCard key={id} id={id} icon={icon} value={to === id} onPress={() => { setTo(id); setOne(null); }}>{t(id)}</OptionCard>)}
      </div>
      {to === 'venue' || to === 'event' ? <Finder key={to} what={to} title={t(to)} id={one?.id ?? null} name={one?.name ?? ''} onPick={setOne} /> : null}
      <Button disabled={(to === 'venue' || to === 'event') && !one} onPress={done}>{t('set')}</Button>
    </div>
  );
}
