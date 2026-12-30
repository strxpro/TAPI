/**
 * What I have written and the server has not confirmed yet. Lives outside the screen: leaving the evening
 * for a moment loses neither a message on its way nor a half-written one. One goes after another, so the
 * order on the other phones is the order of writing.
 */
import { useSyncExternalStore } from 'react';

export interface Pending {
  key: number;
  text: string;
  state: 'waiting' | 'failed' | 'sent';
  /** The confirmed message: this bubble goes when the list has it. */
  id: string | null;
  at: number;
}
interface Box {
  list: readonly Pending[];
  draft: string;
}
type Send = (text: string) => Promise<{ ok: true; id: string } | { ok: false }>;

const EMPTY: Box = { list: [], draft: '' };
const boxes = new Map<string, Box>();
const queues = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();
let last = 0;

const boxOf = (roomId: string): Box => boxes.get(roomId) ?? EMPTY;
const change = (roomId: string, next: Partial<Box>): void => {
  boxes.set(roomId, { ...boxOf(roomId), ...next });
  listeners.forEach((listener) => listener());
};
const mark = (roomId: string, key: number, next: Partial<Pending>): void =>
  change(roomId, { list: boxOf(roomId).list.map((one) => (one.key === key ? { ...one, ...next } : one)) });

function queue(roomId: string, key: number, text: string, send: Send): void {
  const before = queues.get(roomId) ?? Promise.resolve();
  queues.set(roomId, before.then(async () => {
    const done = await send(text);
    mark(roomId, key, done.ok ? { state: 'sent', id: done.id } : { state: 'failed' });
  }));
}

export const outbox = {
  write: (roomId: string, draft: string): void => change(roomId, { draft }),
  send(roomId: string, text: string, now: number, by: Send): void {
    const key = ++last;
    change(roomId, { draft: '', list: [...boxOf(roomId).list, { key, text, state: 'waiting', id: null, at: now }] });
    queue(roomId, key, text, by);
  },
  again(roomId: string, key: number, by: Send): void {
    const one = boxOf(roomId).list.find((item) => item.key === key);
    if (one?.state !== 'failed') return;
    mark(roomId, key, { state: 'waiting' });
    queue(roomId, key, one.text, by);
  },
  drop: (roomId: string, key: number): void => change(roomId, { list: boxOf(roomId).list.filter((one) => one.key !== key) }),
  /** Bubbles the list already shows. */
  settle(roomId: string, ids: ReadonlySet<string>): void {
    const { list } = boxOf(roomId);
    const left = list.filter(({ id }) => id === null || !ids.has(id));
    if (left.length !== list.length) change(roomId, { list: left });
  },
};

export function useOutbox(roomId: string): Box {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, () => boxOf(roomId));
}

/** The tab "Czat" opens an evening on its talk, whatever its own first view would be. Taken once. */
let talkIn: string | null = null;
export const openTalk = (roomId: string): void => void (talkIn = roomId);
export const takeTalk = (roomId: string): boolean => {
  const mine = talkIn === roomId;
  if (mine) talkIn = null;
  return mine;
};
