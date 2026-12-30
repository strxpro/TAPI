import { useEffect, useRef, useState } from 'react';
import type { BizVenueRef, Friend } from '../../api/contract';
import { isApiError, useMutation, useQuery } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { counted } from '../../i18n/glossary';
import { Block, feel, Person, Photo, Screen, Stack, Text, toneFor, Wait, Word, type BlockHandle, type Press, type Tone } from '../../kit';
import { calm, SPRINGS } from '../../motion';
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
  if (preview.status === 'loading') return <Screen onClose={leave} left=" "><Wait blocks={[2.6, 1]} /></Screen>;

  const own = isApiError(error, 'conflict');
  const refused = own ? null : isApiError(error, 'not_found') || isApiError(error, 'expired') ? error : preview.error;
  if (own) {
    return (
      <Screen onClose={leave} left=" ">
        <Stack>
          <Block tone="lime" grow={2.4}><Word heading={1} valign="middle">{t('ownTitle')}</Word><Text>{t('ownText')}</Text></Block>
          <Block tone="active" onPress={() => { leave(); sheets.open('crew-invite', { kind: 'friend' }); }}><Word align="middle" valign="middle">{t('sendLink')}</Word></Block>
        </Stack>
      </Screen>
    );
  }
  if (refused || !preview.data) {
    const late = isApiError(refused, 'expired');
    if (!late && !isApiError(refused, 'not_found') && !isApiError(refused, 'invalid')) return <Screen onClose={leave} left=" "><Trouble error={refused} onAgain={() => void preview.refetch()} /></Screen>;
    const room = kind === 'room';
    return (
      <Screen onClose={leave} left=" ">
        <Stack>
          <Block grow={2.4}>
            <Word heading={1} valign="middle">{late ? t(room ? 'lateRoomTitle' : 'lateTitle') : t('goneTitle')}</Word>
            <Text>{t(late ? (room ? 'lateRoom' : 'lateText') : room ? 'goneRoom' : 'goneText')}</Text>
          </Block>
          <Block tone="active" onPress={leave}><Word align="middle" valign="middle">{t('city')}</Word></Block>
        </Stack>
      </Screen>
    );
  }

  const it = preview.data;
  const tone: Tone = it.kind === 'friend' ? toneFor(it.name) : it.kind === 'room' ? toneFor(it.room) : toneFor(it.venue.id);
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
    <Screen onClose={leave} left={it.kind === 'room' ? cap(f.moment(it.startsAt, { now: serverNow() })) : ' '}>
      <Stack>
        <Block tone={tone} grow={2.6} pad="22px">
          {it.kind === 'friend' ? <Person name={it.name} avatar={it.avatar} tone="flip" size={104} silent /> : null}
          {it.kind === 'team' ? <Photo photo={it.venue.cover} shape="soft" grow={1.2} radius={24} /> : null}
          {it.kind === 'room' ? <Text>{t('invitesRoom', { name: it.host })}</Text> : null}
          <Word heading={1} valign="middle">{it.kind === 'friend' ? firstName(it.name) : it.kind === 'room' ? it.room : it.venue.name}</Word>
          <Text>{it.kind === 'friend' ? t('invites') : it.kind === 'room' ? counted(locale, it.members, 'person') : words.role[it.role]}</Text>
        </Block>
        <Block tone="active" grow={0.9} className={busy ? 'k-breathe' : ''} disabled={busy} onPress={() => void join()}><Word align="middle" valign="middle">{words.buttons.join}</Word></Block>
        {error ? <Refusal error={error} /> : null}
      </Stack>
    </Screen>
  );
}

function Joined({ done }: { done: { friend: Friend } | { venue: BizVenueRef } }) {
  const t = useT(copy);
  const big = useRef<BlockHandle>(null);
  useEffect(() => {
    feel('zgoda');
    if (calm()) return;
    big.current?.hit(160, 160, 160, 160);
    big.current?.scale(1.12, SPRINGS.press);
    const timer = setTimeout(() => big.current?.scale(1, SPRINGS.release), 160);
    return () => clearTimeout(timer);
  }, []);
  const friend = 'friend' in done ? done.friend : null;
  const on = (press: Press) => {
    if (friend) return router.select('guest.crew');
    if ('venue' in done) {
      worlds.setVenue(done.venue.id);
      void worlds.enter('biz', { origin: press.point });
    }
  };
  return (
    <Screen left=" ">
      <Stack>
        <Block ref={big} tone={friend ? toneFor(friend.id) : 'biz'} grow={2.6} pad="22px">
          <Word heading={1} valign="middle">{friend ? t('joined') : t('teamDone')}</Word>
          <Text>{friend ? `${firstName(friend.name)}. ${t('joinedText')}` : 'venue' in done ? done.venue.name : ''}</Text>
        </Block>
        <Block tone="active" grow={0.9} onPress={on}><Word align="middle" valign="middle">{friend ? t('toCrew') : t('openVenue')}</Word></Block>
      </Stack>
    </Screen>
  );
}
