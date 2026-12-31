import type { ScreenProps } from '../../shell/routes';
import { Conversation } from '../rozmowa/Talk';
import { takeTalk } from './outbox';

/** An evening is a conversation with two more parts. Its number is the number of the conversation. */
export default function Room({ params: { roomId }, active, entryKey }: ScreenProps<'guest.room'>) {
  return <Conversation key={roomId} talkId={roomId} active={active} entryKey={entryKey} {...(takeTalk(roomId) && { part: 'chat' as const })} />;
}
