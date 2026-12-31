/**
 * The cards that have already been on a screen. A venue or an event starts from its card, so the name and the
 * photo travel with the touched block instead of leaving for the time of one question to the server.
 */
import { useEffect, useState } from 'react';
import type { EventCard, VenueCard } from '../../api/contract';
import { router } from '../../shell/app';
import type { Press } from '../../kit';
import { look, onTheme } from '../../theme';

/** More than anybody looks through in one evening. */
const KEEP = 200;
const events = new Map<string, EventCard>();
const venues = new Map<string, VenueCard>();

function keep<T extends { id: string }>(where: Map<string, T>, cards: readonly T[]): void {
  for (const card of cards) {
    where.delete(card.id);
    where.set(card.id, card);
  }
  for (const id of where.keys()) {
    if (where.size <= KEEP) return;
    where.delete(id);
  }
}

export const rememberVenues = (cards: readonly VenueCard[]): void => keep(venues, cards);
export const rememberEvents = (cards: readonly EventCard[]): void => keep(events, cards);
export const knownVenue = (id: string): VenueCard | null => venues.get(id) ?? null;
export const knownEvent = (id: string): EventCard | null => events.get(id) ?? null;

export const openEvent = (event: EventCard) => (press: Press): void => {
  rememberEvents([event]);
  router.push('guest.event', { eventId: event.id }, press);
};

/** Hues of events in the order they are first seen: no two neighbours alike, and an event keeps its own from the floor to its page. */
const HUES = [62, 14, 190, 330, 156] as const;
const dyed = new Map<string, number>();
export function dyeOf(id: string): number {
  const own = dyed.get(id) ?? HUES[dyed.size % HUES.length]!;
  dyed.set(id, own);
  return own;
}

/** Light or dark, and a new drawing when it changes. */
export const useLook = () => {
  const [now, set] = useState(look);
  useEffect(() => onTheme(() => set(look())), []);
  return now;
};
