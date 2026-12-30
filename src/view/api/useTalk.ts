/**
 * One conversation on the screen. How to build the screen with it: docs/CZAT.md.
 *
 *   const talk = useTalk(talkId, { active, onEvent });
 *   if (talk.status === 'loading') return <Skeleton />;
 *   if (talk.status === 'error') return <Problem error={talk.error} onRetry={talk.retry} />;
 *   talk.items.map((item) => <Bubble key={item.key} item={item} />)
 *   talk.send({ type: 'text', text })
 */
import { useCallback, useEffect, useEffectEvent, useMemo, useState, useSyncExternalStore } from 'react';
import type { Id } from './contract';
import { data } from './hooks';
import type { TalkEvent } from './talk';
import { Talks, type TalkLine, type TalkView } from './talks';

/** The one engine of all conversations. */
export const talks = new Talks(data);

export interface TalkOptions {
  /** `false` while the screen is under another one or still sliding in: it is drawn, but asks nothing and marks nothing as read. */
  active?: boolean;
  /** Something to feel or to animate. Not needed to draw the list. */
  onEvent?: (event: TalkEvent) => void;
}

export interface TalkScreen extends TalkView {
  /** All return at once, the change is on the screen before the server answers. What they give back is described in docs/CZAT.md. */
  send: TalkLine['send'];
  /** „Spróbuj ponownie” and „Usuń” on a row with `state: 'failed'`. */
  resend: (key: string) => void;
  discard: (key: string) => boolean;
  react: TalkLine['react'];
  edit: TalkLine['edit'];
  remove: TalkLine['remove'];
  vote: TalkLine['vote'];
  closePoll: TalkLine['closePoll'];
  setEta: TalkLine['setEta'];
  /** The conversation itself: `change('talks.pin', { messageId })`, `change('talks.update', { theme })`. */
  change: TalkLine['change'];
  loadOlder: () => Promise<void>;
  /** Reads older pages until the message is there and gives the key of its row. */
  find: TalkLine['find'];
  /** The newest message that is really on the screen: `item.message.no`. */
  seen: (no: number) => void;
  /** „nagrywa…” for the others, until `false`. Typing is told by `useTalkDraft`. */
  recording: (on: boolean) => void;
  /** After an error. */
  retry: () => void;
}

export function useTalk(talkId: Id, { active = true, onEvent }: TalkOptions = {}): TalkScreen {
  const line = useMemo(() => talks.line(talkId), [talkId]);
  const view = useSyncExternalStore(line.subscribe, line.view, line.view);
  const hear = useEffectEvent((event: TalkEvent) => onEvent?.(event));
  // Listens before it asks, so that the first answer is heard too.
  useEffect(() => line.onEvent((event) => hear(event)), [line]);
  useEffect(() => (active ? line.show() : undefined), [line, active]);
  const does = useMemo(() => ({
    send: line.send.bind(line), resend: (key: string) => talks.again(talkId, key), discard: (key: string) => talks.drop(talkId, key),
    react: line.react, edit: line.edit, remove: line.remove, vote: line.vote, closePoll: line.closePoll, setEta: line.setEta, change: line.change.bind(line),
    loadOlder: () => line.loadOlder(), find: line.find.bind(line), seen: line.seen.bind(line), recording: (on: boolean) => line.doing(on ? 'recording' : null), retry: () => line.retry(),
  }), [line, talkId]);
  return useMemo(() => ({ ...view, ...does }), [view, does]);
}

/**
 * The half-written text: it survives leaving the conversation and closing the app, and tells the others „pisze…”.
 * Used in the text field itself, so that a key does not draw the whole conversation again.
 */
export function useTalkDraft(talkId: Id): readonly [text: string, write: (text: string) => void] {
  const [now, setNow] = useState({ talkId, text: talks.draft(talkId) });
  if (now.talkId !== talkId) setNow({ talkId, text: talks.draft(talkId) });
  const write = useCallback((text: string) => {
    setNow({ talkId, text });
    talks.setDraft(talkId, text);
    talks.line(talkId).doing(text.trim() ? 'typing' : null);
  }, [talkId]);
  return [now.talkId === talkId ? now.text : talks.draft(talkId), write];
}

/** For the list of conversations: something I wrote there is still in this phone. */
export const useUnsent = (talkId: Id): 'waiting' | 'failed' | null =>
  useSyncExternalStore(talks.subscribe, () => talks.unsent(talkId), () => null);
