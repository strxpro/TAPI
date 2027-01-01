/** Friends who said „Jestem tu” in this very place. One touch tells them when I come. Nobody is measured or followed: they said it themselves. */
import { data, useQuery, useSession } from '../../api';
import type { FriendHere, Id } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Button, Person, TextButton } from '../../kit';
import { useComing } from '../ekipa/go';
import { coming as comingCopy } from '../ekipa/told';
import { copy } from './copy';
import { first } from './InviteCrew';

const MOST = 3;

export function Here({ venue }: { venue: { id: Id } }) {
  const signedIn = Boolean(useSession()?.me);
  const found = useQuery('friends.here', {}, { enabled: signedIn }).data?.friends ?? [];
  const now = data.serverNow();
  const people = found.filter((one) => one.venue?.id === venue.id && Date.parse(one.until) > now).slice(0, MOST);
  return people.length ? <div className="l-here">{people.map((one) => <One key={one.person.id} friend={one} />)}</div> : null;
}

function One({ friend }: { friend: FriendHere }) {
  const t = useT(copy);
  const c = useT(comingCopy);
  const f = useFormat();
  const { person, since } = friend;
  const { at, told, act, never } = useComing(person, friend);
  const name = first(person.name);
  return (
    <div>
      <Person name={person.name} id={person.id} avatar={person.avatar} size={48} silent />
      <span className="l-here-who"><b>{t('hereNow', { name })}</b><small role="status">{!told ? t('hereSince', { time: f.time(since) }) : told.at ? c('knows', { name, time: f.time(told.at) }) : c('knowsHere', { name })}</small></span>
      {!told ? <Button size="small" act={act}>{t('hereCome', { time: f.time(at) })}</Button> : told.at ? <TextButton disabled={never.state === 'busy'} onPress={() => void never.run()}>{never.words ?? c('never')}</TextButton> : null}
    </div>
  );
}
