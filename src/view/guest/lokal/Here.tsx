/** Friends who said „Jestem tu” in this very place. One touch tells them when I come. Nobody is measured or followed: they said it themselves. */
import { useRef } from 'react';
import { data, minutesOnFoot, useQuery, useSession } from '../../api';
import type { FriendHere, Id } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Button, Person, useAct } from '../../kit';
import { copy } from './copy';
import { first, screenOf } from './InviteCrew';
import { useMetres } from './parts';

const MOST = 3;
const MINUTE = 60_000;
/** When the phone does not say how far it is, and farther than anybody walks. */
const USUAL = { min: 30, walk: 45 } as const;

export function Here({ venue }: { venue: { id: Id; lat: number; lng: number; distanceM?: number | null } }) {
  const signedIn = Boolean(useSession()?.me);
  const found = useQuery('friends.here', {}, { enabled: signedIn }).data?.friends ?? [];
  const metres = useMetres(venue);
  const now = data.serverNow();
  const people = found.filter((one) => one.venue?.id === venue.id && Date.parse(one.until) > now).slice(0, MOST);
  if (!people.length) return null;
  const walk = metres === null ? USUAL.min : minutesOnFoot(metres);
  const on = walk > USUAL.walk ? USUAL.min : walk;
  // To the next full five minutes: „Będę o 14:20”, not 14:17.
  const arrive = Math.ceil((now + on * MINUTE) / (5 * MINUTE)) * 5 * MINUTE;
  return <div className="l-here">{people.map((one) => <One key={one.person.id} friend={one} arrive={arrive} />)}</div>;
}

function One({ friend: { person, since }, arrive }: { friend: FriendHere; arrive: number }) {
  const t = useT(copy);
  const f = useFormat();
  const talk = useRef<Id | null>(null);
  // The hour that was sent stays on the button while the clock goes on.
  const said = useRef(arrive);
  const come = useAct(async () => {
    said.current = arrive;
    const done = await data.write('friends.comeOver', { personId: person.id, arriveAt: new Date(arrive).toISOString() }, { reason: 'crew' });
    if (done.ok) talk.current = done.value.talkId;
    return done;
  }, { back: false });
  const sent = come.state === 'done';
  const open = () => talk.current && screenOf({ id: talk.current, evening: false })?.();
  return (
    <div>
      <Person name={person.name} id={person.id} avatar={person.avatar} size={48} silent />
      <span className="l-here-who"><b>{t('hereNow', { name: first(person.name) })}</b><small>{sent ? t('hereTold', { time: f.time(new Date(said.current).toISOString()) }) : t('hereSince', { time: f.time(since) })}</small></span>
      {sent ? <Button size="small" look="soft" icon="check" onPress={open}>{t('goGiven')}</Button> : <Button size="small" act={come}>{t('hereCome', { time: f.time(new Date(arrive).toISOString()) })}</Button>}
    </div>
  );
}
