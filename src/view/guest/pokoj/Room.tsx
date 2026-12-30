import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ROOM } from '../../config/business';
import type { Room as RoomData } from '../../api/contract';
import { isApiError, useCountdown, useQuery } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { counted } from '../../i18n/glossary';
import { Block, feel, Screen, Stack, Text, TextButton, toneFor, Wait, Word, type Tone } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { cap, serverNow, Trouble } from '../ekipa/parts';
import { Chat } from './Chat';
import { copy } from './copy';
import { Photos } from './Photos';
import { Votes } from './Votes';
import './pokoj.css';

/** On the smallest phones the name gives its room to the bars. */
const LOW_SCREEN = window.innerHeight < 640;

type Part = 'where' | 'chat' | 'photos';

export default function Room({ params: { roomId }, active }: ScreenProps<'guest.room'>) {
  const t = useT(copy);
  const room = useQuery('rooms.get', { roomId }, { ...(active ? {} : { pollMs: false }) });
  const back = () => router.back();
  if (room.status === 'loading') return <Screen onClose={back} left=" "><Wait blocks={[0.5, 2.6, 0.5, 0.5]} /></Screen>;
  if (room.status === 'error') {
    if (!isApiError(room.error, 'not_found')) return <Screen onClose={back} left=" "><Trouble error={room.error} onAgain={() => void room.refetch()} /></Screen>;
    return (
      <Screen onClose={back} left=" ">
        <Stack>
          <Block grow={2.4}><Word heading={1} valign="middle">{t('gone')}</Word><Text>{t('goneText')}</Text></Block>
          <Block tone="active" onPress={() => router.select('guest.crew')}><Word align="middle" valign="middle">{t('back')}</Word></Block>
        </Stack>
      </Screen>
    );
  }
  return <Evening room={room.data} active={active} back={back} />;
}

function Evening({ room, active, back }: { room: RoomData; active: boolean; back(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const left = useCountdown(room.revealAt);
  const over = left <= 0;
  const [part, setPart] = useState<Part>(() => (over ? 'photos' : room.unread ? 'chat' : 'where'));
  const [typing, setTyping] = useState(false);
  const wasOver = useRef(over);
  // The lid goes off while somebody looks at the evening: bring them to it.
  useLayoutEffect(() => {
    if (over && !wasOver.current) setPart('photos');
    wasOver.current = over;
  }, [over]);
  const open = (next: Part) => {
    feel('zatrzask');
    setPart(next);
  };
  const leader = room.votes.reduce<RoomData['votes'][number] | null>((best, vote) => (vote.count > (best?.count ?? 0) ? vote : best), null);
  const last = new Date(Date.parse(room.revealAt) + ROOM.keepDays * 86_400_000).toISOString();

  const bar = (id: Part, word: string, value: ReactNode, tone: Tone) => (
    <Block key={id} grow={0.62} tone={tone} pad="10px 22px" tempo="choose" data={{ 'data-part': id }} onPress={() => open(id)}>
      <div className="room-bar"><Word valign="middle" lines={1} maxSize={50} max={110}>{word}</Word><Text kind="small" align="end" lines={2}>{value}</Text></div>
    </Block>
  );
  return (
    <Screen
      onClose={back}
      left={over ? f.date(room.startsAt) : f.daysAway(room.startsAt, { now: serverNow() }) > 6 ? `${f.date(room.startsAt, 'short')}, ${f.time(room.startsAt)}` : cap(f.moment(room.startsAt, { now: serverNow() }))}
      right={<TextButton onPress={() => sheets.open('room-people', { roomId: room.id })}>{counted(locale, room.members, 'person')}</TextButton>}
    >
      {typing ? null : <Word heading={1} height={room.name.length > 17 ? 118 : LOW_SCREEN ? 60 : 88} valign="middle" style={{ margin: '0 14px 4px' }}>{room.name}</Word>}
      <Stack>
        {part === 'where' ? <Votes key="votes" room={room} over={over} /> : typing ? null : bar('where', t('where'), leader ? <>{leader.venue.name}<br />{t('votes', { count: leader.count })}</> : null, leader ? toneFor(leader.venue.id) : 'block')}
        {part === 'chat' ? <Chat key="talk" roomId={room.id} active={active} onTyping={setTyping} /> : bar('chat', t('chat'), room.unread ? t('fresh', { count: room.unread }) : null, room.unread ? 'active' : 'block')}
        {part === 'photos' ? <Photos key="album" room={room} left={left} /> : typing ? null : bar('photos', t('photos'), over ? (room.photos.total || null) : t('opensShort', { left: leftWords(left, (count) => t('days', { count }), f.duration) }), 'block')}
      </Stack>
      {over && !typing ? <Text kind="note" align="middle">{t('keep', { date: f.date(last) })}</Text> : null}
    </Screen>
  );
}

/** Coarse on a narrow bar, exact on the sealed block itself. */
export function leftWords(ms: number, days: (count: number) => string, duration: (minutes: number) => string): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  return minutes >= 48 * 60 ? days(Math.floor(minutes / 1440)) : duration(minutes >= 120 ? Math.round(minutes / 60) * 60 : minutes);
}
