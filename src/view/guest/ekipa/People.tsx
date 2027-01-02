/** Everybody I know: first those who are somewhere in the town now, then the stories, then the whole list. */
import { memo, useDeferredValue, useMemo, useState, type CSSProperties } from 'react';
import { data, useMutation, useQuery, useSession, venueToday } from '../../api';
import type { FoundPerson, Friend, FriendAsk, HereNow } from '../../api/contract';
import { cleanHandle, isHandle } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Icon, IconButton, Person, pressOf, SearchField, useAct, Wait } from '../../kit';
import { router, sheets } from '../../shell/app';
import { barwa } from '../../theme';
import { Circles } from '../relacje/Circles';
import { bare, openFriend, writeTo } from './go';
import { Now } from './Now';
import { firstName, serverNow, Trouble } from './parts';
import { HUE } from './part';
import { RankRow } from './Ranks';
import { Start } from './Start';
import { words } from './words';

/** Up to here everybody is seen at once. With more there is a field for a name, and the list opens when asked to. */
const ALL_SEEN = 8;
const FIRST = 6;
/** So few that each of them may be big. */
const FEW = 3;

export function People({ active }: { active: boolean }) {
  const t = useT(words);
  const friends = useQuery('friends.list');
  const here = useQuery('friends.here', {}, { pollMs: active ? 30_000 : false }).data;
  const asks = useQuery('friends.asks', {}, { pollMs: active ? 60_000 : false }).data?.toMe ?? [];
  const [typed, setTyped] = useState('');
  const [whole, setWhole] = useState(false);
  const late = useDeferredValue(typed);
  const looking = late.trim() !== '';
  const now = serverNow();
  const there = useMemo(() => new Map((here?.friends ?? []).filter((one) => Date.parse(one.until) > now).map((one) => [one.person.id, one])), [here, now]);
  const list = useMemo(() => {
    /** Whoever was somewhere lately comes first, the rest by name. */
    const seen = (one: Friend) => one.lastVisit?.date ?? '';
    const word = bare(late).replace(/^@/, '');
    return (friends.data ?? [])
      // Whoever stands on a big card above is not told twice.
      .filter(({ id, name, handle }) => (word ? bare(name).includes(word) || (handle ?? '').includes(word) : !there.has(id)))
      .sort((a, b) => seen(b).localeCompare(seen(a)) || a.name.localeCompare(b.name));
  }, [friends.data, there, late, now]);

  if (friends.status === 'loading') return <Wait blocks={[2, 0.8, 0.8, 0.8]} />;
  if (friends.status === 'error') return <Trouble error={friends.error} onAgain={() => void friends.refetch()} />;
  const all = friends.data.length;
  const many = all > ALL_SEEN;
  const few = all <= FEW && !there.size;
  const shown = many && !whole && !looking ? list.slice(0, FIRST) : list;
  return (
    <>
      {looking ? null : (
        <>
          {asks.map((ask) => <AskCard key={ask.id} ask={ask} />)}
          {here?.mine && Date.parse(here.mine.until) > now ? <Mine here={here.mine} /> : null}
          {there.size ? <div className="zn-nows" data-one={there.size === 1 || undefined}>{[...there.values()].map((one) => <Now key={one.person.id} person={one.person} here={one} ground={HUE} />)}</div> : null}
          {all ? <Circles active={active} /> : <Alone active={active} />}
        </>
      )}
      {many || typed ? <SearchField label={t('find')} placeholder={t('findHint')} clearLabel={t('clear')} value={typed} onChange={setTyped} autoComplete="off" autoCapitalize="none" enterKeyHint="search" /> : null}
      {shown.length ? <ul className="zn-list" data-few={few || undefined} aria-label={t('friendsAll')}>{shown.map((one, i) => <Row key={one.id} friend={one} here={there.get(one.id)} turn={Math.min(i, 8)} face={few ? 78 : 54} />)}</ul> : null}
      {shown.length < list.length ? <Button look="soft" onPress={() => { feel('rosnie'); setWhole(true); }}>{t('showEveryone', { count: all })}</Button> : null}
      {looking ? <Outside typed={typed} none={!list.length} /> : all ? (
        <div className="zn-end">
          {few ? <MyPhoto /> : null}
          <RankRow />
          <button type="button" className="zn-line" data-press="" onClick={() => { feel('dotyk'); sheets.open('crew-friends', {}); }}><Icon name="eye" size={22} /><span>{t('privacy')}</span><Icon name="next" size={18} weight={2.6} /></button>
        </div>
      ) : null}
    </>
  );
}

