import { useLayoutEffect, useRef, useState } from 'react';
import { ROOM } from '../../config/business';
import type { Room as RoomData } from '../../api/contract';
import { isApiError, useCountdown, useMutation, useQuery } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { counted } from '../../i18n/glossary';
import { Button, Empty, feel, PageHead, Person, Screen, Segments, Wait } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { cap, serverNow, Trouble } from '../ekipa/parts';
import { Chat } from './Chat';
import { copy } from './copy';
import { Photos } from './Photos';
import { useVote, Votes } from './Votes';
import { takeTalk } from './outbox';
import './pokoj.css';

type Part = 'where' | 'chat' | 'photos';

export default function Room({ params: { roomId }, active }: ScreenProps<'guest.room'>) {
  const t = useT(copy);
  const room = useQuery('rooms.get', { roomId }, { ...(active ? {} : { pollMs: false }) });
  const back = () => router.back();
  if (room.status === 'loading') return <Screen onClose={back} left=" "><Wait blocks={[0.6, 0.5, 1.2, 1.2, 1.2]} /></Screen>;
  if (room.status === 'error') {
    return (
      <Screen onClose={back} left=" ">
        {isApiError(room.error, 'not_found') ? <Empty title={t('gone')} next={{ name: t('back'), onPress: () => router.select('guest.crew') }}>{t('goneText')}</Empty> : <Trouble error={room.error} onAgain={() => void room.refetch()} />}
      </Screen>
    );
  }
  return <Evening room={room.data} active={active} back={back} onRead={() => void room.refetch()} />;
}

function Evening({ room, active, back, onRead }: { room: RoomData; active: boolean; back(): void; /** The talk was open: the number of new ones is old. */ onRead(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const left = useCountdown(room.revealAt);
  const over = left <= 0;
  const [part, setPart] = useState<Part>(() => (takeTalk(room.id) ? 'chat' : over ? 'photos' : room.unread ? 'chat' : 'where'));
  const [typing, setTyping] = useState(false);
  const wasOver = useRef(over);
  const vote = useMutation('rooms.vote', useVote());
  // The lid goes off while somebody looks at the evening: bring them to it.
  useLayoutEffect(() => {
    if (over && !wasOver.current) setPart('photos');
    wasOver.current = over;
  }, [over]);
  const add = async () => {
    const chosen = await sheets.ask('room-place', {});
    if (chosen) await vote.run({ roomId: room.id, venueId: chosen.venueId });
  };
  const last = new Date(Date.parse(room.revealAt) + ROOM.keepDays * 86_400_000).toISOString();
  const when = over ? f.date(room.startsAt) : f.daysAway(room.startsAt, { now: serverNow() }) > 6 ? `${f.date(room.startsAt, 'short')}, ${f.time(room.startsAt)}` : cap(f.moment(room.startsAt, { now: serverNow() }));
  const chat = part === 'chat';
  return (
    <Screen
      className={chat ? 'room-talk' : ''} scroll={!chat} onClose={back} left={<span className="k-eyebrow">{when}</span>}
      right={(
        <button type="button" className="room-people" data-press="" onClick={() => { feel('dotyk'); sheets.open('room-people', { roomId: room.id }); }}>
          <span aria-hidden="true">{room.people.slice(0, 3).map((person) => <Person key={person.id} name={person.name} id={person.id} avatar={person.avatar} size={26} silent />)}</span>
          {counted(locale, room.members, 'person')}
        </button>
      )}
      footer={part === 'where' && !over && room.votes.length ? <Button icon="plus" busy={vote.busy} onPress={() => void add()}>{t('addPlace')}</Button> : undefined}
    >
      {typing && chat ? null : <PageHead bar={false} title={room.name} />}
      {typing && chat ? null : (
        <Segments label={room.name} value={part} onChange={(next) => { if (chat && room.unread) onRead(); setPart(next); }} options={[
          { id: 'where', name: t('where'), icon: 'pin' },
          { id: 'chat', name: room.unread && !chat ? `${t('chat')} (${room.unread})` : t('chat'), icon: 'chat' },
          { id: 'photos', name: t('photos'), icon: 'camera' },
        ]} />
      )}
      {part === 'where' ? <Votes room={room} over={over} onAdd={() => void add()} adding={vote.busy} error={vote.error} /> : chat ? <Chat roomId={room.id} active={active} onTyping={setTyping} /> : <Photos room={room} left={left} />}
      {over && !chat ? <p className="room-note">{t('keep', { date: f.date(last) })}</p> : null}
    </Screen>
  );
}
