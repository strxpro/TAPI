import { useState } from 'react';
import type { Friend, RoomCard } from '../../api/contract';
import { requireSession, useQuery, useSession } from '../../api';
import { useT } from '../../i18n/core';
import { Button, PageHead, Screen, Segments, Wait } from '../../kit';
import { sheets } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { newEvening } from './evening';
import { isOut, Live } from './Live';
import { serverNow, Trouble } from './parts';
import { Ranks } from './Ranks';
import { Talks } from './Talks';

type Part = 'ranking' | 'live' | 'chat';

export default function Crew({ active }: ScreenProps<'guest.crew'>) {
  const session = useSession();
  const inside = Boolean(session?.me?.termsAccepted);
  const rooms = useQuery('rooms.mine', {}, { enabled: inside });
  const friends = useQuery('friends.list', {}, { enabled: inside });

  if (session && !inside) return <Nobody signedOut />;
  if (!session || rooms.status === 'loading' || friends.status === 'loading') return <Screen><Wait blocks={[0.9, 0.5, 0.8, 0.8, 0.8]} /></Screen>;
  if (rooms.status === 'error' || friends.status === 'error') {
    return <Screen><Trouble error={rooms.error ?? friends.error} onAgain={() => { void rooms.refetch(); void friends.refetch(); }} /></Screen>;
  }
  if (!friends.data.length && !rooms.data.length) return <Nobody />;
  return <Together rooms={rooms.data} friends={friends.data} active={active} />;
}

/** Nobody yet: the screen itself is the invitation. */
function Nobody({ signedOut = false }: { signedOut?: boolean }) {
  const t = useT(copy);
  return (
    <Screen
      footer={(
        <>
          <Button icon={signedOut ? undefined : 'share'} arrow={signedOut} onPress={() => void requireSession(() => sheets.open('crew-invite', { kind: 'friend' }), 'crew')}>{signedOut ? t('start') : t('inviteCrew')}</Button>
          <div className="cr-two">
            <Button look="quiet" onPress={() => sheets.open('crew-code', {})}>{t('haveCode')}</Button>
            <Button look="quiet" onPress={() => void requireSession(newEvening, 'crew')}>{t('newEvening')}</Button>
          </div>
        </>
      )}
    >
      <PageHead title={t('who')} sub={t('whoText')} />
      <ol className="cr-steps cr-first">
        {(['1', '2', '3'] as const).map((n) => <li key={n} className="k-rise"><b>{n}</b><span><strong>{t(`how${n}`)}</strong>{t(`how${n}t`)}</span></li>)}
      </ol>
    </Screen>
  );
}

function Together({ rooms, friends, active }: { rooms: readonly RoomCard[]; friends: readonly Friend[]; active: boolean }) {
  const t = useT(copy);
  const [part, setPart] = useState<Part>(() => (friends.length ? 'ranking' : 'chat'));
  const evening = rooms.find((room) => Date.parse(room.revealAt) > serverNow());
  const room = useQuery('rooms.get', { roomId: evening?.id ?? '' }, { enabled: evening !== undefined && part === 'live', keepPrevious: true });
  const out = friends.filter(isOut).length;
  const unread = rooms.reduce((sum, one) => sum + one.unread, 0);
  return (
    <Screen scroll>
      <PageHead eyebrow={t('friendsN', { count: friends.length })} title={t('crewTitle')} />
      <Segments label={t('crewTitle')} value={part} onChange={setPart} options={[
        { id: 'ranking', name: t('ranking'), icon: 'crown' },
        { id: 'live', name: out ? `${t('live')} (${out})` : t('live'), icon: 'people' },
        { id: 'chat', name: unread && part !== 'chat' ? `${t('chat')} (${unread})` : t('chat'), icon: 'chat' },
      ]} />
      {part === 'ranking' ? (
        <>
          <Ranks />
          <div className="cr-two">
            <Button look="quiet" icon="people" onPress={() => sheets.open('crew-friends', {})}>{t('friends')}</Button>
            <Button icon="share" onPress={() => sheets.open('crew-invite', { kind: 'friend' })}>{t('inviteCrew')}</Button>
          </div>
        </>
      ) : part === 'live' ? <Live friends={friends} evening={evening} room={room.data?.id === evening?.id ? room.data : undefined} /> : <Talks rooms={rooms} evening={evening} active={active} />}
    </Screen>
  );
}
