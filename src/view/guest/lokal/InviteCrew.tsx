/** Who comes along? Friends as faces, an hour the place is open, one button. A crew that is already there gets it with one touch. */
import { useMemo, useRef, useState } from 'react';
import { data, requireSession, toUtc, useQuery, useSession } from '../../api';
import { makeLink, type Id, type Person as Somebody, type TalkCard, type VenueDetail } from '../../api/contract';
import { TEXT } from '../../config/business';
import { share } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Icon, Pasek, Person, PodpisLokalu, say, SheetHead, TextButton, useAct, Wait, Wiersz } from '../../kit';
import { router, sheets } from '../../shell/app';
import { hasScreen } from '../../shell/routes';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { Leaf } from './Leaf';
import { useWhom } from './OfferBlock';
import { Trouble } from './parts';
import { soon, type Meeting } from './soon';
import './lokal.css';

const CREWS = 4;
const HURRY_MS = 700;
export const first = (name: string): string => name.trim().split(/\s+/)[0] ?? name;

/** An evening has its own screen until every conversation shares one. */
export const screenOf = (talk: { id: Id; evening: boolean }) =>
  talk.evening ? () => router.push('guest.room', { roomId: talk.id }) : hasScreen('guest.talk') ? () => router.push('guest.talk', { talkId: talk.id }) : null;

export default function InviteCrew({ params, close }: SheetProps<'venue-invite'>) {
  const venue = useQuery('venues.get', { venueId: params.venueId });
  if (venue.status === 'error') return <Trouble error={venue.error} onAgain={venue.refetch} what="thing" />;
  if (venue.status !== 'ready') return <Wait blocks={[0.6, 1.4]} />;
  return <Invite venue={venue.data} picked={params.who} close={() => close()} />;
}

