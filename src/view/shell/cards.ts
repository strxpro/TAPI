/**
 * „Ty”: the one panel about the person, pulled out of the face in the corner or out of „Profil” in the menu.
 *
 *   openPanel()            the points
 *   openPanel('news')      a card of it
 *
 * The frame gives the panel, its head and its four fields. The cards come from a feature, like screens do:
 *
 *   export default defineFeature({ cards: { points: () => import('./cards/Points'), … } });
 *   export default function Points({ session, active, close }: CardProps) { … }
 *
 * A card is laid out from the top, scrolls by itself and has no head of its own. `router.push(…)` from a card opens the
 * screen over the panel and takes the panel away.
 */
import { useSyncExternalStore, type ComponentType } from 'react';
import type { Session } from '../api/contract';

export const CARDS = ['points', 'saved', 'news', 'settings'] as const;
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
