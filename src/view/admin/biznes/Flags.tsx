import { useRef, useState } from 'react';
import { data, useMutation, useQuery } from '../../api';
import type { FlagKey, FlagRow } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Block, Button, Count, Hold, Item, List, Pair, Screen, Text, Toggle, Wait, Word } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Refused, Trouble } from '../ludzie/shared';
import { copy } from './flagCopy';

/** Switching these off takes something away from people who are using it right now: a hold, not a tap. */
const HEAVY: readonly FlagKey[] = ['bookings', 'friends', 'rooms', 'reviews', 'vip', 'biz_signup'];

export default function Flags({ entryKey }: ScreenProps<'admin.flags'>) {
  const t = useT(copy);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const query = useQuery('admin.flags.list');
  const [opened, setOpened] = useState<FlagKey | null>(null);
  const back = () => router.back();
  if (query.status === 'loading') return <Screen left={t('title')} onClose={back}><Wait blocks={[1.2]} /><Wait rows={6} /></Screen>;
  if (query.status === 'error') return <Screen left={t('title')} onClose={back}><Trouble error={query.error} onAgain={query.refetch} /></Screen>;
  const rows = query.data;
  // The opened one splits the list: above it, itself as a block, below it.
  const at = rows.findIndex(({ key }) => key === opened);
  const groups = at < 0 ? [rows] : [rows.slice(0, at), rows.slice(at + 1)];
  const list = (some: readonly FlagRow[]) =>
    some.length ? (
      <List tone="card">
        {some.map(({ key, on }) => <Item key={key} strong={!on} end={on ? t('on') : t('off')} onPress={() => setOpened(key)}>{t(key)}</Item>)}
      </List>
    ) : null;
  const chosen = rows[at];
  return (
    <Screen scroll scrollRef={box} left={t('title')} onClose={back}>
      <Block tone="number" height={210}>
        <Count align="middle" valign="middle" value={rows.filter(({ on }) => on).length} style={{ margin: '10px 0 8px' }} />
        <Pair><span>{t('count', { all: rows.length })}</span></Pair>
      </Block>
      {list(groups[0] ?? [])}
      {chosen ? <Opened key={chosen.key} row={chosen} /> : null}
      {groups[1] ? list(groups[1]) : null}
      <Text kind="small" style={{ padding: '8px 16px' }}>{t('minute')}</Text>
    </Screen>
  );
}

function Opened({ row: { key, on, updatedAt } }: { row: FlagRow }) {
  const t = useT(copy);
  const f = useFormat();
  const set = useMutation('admin.flags.set');
  const flip = (next: boolean) => void set.run({ key, on: next });
  return (
    <Block tone={on ? 'active' : 'open'} grow={0} pad="22px 14px 14px">
      <div style={{ padding: '0 8px 16px' }}>
        <Word heading={2} height={84}>{t(key)}</Word>
        <Text kind="body" style={{ marginTop: 10 }}>{t(`${key}Off`)}</Text>
        {updatedAt ? <Text kind="note" style={{ marginTop: 8 }}>{t('changed', { when: f.relative(updatedAt, { now: data.serverNow() }) })}</Text> : null}
      </div>
      <Refused error={set.error} />
      {!HEAVY.includes(key) ? (
        <Toggle label={t(key)} value={on} onChange={flip} disabled={set.busy} on={[t('on'), t('turnOff')]} off={[t('turnOn'), t('off')]} onTone="yes" offTone="no" />
      ) : on ? (
        <Hold label={t('offLabel', { name: t(key) })} height={120} busy={set.busy} onDone={() => flip(false)}>
          <Word valign="middle" style={{ marginBottom: 8 }}>{t('hold')}</Word>
          <Text kind="small">{t('holdOff')}</Text>
        </Hold>
      ) : <Button tone="yes" busy={set.busy} onPress={() => flip(true)}>{t('turnOn')}</Button>}
    </Block>
  );
}
