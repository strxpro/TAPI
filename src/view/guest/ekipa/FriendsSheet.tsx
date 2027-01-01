/** Who sees what of me, whom I keep away, and who has come by my invitation. The list of friends itself is on the tab. */
import { useMutation, useQuery, useSession } from '../../api';
import type { Person as Somebody, Privacy } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { feel, Person, say, SheetHead, SwitchRow, TextButton, Wait, type IconName } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { Gap, Refusal, useWords } from './parts';
import { words } from './words';

type Switch = Extract<keyof Privacy, 'friendsSeeVisits' | 'friendsSeePlaces' | 'inFriendsRanking'>;
const SWITCHES: readonly { key: Switch; icon: IconName; name: 'seeVisits' | 'seePlaces' | 'inRanking'; sub: 'seeVisitsText' | 'seePlacesText' | 'inRankingText' }[] = [
  { key: 'friendsSeeVisits', icon: 'pin', name: 'seeVisits', sub: 'seeVisitsText' },
  { key: 'friendsSeePlaces', icon: 'route', name: 'seePlaces', sub: 'seePlacesText' },
  { key: 'inFriendsRanking', icon: 'crown', name: 'inRanking', sub: 'inRankingText' },
];

export default function FriendsSheet({ close }: SheetProps<'crew-friends'>) {
  const t = useT(words);
  const f = useFormat();
  const g = useWords();
  const me = useSession()?.me;
  const blocked = useQuery('friends.blocked');
  const hidden = useQuery('moments.hidden');
  const invited = useQuery('friends.invited');
  const update = useMutation('profile.update', {
    optimistic: (change, { privacy }) => change('session.get', (session) => (session.me ? { ...session, me: { ...session.me, privacy: { ...session.me.privacy, ...privacy } } } : session)),
  });
  const unblock = useMutation('friends.unblock', { onSuccess: () => { feel('klocek'); say(g.done.undone); } });
  const show = useMutation('moments.setHidden', { onSuccess: () => { feel('klocek'); say(g.done.undone); } });
  if (!me) return <Wait rows={4} />;
  const people = (title: string, list: readonly Somebody[], word: string, busy: boolean, run: (id: string) => void) => (list.length ? (
    <section className="zn-sheetpart">
      <h2>{title}</h2>
      <ul>{list.map(({ id, name, avatar }) => <li key={id}><Person name={name} id={id} avatar={avatar} size={42} silent /><b>{name}</b><TextButton disabled={busy} label={`${word}: ${name}`} onPress={() => run(id)}>{word}</TextButton></li>)}</ul>
    </section>
  ) : null);
  return (
    <>
      <SheetHead title={t('privacy')} onClose={() => close()} />
      <Gap>
        {SWITCHES.map(({ key, icon, name, sub }) => (
          <SwitchRow key={key} icon={icon} sub={t(sub)} value={me.privacy[key] ?? true} disabled={update.busy} onChange={(next) => void update.run({ privacy: { [key]: next } })}>{t(name)}</SwitchRow>
        ))}
        <Refusal error={update.error ?? unblock.error ?? show.error} />
        {people(t('hiddenFrom'), hidden.data ?? [], t('showAgain'), show.busy, (personId) => void show.run({ personId, hidden: false }))}
        {people(t('blocked'), blocked.data ?? [], g.buttons.unblock, unblock.busy, (personId) => void unblock.run({ personId }))}
        {invited.data?.length ? (
          <section className="zn-sheetpart">
            <h2>{t('cameByMe')}</h2>
            <ul>{invited.data.map(({ person, since, visited }) => <li key={person.id}><Person name={person.name} id={person.id} avatar={person.avatar} size={42} silent /><span><b>{person.name}</b><small>{visited ? t('hasBeen') : t('since', { date: f.date(since) })}</small></span></li>)}</ul>
          </section>
        ) : null}
      </Gap>
    </>
  );
}
