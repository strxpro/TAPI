/** Everybody I know: who is somewhere now, whose stories there are, who asks to come in, and the whole list with a search over it. */
import { memo, useDeferredValue, useMemo, useState, type CSSProperties } from 'react';
import { data, useMutation, useQuery, useSession, venueToday } from '../../api';
import type { FoundPerson, Friend, FriendAsk, FriendHere, HereNow, Id } from '../../api/contract';
import { cleanHandle, isHandle } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Icon, IconButton, Person, pressOf, SearchField, useAct, Wait, ZnakLokalu } from '../../kit';
import { router, sheets } from '../../shell/app';
import { barwa } from '../../theme';
import { Circles } from '../relacje/Circles';
import { copy as way } from '../dojazd/copy';
import { Twarz } from '../rozmowa/parts';
import { arrival, bare, dye, openFriend, useSpot, writeTo } from './go';
import { firstName, serverNow, Trouble } from './parts';
import { PART_HUE } from './part';
import { Podium } from './Ranks';
import { words } from './words';

export function People({ active }: { active: boolean }) {
  const t = useT(words);
  const friends = useQuery('friends.list');
  const here = useQuery('friends.here', {}, { pollMs: active ? 30_000 : false }).data;
  const asks = useQuery('friends.asks', {}, { pollMs: active ? 60_000 : false }).data?.toMe ?? [];
  const [typed, setTyped] = useState('');
  const late = useDeferredValue(typed);
  const looking = late.trim() !== '';
  const now = serverNow();
  const there = useMemo(() => new Map((here?.friends ?? []).filter((one) => Date.parse(one.until) > now).map((one) => [one.person.id, one])), [here, now]);
  const list = useMemo(() => {
    const today = venueToday(now);
    const weight = (one: Friend) => (there.has(one.id) ? 0 : one.lastVisit?.date === today ? 1 : 2);
    const word = bare(late).replace(/^@/, '');
    return (friends.data ?? [])
      .filter(({ name, handle }) => !word || bare(name).includes(word) || (handle ?? '').includes(word))
      .sort((a, b) => weight(a) - weight(b) || a.name.localeCompare(b.name));
  }, [friends.data, there, late, now]);

  if (friends.status === 'loading') return <Wait blocks={[0.6, 0.9, 0.8, 0.8, 0.8]} />;
  if (friends.status === 'error') return <Trouble error={friends.error} onAgain={() => void friends.refetch()} />;
  const all = friends.data.length;
  return (
    <>
      <div className="zn-find">
        <SearchField label={t('find')} placeholder={t('findHint')} clearLabel={t('clear')} value={typed} onChange={setTyped} autoComplete="off" autoCapitalize="none" enterKeyHint="search" />
        <button type="button" className="zn-add" data-press="" onClick={() => { feel('dotyk'); sheets.open('crew-invite', { kind: 'friend' }); }}><Icon name="plus" size={21} weight={2.8} />{t('add')}</button>
      </div>
      {looking ? null : (
        <>
          <Circles active={active} />
          {asks.map((ask) => <AskCard key={ask.id} ask={ask} />)}
          {here?.mine && Date.parse(here.mine.until) > now ? <Mine here={here.mine} /> : null}
          {there.size ? <div className="zn-here" data-one={there.size === 1 || undefined}>{[...there.values()].map((one) => <HereCard key={one.person.id} one={one} />)}</div> : null}
        </>
      )}
      {list.length ? (
        <section className="zn-list" aria-label={t('friendsAll')}>
          {looking ? null : <h2>{t('friendsAll')}<small>{all}</small></h2>}
          <ul>{list.map((one, i) => <Row key={one.id} friend={one} here={there.get(one.id)} turn={Math.min(i, 8)} />)}</ul>
        </section>
      ) : null}
      {looking ? <Outside typed={typed} none={!list.length} /> : !all ? <Alone /> : null}
      {looking ? null : (
        <>
          {all ? <Podium /> : null}
          <button type="button" className="zn-line" data-press="" onClick={() => { feel('dotyk'); sheets.open('crew-friends', {}); }}><Icon name="eye" size={21} /><span>{t('privacy')}</span><Icon name="next" size={18} weight={2.6} /></button>
        </>
      )}
    </>
  );
}

const Row = memo(function Row({ friend, here, turn }: { friend: Friend; here: FriendHere | undefined; turn: number }) {
  const t = useT(words);
  const f = useFormat();
  const { id, name, avatar, lastVisit, level } = friend;
  const today = lastVisit?.date === venueToday(serverNow());
  const line = here ? [here.venue?.name ?? t('onMap'), t('till', { time: f.time(here.until) })].join(', ')
    : lastVisit ? (today ? t('today', { venue: lastVisit.venue.name }) : `${lastVisit.venue.name}, ${f.day(lastVisit.date, { now: serverNow() })}`)
      : t('level', { level });
  const write = useAct(() => writeTo(id));
  return (
    <li className="zn-row k-rise" style={{ '--turn': turn } as CSSProperties} {...barwa({ id })}>
      <button type="button" className="zn-row-in" data-press="" aria-label={`${name}, ${line}`} onClick={(event) => { feel('rosnie'); openFriend(id, pressOf(event, event.currentTarget.querySelector('.zn-row-face') ?? event.currentTarget, `person-${id}`)); }}>
        <span className="zn-row-face" data-morph={`person-${id}`}><Person name={name} id={id} avatar={avatar} size={54} silent /></span>
        <span className="zn-row-main"><b>{name}</b><small data-now={here ? '' : undefined}>{here ? <Icon name="pin" size={15} weight={2.6} filled /> : null}{line}</small></span>
      </button>
      <IconButton icon="chat" look="soft" label={t('writeTo', { name })} busy={write.state === 'busy'} onPress={() => { feel('dotyk'); void write.run(); }} />
    </li>
  );
});

