import { useState } from 'react';
import { usePages, useQuery } from '../../api';
import type { Id } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Field, Item, List, TextButton } from '../../kit';
import { useSlow } from '../ludzie/shared';
import { copy } from './copy';

interface Found {
  id: Id;
  name: string;
}

/** One venue or event out of all of them. Only public ones: a notification must lead somewhere. */
export function Finder({ what, title, none, id, name, onPick }: { what: 'venue' | 'event'; title: string; none?: string; id: Id | null; name?: string; onPick(one: Found | null): void }) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const [typed, setTyped] = useState('');
  const q = useSlow(typed.trim());
  const pins = useQuery('venues.pins', undefined, { enabled: what === 'venue' });
  const events = usePages('events.list', { ...(q && { q }), limit: 6 }, { enabled: what === 'event', keepPrevious: true });
  const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/gi, 'l').toLowerCase();
  const found: (Found & { about: string })[] = what === 'venue'
    ? (pins.data ?? []).filter((pin) => plain(pin.name).includes(plain(q))).slice(0, 6).map((pin) => ({ id: pin.id, name: pin.name, about: words.venueKinds[pin.kind] }))
    : (events.data?.items ?? []).map((event) => ({ id: event.id, name: f.pick(event.title), about: `${f.moment(event.startsAt)}, ${event.venue?.name ?? event.place.name}` }));
  const chosen = id === null ? null : (what === 'venue' ? pins.data?.find((pin) => pin.id === id)?.name : undefined) ?? name ?? '';
  if (chosen !== null) {
    return <List><Item icon={what === 'venue' ? 'shop' : 'calendar'} sub={title} end={<TextButton onPress={() => onPick(null)}>{glossary[f.locale].buttons.edit}</TextButton>}>{chosen}</Item></List>;
  }
  return (
    <>
      <Field label={title} hint={none} value={typed} onChange={setTyped} type="text" inputMode="search" role="searchbox" enterKeyHint="search" autoComplete="off" autoCapitalize="off" />
      {typed || what === 'event' ? (
        <List tone="card" label={title}>
          {found.length ? found.map((one) => <Item key={one.id} sub={one.about} onPress={() => { onPick({ id: one.id, name: one.name }); setTyped(''); }}>{one.name}</Item>) : <Item>{t('noVenue')}</Item>}
        </List>
      ) : null}
    </>
  );
}
