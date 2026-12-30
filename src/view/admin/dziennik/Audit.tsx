import { useRef, useState } from 'react';
import { data, usePages } from '../../api';
import type { AuditEntry } from '../../api/contract';
import { dateKey, useFormat, useT } from '../../i18n/core';
import { Block, Choice, Empty, Field, Item, List, Pair, Screen, Text, TextButton, Wait, Word } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { More, Trouble, useSlow } from '../ludzie/shared';
import { copy } from './copy';
import { useStory } from './story';

type Kind = 'everything' | 'people' | 'venues' | 'city' | 'flags';
const TYPES: Record<Exclude<Kind, 'everything'>, readonly AuditEntry['target']['type'][]> = {
  people: ['person', 'report'], venues: ['venue', 'stand_order', 'billing'], city: ['event', 'spot', 'broadcast'], flags: ['flag', 'other'],
};

export default function Audit({ params: { targetId }, entryKey }: ScreenProps<'admin.audit'>) {
  const t = useT(copy);
  const f = useFormat();
  const story = useStory();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const [typed, setTyped] = useState('');
  const [kind, setKind] = useState<Kind>('everything');
  const q = useSlow(typed.trim());
  const log = usePages('admin.audit.list', { ...(q && { q }), ...(targetId && { targetId }), limit: 50 }, { keepPrevious: true });
  const now = data.serverNow();

  const all = log.data?.items ?? [];
  const items = kind === 'everything' ? all : all.filter(({ target }) => TYPES[kind].includes(target.type));
  const latest = items[0];
  const days = new Map<string, AuditEntry[]>();
  for (const entry of items.slice(1)) {
    const day = dateKey(entry.at);
    days.set(day, [...(days.get(day) ?? []), entry]);
  }

  const first = latest && story(latest);
  return (
    <Screen scroll scrollRef={box} left={t('title')} onClose={() => router.back()}>
      {latest && first ? (
        <Block tone="number" height={264} pad="18px 20px" label={`${latest.actor}. ${first.what}`} {...(first.open && { morph: `log-${latest.id}`, onPress: first.open })}>
          <Pair kind="small"><span>{latest.actor}</span><span>{f.relative(latest.at, { now })}</span></Pair>
          <Word valign="middle" lines={3}>{first.what.replace(': ', ':\n')}</Word>
          {first.why ? <Text kind="body" lines={2}>{first.why}</Text> : null}
        </Block>
      ) : null}
      <Field label={t('search')} value={typed} onChange={setTyped} type="search" enterKeyHint="search" autoComplete="off" spellCheck={false}
        {...(typed && { end: <TextButton onPress={() => setTyped('')}>{t('clear')}</TextButton> })} />
      {targetId ? null : (
        <Choice<Kind> label={t('filter')} value={kind} onChange={setKind} height={60} letters="text" big={1.5} options={(['everything', 'people', 'venues', 'city', 'flags'] as const).map((id) => ({ id, name: t(id) }))} />
      )}
      {log.status === 'loading' ? <Wait rows={8} /> : log.status === 'error' ? <Trouble error={log.error} onAgain={log.refetch} height={330} /> : !latest ? (
        q || kind !== 'everything'
          ? (log.hasMore && !q ? null : <Empty height={320} title={t('nothing')} next={{ name: t('clear'), onPress: () => { setTyped(''); setKind('everything'); } }}>{t('nothingText')}</Empty>)
          : <Empty height={320} title={t('empty')}>{t('emptyText')}</Empty>
      ) : [...days].map(([day, entries]) => (
        <List key={day} title={f.day(day, { now })} tone="card">
          {entries.map((entry) => {
            const { what, why, open } = story(entry);
            return (
              <Item key={entry.id} sub={[why, entry.actor].filter(Boolean).join(' · ')} end={f.time(entry.at)} {...(open && { morph: `log-${entry.id}`, onPress: open })}>{what}</Item>
            );
          })}
        </List>
      ))}
      {log.status === 'ready' ? <More pages={log} /> : null}
      {targetId ? <Text kind="small" style={{ padding: '4px 10px' }}><TextButton onPress={() => router.replace('admin.audit', {})}>{t('all')}</TextButton></Text> : null}
    </Screen>
  );
}
