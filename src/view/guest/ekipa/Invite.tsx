/** An opened invitation: who, to what, and one button. Works before signing in; joining asks for the account. */
import { useEffect, useState, type ReactNode } from 'react';
import { isApiError, useMutation, useQuery } from '../../api';
import type { BizVenueRef, Friend } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { counted } from '../../i18n/glossary';
import { Button, feel, Icon, IconButton, Nazwa, Person, PIN, pinPath, Screen, Wait, ZnakLokalu, type IconName, type Press } from '../../kit';
import { router, sheets, worlds } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa, hueFor } from '../../theme';
import { copy } from './copy';
import { openFriend } from './go';
import { cap, firstName, Refusal, serverNow, Trouble, useWords } from './parts';
import './ekipa.css';
import { words as own } from './words';

const FACE = 196;

export default function Invite({ params, entryKey }: ScreenProps<'guest.invite'>) {
  const t = useT(copy);
  const n = useT(own);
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
  const it = preview.data;
  const hue = done ? 166 : it?.kind === 'team' ? hueFor(it.venue) : it?.kind === 'room' ? 232 : 293;
  useLight(entryKey, hue);
  useEffect(() => { if (done) feel('zgoda'); }, [done]);
  const page = (body: ReactNode, foot?: ReactNode) => (
    <div className="zn zn-invite" {...barwa(hue)}>
      <Screen ground="full" footer={foot}>
        <header className="zn-fbar"><IconButton icon="close" look="ink" label={words.buttons.close} onPress={() => { feel('cofnij'); void leave(); }} /></header>
        {body}
      </Screen>
    </div>
  );

  if (done) {
    const friend = 'friend' in done ? done.friend : null;
    const on = (press: Press) => {
      if (friend) { router.select('guest.crew'); return openFriend(friend.id, press); }
      if ('venue' in done) { worlds.setVenue(done.venue.id); void worlds.enter('biz', { origin: press.point }); }
    };
    return page(
      <One face={friend ? <Person name={friend.name} id={friend.id} avatar={friend.avatar} size={Math.ceil(FACE * PIN)} silent /> : <Icon name="check" size={84} weight={2.6} />} title={friend ? firstName(friend.name) : 'venue' in done ? done.venue.name : ''}>{friend ? `${t('joined')}. ${t('joinedText')}` : t('teamDone')}</One>,
      <><Button arrow onPress={on}>{friend ? n('openPage') : t('openVenue')}</Button>{friend ? <Button look="soft" onPress={() => router.select('guest.crew')}>{t('toCrew')}</Button> : null}</>,
    );
  }
  if (preview.status === 'loading') return page(<Wait blocks={[2.4, 0.6]} />);

  if (isApiError(error, 'conflict')) return page(<Sign icon="share" title={t('ownTitle')}>{t('ownText')}</Sign>, <Button icon="share" onPress={() => { leave(); sheets.open('crew-invite', { kind: 'friend' }); }}>{t('sendLink')}</Button>);
  const refused = isApiError(error, 'not_found') || isApiError(error, 'expired') ? error : preview.error;
  if (refused || !it) {
    const late = isApiError(refused, 'expired');
    if (!late && !isApiError(refused, 'not_found') && !isApiError(refused, 'invalid')) return page(<Trouble error={refused} onAgain={() => void preview.refetch()} />);
    const room = kind === 'room';
    return page(<Sign icon={late ? 'clock' : 'search'} title={late ? t(room ? 'lateRoomTitle' : 'lateTitle') : t('goneTitle')}>{t(late ? (room ? 'lateRoom' : 'lateText') : room ? 'goneRoom' : 'goneText')}</Sign>, <Button onPress={leave}>{t('city')}</Button>);
  }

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
  return page(
    it.kind === 'friend' ? <One face={<Person name={it.name} avatar={it.avatar} size={Math.ceil(FACE * PIN)} silent />} title={firstName(it.name)}>{t('invites')}</One>
      : it.kind === 'room' ? <One face={<Person name={it.host} size={Math.ceil(FACE * PIN)} silent />} title={it.room}>{t('invitesRoom', { name: firstName(it.host) })}<br />{cap(f.moment(it.startsAt, { now: serverNow() }))}, {counted(locale, it.members, 'person')}</One>
        : <One bare face={<ZnakLokalu venue={it.venue} size={150} rim />} title={it.venue.name}>{t('team')}, {words.role[it.role]}</One>,
    <><Refusal error={error} /><Button arrow busy={busy} onPress={() => void join()}>{words.buttons.join}</Button></>,
  );
}

/** One thing in the middle of the screen: a face in our pin, a name as big as it gets and a sentence. */
function One({ face, title, bare = false, children }: { face: ReactNode; title: string; bare?: boolean; children: ReactNode }) {
  return (
    <section className="zn-one">
      {bare ? face : <span className="zn-one-face" style={{ width: FACE, height: FACE * PIN, clipPath: `path('${pinPath(FACE)}')` }}>{face}</span>}
      <Nazwa as="h1" max={78} lines={3}>{title}</Nazwa>
      <p>{children}</p>
    </section>
  );
}
const Sign = ({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) => <One face={<Icon name={icon} size={76} weight={2.3} />} title={title}>{children}</One>;
