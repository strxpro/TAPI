import { Fragment, useRef, useState } from 'react';
import { data, usePages } from '../../api';
import type { AuditEntry } from '../../api/contract';
import { dateKey, useFormat, useT } from '../../i18n/core';
import { Chips, Empty, Item, List, Screen, SearchField, SectionHead, TextButton, Wait } from '../../kit';
import { Title } from '../parts';
import './dziennik.css';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { More, Trouble, useSlow } from '../ludzie/shared';
import { copy } from './copy';
import { useStory } from './story';

type Kind = 'people' | 'venues' | 'city' | 'flags';
const TYPES: Record<Kind, readonly AuditEntry['target']['type'][]> = {
  people: ['person', 'report'], venues: ['venue', 'stand_order', 'billing'], city: ['event', 'spot', 'broadcast'], flags: ['flag', 'other'],
};

export default function Audit({ params: { targetId }, entryKey }: ScreenProps<'admin.audit'>) {
  const t = useT(copy);
  const f = useFormat();
  const story = useStory();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const [typed, setTyped] = useState('');
  const [kind, setKind] = useState<Kind | null>(null);
  const q = useSlow(typed.trim());
  const log = usePages('admin.audit.list', { ...(q && { q }), ...(targetId && { targetId }), limit: 50 }, { keepPrevious: true });
  const now = data.serverNow();

  const all = log.data?.items ?? [];
  const items = kind === null ? all : all.filter(({ target }) => TYPES[kind].includes(target.type));
  const days = new Map<string, AuditEntry[]>();
  for (const entry of items) {
    const day = dateKey(entry.at);
    days.set(day, [...(days.get(day) ?? []), entry]);
  }

  return (
    <Screen scroll scrollRef={box} onClose={() => router.back()}>
      <Title>{t('title')}</Title>
      <div className="ap-search"><SearchField label={t('search')} placeholder={t('search')} value={typed} onChange={setTyped} clearLabel={t('clear')} enterKeyHint="search" autoComplete="off" spellCheck={false} /></div>
      {targetId ? null : (
        <Chips<Kind> line label={t('filter')} value={kind ? [kind] : []} onChange={(next) => setKind(next.at(-1) ?? null)} options={(['people', 'venues', 'city', 'flags'] as const).map((id) => ({ id, name: t(id) }))} />
      )}
      {log.status === 'loading' ? <Wait rows={8} /> : log.status === 'error' ? <Trouble error={log.error} onAgain={log.refetch} height={330} /> : !items.length ? (
        q || kind !== null
          ? (log.hasMore && !q ? null : <Empty title={t('nothing')} next={{ name: t('clear'), onPress: () => { setTyped(''); setKind(null); } }}>{t('nothingText')}</Empty>)
          : <Empty title={t('empty')}>{t('emptyText')}</Empty>
      ) : [...days].map(([day, entries]) => (
        <Fragment key={day}>
          <SectionHead>{f.day(day, { now }).replace(/^./, (letter) => letter.toUpperCase())}</SectionHead>
          <List label={f.day(day, { now })}>
            {entries.map((entry) => {
              const { what, why, open } = story(entry);
              return (
                <Item key={entry.id} sub={[why, entry.actor].filter(Boolean).join(' · ')} end={<span className="dz-time">{f.time(entry.at)}</span>} {...(open && { morph: `log-${entry.id}`, onPress: open })}>{what}</Item>
              );
            })}
          </List>
        </Fragment>
      ))}
      {log.status === 'ready' ? <More pages={log} /> : null}
      {targetId ? <TextButton onPress={() => router.replace('admin.audit', {})}>{t('all')}</TextButton> : null}
    </Screen>
  );
}