const Row = memo(function Row({ friend, here, turn, face }: { friend: Friend; here: HereNow | undefined; turn: number; face: number }) {
  const t = useT(words);
  const f = useFormat();
  const { id, name, avatar, lastVisit } = friend;
  const today = lastVisit?.date === venueToday(serverNow());
  const line = here ? [here.venue?.name ?? t('onMap'), t('till', { time: f.time(here.until) })].join(', ')
    : lastVisit ? (today ? t('today', { venue: lastVisit.venue.name }) : `${lastVisit.venue.name}, ${f.day(lastVisit.date, { now: serverNow() })}`)
      : null;
  const write = useAct(() => writeTo(id));
  return (
    <li className="zn-row k-rise" style={{ '--turn': turn } as CSSProperties}>
      <button type="button" className="zn-row-in" data-press="" aria-label={line ? `${name}, ${line}` : name} onClick={(event) => { feel('rosnie'); openFriend(id, pressOf(event, event.currentTarget.querySelector('.zn-row-face') ?? event.currentTarget, `person-${id}`)); }}>
        <span className="zn-row-face" data-morph={`person-${id}`}><Person name={name} id={id} avatar={avatar} size={face} silent /></span>
        <span className="zn-row-main"><b>{name}</b>{line ? <small data-now={here ? '' : undefined}>{here ? <Icon name="pin" size={15} weight={2.6} filled /> : null}{line}</small> : null}</span>
      </button>
      <IconButton icon="chat" look="soft" label={t('writeTo', { name })} busy={write.state === 'busy'} onPress={() => { feel('dotyk'); void write.run(); }} />
    </li>
  );
});

/** The first friends still have only a letter to know me by. */
function MyPhoto() {
  const t = useT(words);
  const me = useSession()?.me;
  if (!me || me.avatar) return null;
  return (
    <button type="button" className="zn-line zn-photo" data-press="" onClick={(event) => { feel('rosnie'); router.push('guest.profile', {}, pressOf(event, event.currentTarget)); }}>
      <Person name={me.name} id={me.id} avatar={null} size={54} silent /><span><b>{t('addPhoto')}</b><small>{t('addPhotoText')}</small></span><Icon name="camera" size={24} weight={2.4} />
    </button>
  );
}

/** What my friends see of me right now, and the way to take it back. */
function Mine({ here }: { here: HereNow }) {
  const t = useT(words);
  const f = useFormat();
  const end = useAct(() => data.write('friends.endHere', {}, { reason: 'crew' }));
  const me = useSession()?.me;
  if (!me) return null;
  return (
    <div className="zn-mine">
      <Person name={me.name} id={me.id} avatar={me.avatar} size={42} silent />
      <p><b>{here.venue ? t('youAre', { venue: here.venue.name }) : t('youAreMap')}</b><small>{t('till', { time: f.time(here.until) })}</small></p>
      <Button size="small" look="soft" act={end}>{t('endHere')}</Button>
    </div>
  );
}

