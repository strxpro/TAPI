import { useRef, useState } from 'react';
import { data, useMutation, useQuery } from '../../api';
import type { FlagKey, FlagRow } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Block, Button, Item, List, Screen, Text, Wait, Word } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Refused, Trouble } from '../ludzie/shared';
import { HoldButton, Title } from '../parts';
import { copy } from './flagCopy';
import './biznes.css';

/** Switching these off takes something away from people who are using it right now: a hold, not a tap. */
const HEAVY: readonly FlagKey[] = ['bookings', 'friends', 'rooms', 'reviews', 'vip', 'biz_signup'];

export default function Flags({ entryKey }: ScreenProps<'admin.flags'>) {
  const t = useT(copy);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const query = useQuery('admin.flags.list');
  const [opened, setOpened] = useState<FlagKey | null>(null);
  const back = () => router.back();
  if (query.status === 'loading') return <Screen onClose={back}><Title>{t('title')}</Title><Wait rows={6} /></Screen>;
  if (query.status === 'error') return <Screen onClose={back}><Title>{t('title')}</Title><Trouble error={query.error} onAgain={query.refetch} height={330} /></Screen>;
  const rows = query.data;
  // The opened one splits the list: above it, itself as a card, below it.
  const at = rows.findIndex(({ key }) => key === opened);
  const groups = at < 0 ? [rows] : [rows.slice(0, at), rows.slice(at + 1)];
  const list = (some: readonly FlagRow[]) =>
    some.length ? (
      <List label={t('title')}>
        {some.map(({ key, on }) => <Item key={key} end={on ? <span className="bz-on">{t('on')}</span> : <span className="k-tag">{t('off')}</span>} onPress={() => setOpened(key)}>{t(key)}</Item>)}
      </List>
    ) : null;
  const chosen = rows[at];
  return (
    <Screen scroll scrollRef={box} onClose={back}>
      <Title eyebrow={`${rows.filter(({ on }) => on).length} ${t('count', { all: rows.length })}`} sub={t('minute')}>{t('title')}</Title>
      {list(groups[0] ?? [])}
      {chosen ? <Opened key={chosen.key} row={chosen} /> : null}
      {groups[1] ? list(groups[1]) : null}
    </Screen>
  );
}

function Opened({ row: { key, on, updatedAt } }: { row: FlagRow }) {
  const t = useT(copy);
  const f = useFormat();
  const set = useMutation('admin.flags.set');
  const flip = (next: boolean) => void set.run({ key, on: next });
  return (
    <Block className="k-rise">
      <Word heading={2}>{t(key)}</Word>
      <Text kind="body">{t(`${key}Off`)}</Text>
      {updatedAt ? <Text kind="note">{t('changed', { when: f.relative(updatedAt, { now: data.serverNow() }) })}</Text> : null}
      <div className="bz-gap">
        <Refused error={set.error} />
        {!on ? <Button busy={set.busy} onPress={() => flip(true)}>{t('turnOn')}</Button>
          : HEAVY.includes(key) ? <HoldButton label={t('offLabel', { name: t(key) })} word={t('hold')} sub={t('holdOff')} busy={set.busy} onDone={() => flip(false)} />
          : <Button look="quiet" busy={set.busy} onPress={() => flip(false)}>{t('turnOff')}</Button>}
      </div>
    </Block>
  );
}
