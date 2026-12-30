import { useRef, useState } from 'react';
import { usePages, useSession } from '../../api';
import type { AdminPersonRow } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Block, Choice, Empty, Field, Item, List, Pair, Person, Screen, TextButton, toneFor, Wait, Word } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { More, Trouble, useSlow, useWords } from './shared';

type Which = 'all' | 'owners' | 'blocked' | 'admins';
/** This few and everyone gets a block: the fewer, the bigger. */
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

  const open = (person: AdminPersonRow) => (press: Parameters<typeof router.push>[2]) => router.push('admin.person', { personId: person.id }, press);
  const state = (person: AdminPersonRow) => (person.blocked ? t('blockedOne') : person.isAdmin ? (person.id === me ? t('isMe') : t('admin')) : f.points(person.balance));
  const items = people.data?.items ?? [];

  return (
    <Screen scroll scrollRef={box}>
      {/* A whole e-mail does not fit in poster letters, and it is what gets pasted here most. */}
      <Block tone="number" height={140} pad="10px 6px 12px">
        <Field look={typed.length > 11 ? 'text' : 'word'} tone="number" label={t('who')} hint={t('whoHint')} value={typed} onChange={setTyped} enterKeyHint="search" autoComplete="off" autoCapitalize="off" spellCheck={false}
          {...(typed && { end: <TextButton onPress={() => setTyped('')}>{t('clear')}</TextButton> })} />
      </Block>
      <Choice<Which> label={t('filter')} value={which} onChange={setWhich} height={64} big={1.3}
        options={[{ id: 'all', name: t('all') }, { id: 'owners', name: t('owners') }, { id: 'blocked', name: t('blockedMany') }, { id: 'admins', name: t('admins') }]} />
      {people.status === 'loading' ? <Wait rows={8} /> : people.status === 'error' ? <Trouble error={people.error} onAgain={people.refetch} height={330} /> : items.length === 0 ? (
        q ? <Empty height={330} title={words.empty.people.title} next={{ name: t('clear'), onPress: () => { setTyped(''); setWhich('all'); } }}>{words.empty.people.body}</Empty>
          : <Empty height={330} title={t('calm')}>{which === 'owners' ? t('noneOwners') : which === 'blocked' ? t('noneBlocked') : t('noneAll')}</Empty>
      ) : q && items.length <= FEW && !people.hasMore ? (
        items.map((person) => (
          <Block key={person.id} tone={toneFor(person.id)} height={items.length === 1 ? 300 : 168} morph={`person-${person.id}`} label={`${person.name}, ${state(person)}`} onPress={open(person)}>
            <Word valign="middle" style={{ margin: '10px 0 8px' }}>{person.name}</Word>
            <Pair kind="small"><span>{person.email}</span><span>{state(person)}</span></Pair>
          </Block>
        ))
      ) : (
        <List tone="card" label={t('list')}>
          {items.map((person) => (
            <Item key={person.id} morph={`person-${person.id}`} strong={person.blocked} start={<Person name={person.name} id={person.id} silent />} sub={person.email} end={state(person)} onPress={open(person)}>
              {person.name || person.email}
            </Item>
          ))}
        </List>
      )}
      {people.status === 'ready' ? <More pages={people} /> : null}
    </Screen>
  );
}