export function AskCard({ ask }: { ask: FriendAsk }) {
  const t = useT(words);
  const answer = useMutation('friends.answer');
  const say = async (accept: boolean) => {
    const done = await answer.run({ askId: ask.id, accept });
    if (done.ok) feel(accept ? 'zgoda' : 'cofnij');
    return done;
  };
  const yes = useAct(() => say(true), { back: false });
  const name = firstName(ask.person.name);
  return (
    <section className="zn-ask k-rise" aria-label={t('asksIn', { name })} {...barwa(92)}>
      <Person name={ask.person.name} id={ask.person.id} avatar={ask.person.avatar} size={52} silent />
      <p><b>{name}</b><small>{ask.handle ? `@${ask.handle}` : t('wantsIn')}</small></p>
      <Button size="small" act={yes}>{t('accept')}</Button>
      <IconButton icon="close" look="soft" label={t('refuse', { name })} disabled={answer.busy} onPress={() => void say(false)} />
    </section>
  );
}

/** What was typed may be the nick of somebody I do not know yet. Asked only when told to: a nick is found whole or not at all. */
function Outside({ typed, none }: { typed: string; none: boolean }) {
  const t = useT(words);
  const handle = cleanHandle(typed);
  const [asked, setAsked] = useState('');
  return (
    <div className="zn-outside">
      {none ? <p className="zn-none">{t('nobodyHere', { word: typed.trim() })}</p> : null}
      {!isHandle(handle) ? (none ? <Button look="soft" icon="share" onPress={() => sheets.open('crew-invite', { kind: 'friend' })}>{t('inviteThem')}</Button> : null)
        : asked === handle ? <Nick handle={handle} />
          : <Button look={none ? 'main' : 'soft'} icon="search" onPress={() => { feel('dotyk'); setAsked(handle); }}>{t('lookFor', { handle: `@${handle}` })}</Button>}
    </div>
  );
}

/** The answer to one nick, whatever it is. */
export function Nick({ handle }: { handle: string }) {
  const t = useT(words);
  const found = useQuery('friends.find', { handle });
  if (found.status === 'loading') return <Wait blocks={[0.8]} />;
  if (found.status === 'error') return <Trouble error={found.error} height={240} onAgain={() => void found.refetch()} />;
  return found.data ? <Found one={found.data} /> : <p className="zn-none" role="status"><b>{t('noNick', { handle: `@${handle}` })}</b>{t('noNickText')}</p>;
}
function Found({ one }: { one: FoundPerson }) {
  const t = useT(words);
  const { person, handle, state } = one;
  const asks = useQuery('friends.asks', {}, { enabled: state === 'asks' }).data?.toMe.find((ask) => ask.person.id === person.id);
  const ask = useAct(async () => {
    const done = await data.write('friends.ask', { handle }, { reason: 'crew' });
    if (done.ok) feel('poszlo');
    return done;
  }, { done: t('asked'), back: false });
  if (asks) return <AskCard ask={asks} />;
  return (
    <section className="zn-ask zn-found k-rise" {...barwa({ id: person.id })}>
      <Person name={person.name} id={person.id} avatar={person.avatar} size={52} silent />
      <p><b>{person.name}</b><small>@{handle}</small></p>
      {state === 'stranger' ? <Button size="small" act={ask}>{t('add')}</Button> : state === 'friend' ? <Button size="small" look="soft" onPress={(press) => openFriend(person.id, press)}>{t('open')}</Button>
        : <em>{t(state === 'asked' ? 'asked' : 'itsYou')}</em>}
    </section>
  );
}

/** Nobody here yet. */
function Alone({ active }: { active: boolean }) {
  const t = useT(words);
  const mine = useQuery('moments.circles').data?.mine;
  return (
    <>
      <Start text={t('aloneText')}>
        <Button icon="plus" onPress={() => sheets.open('crew-invite', { kind: 'friend' })}>{t('addFirst')}</Button>
        <Button look="soft" onPress={() => sheets.open('crew-code', {})}>{t('haveCode')}</Button>
      </Start>
      {mine ? <Circles active={active} /> : null}
    </>
  );
}
