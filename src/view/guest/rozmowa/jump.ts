/** „Show it in the conversation”, said by the search and by the gallery, which lie over the conversation or beside it. */
import type { Id } from '../../api/contract';

const listeners = new Map<Id, (messageId: Id) => void>();
const waiting = new Map<Id, Id>();

export function showIn(talkId: Id, messageId: Id): void {
  const own = listeners.get(talkId);
  if (own) own(messageId);
  else waiting.set(talkId, messageId);
}
export function onShow(talkId: Id, listener: (messageId: Id) => void): () => void {
  listeners.set(talkId, listener);
  const kept = waiting.get(talkId);
  waiting.delete(talkId);
  if (kept) listener(kept);
  return () => {
    if (listeners.get(talkId) === listener) listeners.delete(talkId);
  };
}
