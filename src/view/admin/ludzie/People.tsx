import { useRef, useState } from 'react';
import { usePages, useQuery, useSession } from '../../api';
import type { AdminPersonRow } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Block, Empty, Item, List, Person, SearchField, Segments, Text, Wait, Word, type Press } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Desk, Figure, Glance } from '../parts';
import { copy } from './copy';
import './ludzie.css';
import { More, Trouble, useSlow, useWords } from './shared';

type Which = 'all' | 'owners' | 'blocked' | 'admins';
/** This few and everyone gets a card of their own. */
const FEW = 3;

export default function People({ entryKey }: ScreenProps<'admin.people'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const me = useSession()?.me?.id;
  const [typed, setTyped] = useState('');
  const [which, setWhich] = useState<Which>('all');
  const q = useSlow(typed.trim());
  const people = usePages('admin.people.list', { ...(q && { q }), ...(which !== 'all' && { only: which }), limit: 30 }, { keepPrevious: true });
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);

  const open = (person: AdminPersonRow) => (press: Press) => router.push('admin.person', { personId: person.id }, press);
  const state = (person: AdminPersonRow) => (person.blocked ? t('blockedOne') : person.isAdmin ? (person.id === me ? t('isMe') : t('admin')) : f.points(person.balance));
  const items = people.data?.items ?? [];
  const guests = useQuery('admin.business.get').data?.guests;

  return (
    <Desk
      name={t('list')}
      scrollRef={box}
      top={
        <>
          <div className="ap-now">
            <Figure value={guests?.total} unit={t('accounts', { count: guests?.total ?? 0 })} />
            <Glance label={t('filter')} lines={[
              [guests?.active30, t('lately'), () => router.select('admin.business')],
              [{ icon: 'shop' }, t('owners'), () => setWhich('owners')],
              [{ icon: 'crown' }, t('admins'), () => setWhich('admins')],
            ]} />
          </div>
          <div className="ap-find"><SearchField label={t('who')} placeholder={t('whoHint')} value={typed} onChange={setTyped} clearLabel={t('clear')} enterKeyHint="search" autoComplete="off" autoCapitalize="off" /></div>
        </>
      }
    >
      <Segments<Which> label={t('filter')} value={which} onChange={setWhich}
        options={[{ id: 'all', name: t('all') }, { id: 'owners', name: t('owners') }, { id: 'blocked', name: t('blockedMany') }, { id: 'admins', name: t('admins') }]} />
      {people.status === 'loading' ? <Wait rows={6} /> : people.status === 'error' ? <Trouble error={people.error} onAgain={people.refetch} height={330} /> : items.length === 0 ? (
        q ? <Empty title={words.empty.people.title} next={{ name: t('clear'), onPress: () => { setTyped(''); setWhich('all'); } }}>{words.empty.people.body}</Empty>
          : <Empty title={t('calm')}>{which === 'owners' ? t('noneOwners') : which === 'blocked' ? t('noneBlocked') : t('noneAll')}</Empty>
      ) : q && items.length <= FEW && !people.hasMore ? (
        items.map((person) => (
          <Block key={person.id} morph={`person-${person.id}`} label={`${person.name}, ${state(person)}`} onPress={open(person)}>
            <div className="lu-card">
              <Person name={person.name} id={person.id} size={56} silent />
              <div><Word heading={2}>{person.name || person.email}</Word><Text kind="note">{person.email}</Text><span className="k-tag">{state(person)}</span></div>
            </div>
          </Block>
        ))
      ) : (
        <List label={t('list')}>
          {items.map((person) => (
            <Item key={person.id} morph={`person-${person.id}`} start={<Person name={person.name} id={person.id} silent />} sub={person.email}
              end={person.blocked || person.isAdmin ? <span className="k-tag">{state(person)}</span> : state(person)} onPress={open(person)}>
              {person.name || person.email}
            </Item>
          ))}
        </List>
      )}
      {people.status === 'ready' ? <More pages={people} /> : null}
    </Desk>
  );
}
