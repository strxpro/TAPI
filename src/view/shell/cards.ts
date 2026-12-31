/**
 * „Ty”: the one panel about the person, pulled out of the face in the corner or out of „Profil” in the menu.
 *
 *   openPanel()            the board
 *   openPanel('news')      a room of it
 *
 * The frame gives the whole glass above the menu. What stands on it comes from a feature, like screens do:
 *
 *   export default defineFeature({ cards: { points: () => import('./Plansza'), saved: () => import('./Kept'), … } });
 *   export default function News({ session, active, close }: CardProps) { … }
 *
 * `points` is the board itself; every other card is a room that one of its blocks grows into. A room is laid out from the
 * top, scrolls by itself and has no head of its own. `router.push(…)` opens the screen over the panel, and the way back
 * leads to the same room.
 */
import { useSyncExternalStore, type ComponentType } from 'react';
import type { Session } from '../api/contract';

export const CARDS = ['points', 'saved', 'news', 'settings', 'level', 'rewards', 'album', 'coupons', 'plans'] as const;
export type Card = (typeof CARDS)[number];
export interface CardProps {
  session: Session;
  /** On screen right now. */
  active: boolean;
  /** Puts the panel away. */
  close(): void;
}
export type CardScreen = ComponentType<CardProps>;

let card: Card = 'points';
const listeners = new Set<() => void>();
export function chooseCard(next: Card): void {
  if (next === card) return;
  card = next;
  listeners.forEach((listener) => listener());
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useCard = (): Card => useSyncExternalStore(subscribe, () => card);
