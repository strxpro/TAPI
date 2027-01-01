/** What a message can do, handed down to the bubbles once, so that a new message does not draw the old ones again. */
import { createContext, useContext } from 'react';
import type { Id, Iso, Person, TalkMessage } from '../../api/contract';
import type { LocalDraft, SendMore } from '../../api';

export interface Acts {
  talkId: Id;
  pair: boolean;
  /** A standing group, not a pair and not an evening. */
  crew: boolean;
  me: Id;
  people: ReadonlyMap<Id, Person>;
  /** Hue of my own bubbles here. */
  mine: number;
  canWrite: boolean;
  /** To the message it answers. */
  jump(messageId: Id): void;
  /** A photo on the whole screen. */
  look(messageId: Id): void;
  vote(messageId: Id, optionIds: Id[]): void;
  closePoll(messageId: Id): void;
  moveEta(messageId: Id, arriveAt: Iso | null): void;
  /** „Jednak nie idę”: a word to them, and the card goes away. */
  never(messageId: Id): void;
  /** Who reacted, who read. */
  who(message: TalkMessage): void;
  again(key: string): void;
  drop(key: string): void;
  send(draft: LocalDraft, more?: SendMore): void;
}
const nothing = () => {};
/** In a search or a preview a bubble only shows. */
export const SHOWS: Acts = { talkId: '', pair: false, crew: false, me: '', people: new Map(), mine: 166, canWrite: false, jump: nothing, look: nothing, vote: nothing, closePoll: nothing, moveEta: nothing, never: nothing, who: nothing, again: nothing, drop: nothing, send: nothing };
export const ActsContext = createContext<Acts>(SHOWS);
export const useActs = (): Acts => useContext(ActsContext);

/** „Now” for one card: the drum of a draw spins, a pin comes to its place. Asked for by the event, or by a finger. */
const listeners = new Map<Id, Set<() => void>>();
const waiting = new Set<Id>();
export const stage = {
  play(id: Id): void {
    const own = listeners.get(id);
    if (own?.size) own.forEach((listener) => listener());
    // The card is drawn a moment later than the event is heard.
    else waiting.add(id);
  },
  on(id: Id, listener: () => void): () => void {
    const own = listeners.get(id) ?? new Set();
    listeners.set(id, own.add(listener));
    if (waiting.delete(id)) listener();
    return () => {
      own.delete(listener);
      if (!own.size) listeners.delete(id);
    };
  },
};
