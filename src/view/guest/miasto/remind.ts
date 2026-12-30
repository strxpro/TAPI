/** Reminders of events lie in the phone, not on the server: which ones, the phone has to remember too. */
import { useSyncExternalStore } from 'react';
import { notify, storage, type ScheduleResult } from '../../feel/bridge';
import type { Id, Iso } from '../../api/contract';

const KEY = 'city.remind';
const read = (): Record<Id, Iso> => {
  try {
    const kept: unknown = JSON.parse(storage.get(KEY) ?? '{}');
    if (typeof kept !== 'object' || kept === null) return {};
    // What has rung already is forgotten.
    return Object.fromEntries(Object.entries(kept).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && Date.parse(entry[1]) > Date.now()));
  } catch {
    return {};
  }
};
let kept = read();
const listeners = new Set<() => void>();
const keep = (next: Record<Id, Iso>): void => {
  kept = next;
  listeners.forEach((listener) => listener());
  void storage.set(KEY, JSON.stringify(next)).catch(() => {});
};

/** Two hours before, half an hour when it is sooner, `null` when there is no sense any more. */
export function remindAt(startsAt: Iso, now: number): Iso | null {
  const start = Date.parse(startsAt);
  const at = [120, 30].map((minutes) => start - minutes * 60_000).find((moment) => moment > now + 60_000);
  return at === undefined ? null : new Date(at).toISOString();
}

export async function setReminder(event: { id: Id; title: string; body: string; at: Iso }): Promise<ScheduleResult> {
  const result = await notify.schedule({ id: `event-${event.id}`, title: event.title, body: event.body, at: event.at, topic: 'social', link: { to: 'event', eventId: event.id } });
  if (result.status === 'scheduled') keep({ ...kept, [event.id]: event.at });
  return result;
}
export function dropReminder(id: Id): void {
  notify.cancel(`event-${id}`);
  keep(Object.fromEntries(Object.entries(kept).filter(([other]) => other !== id)));
}
export const useReminders = (): Readonly<Record<Id, Iso>> =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, () => kept);
