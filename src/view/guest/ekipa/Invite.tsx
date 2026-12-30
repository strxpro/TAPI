import { useEffect, useState, type ReactNode } from 'react';
import type { BizVenueRef, Friend } from '../../api/contract';
import { isApiError, useMutation, useQuery } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { counted } from '../../i18n/glossary';
import { Button, feel, Icon, Person, Photo, Screen, Wait, type Press } from '../../kit';
import { router, sheets, worlds } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { cap, firstName, Refusal, serverNow, Trouble, useWords } from './parts';

/** An opened invitation: who, to what, and one button. Works before signing in; joining asks for the account. */
export default function Invite({ params }: ScreenProps<'guest.invite'>) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const words = useWords();
  const { kind, code } = params;
  const preview = useQuery('invites.preview', { kind, code });
  const [done, setDone] = useState<{ friend: Friend } | { venue: BizVenueRef } | null>(null);
  const accept = useMutation('friends.accept', { reason: 'crew' });
  const joinRoom = useMutation('rooms.join', { reason: 'crew' });
  const joinTeam = useMutation('biz.team.join', { reason: 'venue' });
  const busy = accept.busy || joinRoom.busy || joinTeam.busy;
  const error = accept.error ?? joinRoom.error ?? joinTeam.error;
  const leave = () => (router.nav.stacks['guest.crew'].length > 1 ? router.back() : router.select('guest.city'));

  if (done) return <Joined done={done} />;
  if (preview.status === 'loading') return <Screen onClose={leave} left=" "><Wait blocks={[1.6, 0.6, 0.4]} /></Screen>;

  const own = isApiError(error, 'conflict');
  const refused = own ? null : isApiError(error, 'not_found') || isApiError(error, 'expired') ? error : preview.error;
  if (own) {
    return (
      <Screen onClose={leave} left=" " footer={<Button icon="share" onPress={() => { leave(); sheets.open('crew-invite', { kind: 'friend' }); }}>{t('sendLink')}</Button>}>
        <Card face={<span className="cr-sign"><Icon name="share" size={34} /></span>} title={t('ownTitle')}>{t('ownText')}</Card>
      </Screen>
    );
  }
  if (refused || !preview.data) {
    const late = isApiError(refused, 'expired');
    if (!late && !isApiError(refused, 'not_found') && !isApiError(refused, 'invalid')) return <Screen onClose={leave} left=" "><Trouble error={refused} onAgain={() => void preview.refetch()} /></Screen>;
    const room = kind === 'room';
    return (
      <Screen onClose={leave} left=" " footer={<Button onPress={leave}>{t('city')}</Button>}>
        <Card face={<span className="cr-sign"><Icon name={late ? 'clock' : 'info'} size={34} /></span>} title={late ? t(room ? 'lateRoomTitle' : 'lateTitle') : t('goneTitle')}>{t(late ? (room ? 'lateRoom' : 'lateText') : room ? 'goneRoom' : 'goneText')}</Card>
      </Screen>
    );
  }

  const it = preview.data;
  const join = async () => {
    if (it.kind === 'friend') {
      const answer = await accept.run({ code });
      if (answer.ok) setDone({ friend: answer.value });
    } else if (it.kind === 'room') {
      const answer = await joinRoom.run({ code });
      if (!answer.ok) return;
      feel('zgoda');
      router.replace('guest.room', { roomId: answer.value.id });
    } else {
      const answer = await joinTeam.run({ code });
      if (answer.ok) setDone({ venue: answer.value });
    }
  };
  return (
    <Screen onClose={leave} left=" " footer={<><Refusal error={error} /><Button arrow busy={busy} onPress={() => void join()}>{words.buttons.join}</Button></>}>
      {it.kind === 'friend' ? <Card face={<Person name={firstName(it.name)} avatar={it.avatar} size={104} silent />} title={firstName(it.name)}>{t('invites')}</Card>
        : it.kind === 'room' ? <Card face={<Person name={firstName(it.host)} size={104} silent />} over={t('invitesRoom', { name: firstName(it.host) })} title={it.room}>{cap(f.moment(it.startsAt, { now: serverNow() }))}, {counted(locale, it.members, 'person')}</Card>
          : <Card face={it.venue.cover ? <span className="cr-cover-photo"><Photo photo={it.venue.cover} /></span> : <span className="cr-sign"><Icon name="shop" size={34} /></span>} over={t('team')} title={it.venue.name}>{words.role[it.role]}</Card>}
    </Screen>
  );
}

/** One thing in the middle of the screen: who, what and a sentence. */
function Card({ face, over, title, children }: { face: ReactNode; over?: string; title: string; children: ReactNode }) {
  return (
    <div className="cr-card">
      <div className="cr-card-face">{face}</div>
      {over ? <p className="cr-over">{over}</p> : null}
      <h1>{title}</h1>
      <p>{children}</p>
    </div>
  );
}

function Joined({ done }: { done: { friend: Friend } | { venue: BizVenueRef } }) {
  const t = useT(copy);
  useEffect(() => feel('zgoda'), []);
  const friend = 'friend' in done ? done.friend : null;
  const on = (press: Press) => {
    if (friend) return router.select('guest.crew');
    if ('venue' in done) {
      worlds.setVenue(done.venue.id);
      void worlds.enter('biz', { origin: press.point });
    }
  };
  return (
    <Screen left=" " nav={false} footer={<Button arrow onPress={on}>{friend ? t('toCrew') : t('openVenue')}</Button>}>
      <Card face={<span className="cr-sign" data-yes=""><Icon name="check" size={40} weight={2.4} /></span>} title={friend ? t('joined') : t('teamDone')}>{friend ? `${firstName(friend.name)}. ${t('joinedText')}` : 'venue' in done ? done.venue.name : ''}</Card>
    </Screen>
  );
}
