/**
 * „Idę tam”: one hour for the whole app. Whoever says it, moves it or takes it back (a card, the road, the chat, the page of
 * a place), all the others say the same. It lasts as long as their „Jestem tu”, also when the app was closed meanwhile.
 */
import { useSyncExternalStore } from 'react';
import { data } from '../../api';
import type { FriendHere, Id, Iso } from '../../api/contract';
import { storage } from '../../feel/bridge';
import { defineCopy, tOf, useT } from '../../i18n/core';
import { feel, say, useAct, type Act } from '../../kit';

export const coming = defineCopy({
  pl: { tell: 'Daj znać: będę o {time}', knows: '{name} wie: {time}', knowsHere: '{name} wie, że jesteś', move: 'Zmień na {time}', never: 'Jednak nie idę', neverText: 'Jednak nie dam rady.', neverSaid: '{name} wie, że nie przyjdziesz' },
  en: { tell: 'Let them know: there at {time}', knows: '{name} expects you at {time}', knowsHere: '{name} knows you’re there', move: 'Change to {time}', never: 'Not coming after all', neverText: 'I can’t make it after all.', neverSaid: '{name} knows you’re not coming' },
  it: { tell: 'Avvisa: arrivo alle {time}', knows: '{name} ti aspetta alle {time}', knowsHere: '{name} sa che sei lì', move: 'Cambia: {time}', never: 'Non vengo più', neverText: 'Alla fine non ce la faccio.', neverSaid: '{name} sa che non vieni' },
});

export interface Told {
  me: Id;
  person: Id;
  /** Their message „Jestem tu”, and how long it stands. */
  here: Id;
  until: Iso;
  /** My „Będę o…”. */
  talkId: Id;
  messageId: Id;
  /** `null`: I have said „Jestem”. */
  at: Iso | null;
}
const KEY = 'tapi.coming';
const read = (): Told[] => {
  try {
    const kept: unknown = JSON.parse(storage.get(KEY) ?? '[]');
    return Array.isArray(kept) ? (kept as Told[]) : [];
  } catch {
    return [];
  }
};
let all: Told[] | null = null;
const ears = new Set<() => void>();
const now = (): Told[] => (all ??= read());
function keep(next: Told[]): void {
  all = next.filter(({ until }) => Date.parse(until) > data.serverNow());
  void storage.set(KEY, all.length ? JSON.stringify(all) : null).catch(() => undefined);
  for (const ear of ears) ear();
}
const mine = (): Id => data.session()?.me?.id ?? '';
const toldTo = (here: Id | undefined): Told | null => now().find((one) => one.here === here && one.me === mine()) ?? null;

export const useTold = (here: Id | undefined): Told | null => useSyncExternalStore((ear) => { ears.add(ear); return () => void ears.delete(ear); }, () => toldTo(here));

/** The chat has its own way of moving and removing a message: it only says what has become of it. */
export const moveTold = (messageId: Id, at: Iso | null): void => {
  if (now().some((one) => one.messageId === messageId)) keep(now().map((one) => (one.messageId === messageId ? { ...one, at } : one)));
};
export const forgetTold = (messageId: Id): void => {
  if (now().some((one) => one.messageId === messageId)) keep(now().filter((one) => one.messageId !== messageId));
};

/** Says the hour, or moves the one that has been said: never a second message about the same way. */
export async function tell(friend: FriendHere, arriveAt: Iso) {
  const before = toldTo(friend.messageId);
  if (before) {
    const moved = await data.write('talks.setEta', { talkId: before.talkId, messageId: before.messageId, arriveAt }, { reason: 'crew' });
    if (moved.ok) moveTold(before.messageId, arriveAt);
    return moved;
  }
  const done = await data.write('friends.comeOver', { personId: friend.person.id, arriveAt }, { reason: 'crew' });
  if (done.ok) keep([...now(), { me: mine(), person: friend.person.id, here: friend.messageId, until: friend.until, talkId: done.value.talkId, messageId: done.value.message.id, at: arriveAt }]);
  return done;
}

/** „Jednak nie idę”: a word to them first, then the card with the hour goes away. */
export function useNever(told: Told | null, name: string, after?: () => void): Act {
  const t = useT(coming);
  return useAct(async () => {
    if (!told) return false;
    const sent = await data.write('talks.send', { talkId: told.talkId, content: { type: 'text', text: tOf(coming)('neverText') } }, { reason: 'crew' });
    if (!sent.ok) return sent;
    await data.write('talks.removeMessage', { talkId: told.talkId, messageId: told.messageId }, { reason: 'crew' });
    feel('cofnij');
    say(t('neverSaid', { name }));
    forgetTold(told.messageId);
    after?.();
    return sent;
  }, { back: 0 });
}
