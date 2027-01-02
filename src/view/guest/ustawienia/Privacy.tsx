/** „Kto Cię widzi”: what friends see, who may ask, and who is blocked. */
import { useRef } from 'react';
import { useMutation, useQuery, useSession } from '../../api';
import type { Person as PersonData, Privacy as PrivacyData } from '../../api/contract';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { feel, PageHead, Person, say, Screen, SwitchRow, TextButton } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Pomagaj } from '../rejestracja/Pomagaj';
import { Here } from './Card';
import { copy } from './copy';
import { Enter, Group, Row, sayWhy, useStanding, useWish } from './parts';

/** What a new account starts with. */
const START: Required<PrivacyData> = { friendsSeeVisits: false, inFriendsRanking: true, findableByHandle: true, friendsSeePlaces: true };

function Switches() {
  const t = useT(copy);
  const me = useSession()?.me;
  const update = useMutation('profile.update');
  const [now, wish] = useWish<Required<PrivacyData>>({ ...START, ...me?.privacy }, async (privacy) => {
    const done = await update.run({ privacy });
    if (!done.ok) sayWhy(done.error);
    return done.ok;
  });
  return (
    <Group>
      <SwitchRow sub={t(now.friendsSeeVisits ? 'friendsSeeOn' : 'friendsSeeOff')} value={now.friendsSeeVisits} onChange={(friendsSeeVisits) => wish({ ...now, friendsSeeVisits })}>{t('friendsSeeLabel')}</SwitchRow>
      <SwitchRow sub={t(now.friendsSeePlaces ? 'placesOn' : 'placesOff')} value={now.friendsSeePlaces} onChange={(friendsSeePlaces) => wish({ ...now, friendsSeePlaces })}>{t('places')}</SwitchRow>
      <SwitchRow sub={t(now.inFriendsRanking ? 'rankingOn' : 'rankingOff')} value={now.inFriendsRanking} onChange={(inFriendsRanking) => wish({ ...now, inFriendsRanking })}>{t('rankingLabel')}</SwitchRow>
      <SwitchRow sub={t(!me?.handle ? 'findableNone' : now.findableByHandle ? 'findableOn' : 'findableOff')} disabled={!me?.handle} value={Boolean(me?.handle) && now.findableByHandle} onChange={(findableByHandle) => wish({ ...now, findableByHandle })}>{t('findable')}</SwitchRow>
      {me?.handle ? null : <Row icon="user" onPress={(press) => router.push('guest.profile', { at: 'handle' }, press)}>{t('yours')}</Row>}
    </Group>
  );
}

function Blocked() {
  const t = useT(copy);
  const words = glossary[useLocale()].buttons;
  const list = useQuery('friends.blocked');
  const unblock = useMutation('friends.unblock');
  const free = async (person: PersonData) => {
    const done = await unblock.run({ personId: person.id });
    if (done.ok) {
      feel('zgoda');
      say(t('unblocked', { name: person.name }));
    } else sayWhy(done.error);
  };
  if (list.status === 'loading') return null;
  if (list.status === 'error') return <Group title={t('blocked')}><Row icon="refresh" sub={t('nAgain')} onPress={list.refetch}>{t('blockedFailed')}</Row></Group>;
  if (!list.data.length) return null;
  return (
    <Group title={t('blocked')}>
      {list.data.map((person) => (
        <div key={person.id} className="u-row">
          <Person name={person.name} id={person.id} avatar={person.avatar} size={44} silent />
          <span className="u-row-main"><b>{person.name}</b></span>
          <TextButton label={`${words.unblock} ${person.name}`} disabled={unblock.busy} onPress={() => void free(person)}>{words.unblock}</TextButton>
        </div>
      ))}
    </Group>
  );
}

export default function Privacy({ entryKey, active }: ScreenProps<'guest.privacy'>) {
  const t = useT(copy);
  const standing = useStanding();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  return (
    <Screen scroll scrollRef={box} onClose={() => router.back()}>
      <PageHead bar={false} title={t('whoSees')} />
      <div className="me-card">
        {standing === 'stranger' || standing === 'terms' ? <><p className="me-lead">{t('privacyStranger')}</p><Enter /></> : null}
        {standing === 'ready' ? <><Switches /><Blocked /></> : null}
        <Group><Here active={active} /></Group>
        <Group><Pomagaj /></Group>
        <Group title={t('documents')}>
          {standing !== 'stranger' && standing !== 'unknown' ? <Row icon="download" hue={172} sub={t('myDataText')} onPress={(press) => router.push('guest.account', {}, press)}>{t('myDataTitle')}</Row> : null}
          <Row icon="doc" hue={250} onPress={() => sheets.open('legal', { doc: 'privacy' })}>{t('policy')}</Row>
        </Group>
      </div>
    </Screen>
  );
}