function Invite({ venue, picked, close }: { venue: VenueDetail; picked?: readonly Id[]; close(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const signedIn = Boolean(useSession()?.me);
  const friends = useQuery('friends.list', {}, { enabled: signedIn });
  const talks = useQuery('talks.list', {}, { enabled: signedIn }).data?.items;
  const [who, setWho] = useState<ReadonlySet<Id>>(() => new Set(picked));
  const times = useMemo(() => soon({ ...venue, known: venue.open.why !== 'no_hours' }, data.serverNow()), [venue]);
  const [at, setAt] = useState(() => Math.max(0, times.findIndex(({ time }) => time >= '18:00')));
  const when = times[at] ?? null;
  const now = data.serverNow();
  // As it was when the sheet opened: what is being made here must not push the button away from under the finger.
  const before = useRef(talks);
  before.current ??= talks;
  const crews = (before.current ?? []).filter((one) => one.kind === 'crew' || (one.evening && Date.parse(one.evening.revealAt) > now)).slice(0, CREWS);
  const people = friends.data ?? [];
  const chosen = people.filter((one) => who.has(one.id));

  /** What is done stays done: after a broken connection the next touch goes on from there, and nobody is asked twice. */
  const done = useRef(new Map<string, unknown>());
  const once = async <T,>(key: string, work: () => Promise<{ ok: boolean; error?: unknown; value?: T }>): Promise<T> => {
    if (done.current.has(key)) return done.current.get(key) as T;
    const answer = await work();
    if (!answer.ok) throw answer.error ?? new Error(key);
    done.current.set(key, answer.value);
    return answer.value as T;
  };
  // Only what this place really gives a whole table; without it nothing is promised.
  const gift = venue.offers.find((one) => one.audience?.type === 'crew');
  const whom = useWhom(gift ?? {});
  const open = (talk: { id: Id; evening: boolean }) => {
    const go = screenOf(talk);
    close();
    go?.();
  };

  const ask = useAct(async () => {
    const [one, ...more] = chosen;
    if (!one || !when) return false;
    const key = [...who].sort().join();
    if (!more.length) {
      const talk = await once(`pair-${key}`, () => data.write('talks.openPair', { personId: one.id }, { reason: 'crew' }));
      await once(`venue-${key}`, () => data.write('talks.send', { talkId: talk.id, content: { type: 'venue', venueId: venue.id } }));
      await once(`words-${key}-${when.date}-${when.time}`, () => data.write('talks.send', { talkId: talk.id, content: { type: 'text', text: t(when.tomorrow ? 'goTextTomorrow' : 'goText', { time: f.time(when.time) }) } }));
      setTimeout(() => open({ id: talk.id, evening: false }), READ_MS);
      return true;
    }
    const room = await once(`room-${key}`, () => data.write('rooms.create', { name: `${venue.name}, ${f.time(when.time)}`.slice(0, TEXT.roomName), startsAt: toUtc(when.date, when.time, venue.timezone) }, { reason: 'crew' }));
    await once(`people-${key}`, () => data.write('talks.addPeople', { talkId: room.id, personIds: chosen.map(({ id }) => id) }));
    await once(`venue-${key}`, () => data.write('rooms.send', { roomId: room.id, content: { type: 'venue', venueId: venue.id } }));
    // The place stands first under „Dokąd idziemy?”, the others may still choose another one.
    await once(`vote-${key}`, () => data.write('rooms.vote', { roomId: room.id, venueId: venue.id }));
    setTimeout(() => open({ id: room.id, evening: true }), READ_MS);
    return true;
  }, { done: t('goSent'), back: false });

  /** Another day, a name: the evening is made in its own sheet, and the place and the people go there. */
  const another = async () => {
    const made = await requireSession(() => sheets.ask('crew-new', {}), 'crew');
    if (!made) return;
    const joined = !chosen.length || (await data.write('talks.addPeople', { talkId: made.roomId, personIds: chosen.map(({ id }) => id) })).ok;
    const sent = await data.write('rooms.send', { roomId: made.roomId, content: { type: 'venue', venueId: venue.id } });
    if (sent.ok) await data.write('rooms.vote', { roomId: made.roomId, venueId: venue.id });
    if (!sent.ok || !joined) say(t('notSent', { name: venue.name }), { urgent: true });
    open({ id: made.roomId, evening: true });
  };

  return (
    <Leaf hue={venue}>
      <SheetHead title={t('goWho')} />
      <PodpisLokalu venue={venue} size={44} />
      {!signedIn ? <p className="l-none">{t('goSignIn')}</p>
        : friends.status === 'loading' ? <Wait blocks={[0.8]} />
          : friends.status === 'error' ? <Trouble error={friends.error} onAgain={friends.refetch} what="thing" />
            : people.length ? <Faces people={people} who={who} onWho={(next) => { ask.reset(); setWho(next); }} />
              : <p className="l-none">{t('goNobody')}</p>}
      {people.length && when ? (
        <>
          <Pasek label={t('goHour')} height={50} value={String(at)} onChange={(next) => { ask.reset(); setAt(Number(next)); }} options={times.map((one, i) => ({ id: String(i), name: one.tomorrow ? t('goTomorrow', { time: f.time(one.time) }) : f.time(one.time) }))} />
          <Button icon="people" act={ask} disabled={!chosen.length}>{chosen.length ? t(when.tomorrow ? 'goAskTomorrow' : 'goAsk', { time: f.time(when.time) }) : t('goPick')}</Button>
        </>
      ) : null}
      {!signedIn ? <Button onPress={() => void requireSession(() => undefined, 'crew')}>{t('signIn')}</Button>
        : friends.status === 'ready' && !people.length ? <Button icon="plus" onPress={() => sheets.open('crew-invite', { kind: 'friend' })}>{t('goAdd')}</Button> : null}
      {gift ? (
        <div className="l-rows">
          <Wiersz hue={venue} kind={venue.kind} picture={gift.photo ?? venue.cover} arrow {...(whom && { sub: whom })} onPress={() => sheets.open('offer', { offerId: gift.id, venueId: venue.id })}>{f.pick(gift.title)}</Wiersz>
        </div>
      ) : null}
      <Button look="soft" icon="share" onPress={() => void share({ text: venue.name, url: makeLink('venue', venue.slug) })}>{t('goLink')}</Button>
      {crews.length ? <div className="l-rows">{crews.map((talk) => <Crew key={talk.id} talk={talk} venue={venue} when={when} onOpen={open} />)}</div> : null}
      {signedIn ? <div className="l-end"><TextButton onPress={() => void another()}>{t('goOther')}</TextButton></div> : null}
    </Leaf>
  );
}

/** Long enough to read „Zaproszenie poszło”, too short to wait. */
const READ_MS = 700;

function Faces({ people, who, onWho }: { people: readonly Somebody[]; who: ReadonlySet<Id>; onWho(next: ReadonlySet<Id>): void }) {
  const t = useT(copy);
  return (
    <div className="l-faces" role="group" aria-label={t('goPick')} data-some={who.size ? '' : undefined}>
      {people.map((one) => {
        const on = who.has(one.id);
        return (
          <button
            key={one.id} type="button" data-press="" aria-pressed={on}
            onClick={() => {
              const next = new Set(who);
              if (!next.delete(one.id)) next.add(one.id);
              feel(on ? 'dotyk' : 'wybor');
              onWho(next);
            }}
          >
            <span><Person name={one.name} id={one.id} avatar={one.avatar} size={62} silent />{on ? <i className="k-pop"><Icon name="check" size={15} weight={2.8} /></i> : null}</span>
            <b>{first(one.name)}</b>
          </button>
        );
      })}
      <button type="button" data-press="" data-add="" onClick={() => { feel('dotyk'); sheets.open('crew-invite', { kind: 'friend' }); }}><span><Icon name="plus" size={24} weight={2.2} /></span><b>{t('goFriend')}</b></button>
    </div>
  );
}

/** A crew or an evening that is already there. The first touch sends it, the next one opens the conversation. */
function Crew({ talk, venue, when, onOpen }: { talk: TalkCard; venue: VenueDetail; when: Meeting | null; onOpen(talk: { id: Id; evening: boolean }): void }) {
  const t = useT(copy);
  const f = useFormat();
  const sent = useRef(0);
  const evening = talk.evening !== null;
  const give = useAct(async () => {
    const card = await data.write('talks.send', { talkId: talk.id, content: { type: 'venue', venueId: venue.id } }, { reason: 'crew' });
    // An evening has its own hour. A crew is asked about one.
    if (card.ok && !evening && when) await data.write('talks.send', { talkId: talk.id, content: { type: 'text', text: t(when.tomorrow ? 'goTextTomorrow' : 'goText', { time: f.time(when.time) }) } });
    if (card.ok) sent.current = performance.now();
    return card;
  }, { back: false });
  const done = give.state === 'done';
  return (
    <Wiersz
      start={<span className="l-crew">{talk.faces.slice(0, 2).map((one) => <Person key={one.id} name={one.name} id={one.id} avatar={one.avatar} size={36} silent />)}{talk.faces.length ? null : <Icon name="people" size={22} />}</span>}
      sub={talk.evening ? f.moment(talk.evening.startsAt, { now: data.serverNow() }) : t('people', { count: talk.members })}
      end={done ? <span className="l-sent k-pop"><Icon name="check" size={14} weight={2.8} />{t('goGiven')}</span> : give.state === 'idle' ? <Icon name="arrow" size={20} weight={2.1} /> : give.words}
      label={done ? `${talk.name}, ${t('goOpen')}` : t('goGive', { name: talk.name })}
      onPress={() => {
        if (!done) return void give.run();
        // The second tap of a hurried finger must not open what it has just sent to.
        if (performance.now() - sent.current > HURRY_MS && screenOf({ id: talk.id, evening })) onOpen({ id: talk.id, evening });
      }}
    >{talk.name}</Wiersz>
  );
}