/** Somebody said „Jestem tu”. One touch tells them when I come. */
function HereCard({ one }: { one: FriendHere }) {
  const t = useT(words);
  const w = useT(way);
  const f = useFormat();
  const spot = useSpot();
  const { person, venue, until, talkId } = one;
  const at = arrival(one, spot, serverNow());
  const [sent, setSent] = useState<{ at: string; talkId: Id } | null>(null);
  const come = useAct(async () => {
    const done = await data.write('friends.comeOver', { personId: person.id, arriveAt: at }, { reason: 'crew' });
    if (done.ok) { feel('poszlo'); setSent({ at, talkId: done.value.talkId }); }
    return done;
  });
  return (
    <article className="zn-herecard" {...barwa(dye(venue ?? { id: person.id }, PART_HUE.people))}>
      {/* The face and the name are the person, the sign and its name are the place: two things, two ways. */}
      <button type="button" className="zn-here-in" data-press="" aria-label={person.name} onClick={(event) => { feel('rosnie'); openFriend(person.id, pressOf(event, event.currentTarget)); }}>
        <Twarz who={person} size={68} />
        <strong>{firstName(person.name)}</strong>
      </button>
      {venue ? (
        <button type="button" className="zn-here-venue" data-press="" aria-label={`${venue.name}, ${t('till', { time: f.time(until) })}`} onClick={(event) => { feel('rosnie'); router.push('guest.venue', { venueId: venue.id }, pressOf(event, event.currentTarget)); }}>
          <ZnakLokalu venue={venue} size={40} rim /><span className="zn-here-where"><b>{venue.name}</b><small>{t('till', { time: f.time(until) })}</small></span><Icon name="next" size={20} weight={2.6} />
        </button>
      ) : <p className="zn-here-venue"><Icon name="pin" size={26} weight={2.4} /><span className="zn-here-where"><b>{t('onMap')}</b><small>{t('till', { time: f.time(until) })}</small></span></p>}
      <div className="zn-here-do">
        {sent ? <Button size="small" icon="check" onPress={() => router.push('guest.talk', { talkId: sent.talkId })}>{t('coming', { time: f.time(sent.at) })}</Button>
          : <Button size="small" icon="walk" act={come}>{t('comeAt', { time: f.time(at) })}</Button>}
        <IconButton icon="route" look="soft" label={w('wayTo', { name: firstName(person.name) })} onPress={() => { feel('dotyk'); sheets.open('way', { lat: one.lat, lng: one.lng, name: venue?.name ?? t('onMap'), distanceM: null, person: { id: person.id, name: firstName(person.name) } }); }} />
        <IconButton icon="chat" look="soft" label={t('writeTo', { name: person.name })} onPress={() => { feel('dotyk'); router.push('guest.talk', { talkId }); }} />
      </div>
    </article>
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
export function Outside({ typed, none }: { typed: string; none: boolean }) {
  const t = useT(words);
  const handle = cleanHandle(typed);
  const [asked, setAsked] = useState('');
  const found = useQuery('friends.find', { handle: asked }, { enabled: asked !== '' });
  const mine = asked === handle && asked !== '';
  return (
    <div className="zn-outside">
      {none ? <p className="zn-none">{t('nobodyHere', { word: typed.trim() })}</p> : null}
      {!isHandle(handle) ? (none ? <Button look="soft" icon="share" onPress={() => sheets.open('crew-invite', { kind: 'friend' })}>{t('inviteThem')}</Button> : null)
        : !mine ? <Button look={none ? 'main' : 'soft'} icon="search" onPress={() => { feel('dotyk'); setAsked(handle); }}>{t('lookFor', { handle: `@${handle}` })}</Button>
          : found.status === 'loading' ? <Wait blocks={[0.8]} />
            : found.status === 'error' ? <Trouble error={found.error} height={240} onAgain={() => void found.refetch()} />
              : found.data ? <Found one={found.data} /> : <p className="zn-none" role="status"><b>{t('noNick', { handle: `@${handle}` })}</b>{t('noNickText')}</p>}
    </div>
  );
}
export function Found({ one }: { one: FoundPerson }) {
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
        : <em>{t(state === 'asked' ? 'askedShort' : 'itsYou')}</em>}
    </section>
  );
}

function Alone() {
  const t = useT(words);
  return (
    <section className="zn-alone">
      <h2>{t('alone')}</h2>
      <p>{t('aloneText')}</p>
      <Button icon="plus" onPress={() => sheets.open('crew-invite', { kind: 'friend' })}>{t('addFirst')}</Button>
      <Button look="soft" onPress={() => sheets.open('crew-code', {})}>{t('haveCode')}</Button>
    </section>
  );
}
