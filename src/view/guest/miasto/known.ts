/** The card that was just touched: the event screen starts from it, so its name and photo travel without a gap. */
import type { EventCard } from '../../api/contract';
import { router } from '../../shell/app';
import type { Press } from '../../kit';

let last: EventCard | null = null;
export const knownEvent = (id: string): EventCard | null => (last?.id === id ? last : null);
export const openEvent = (event: EventCard) => (press: Press): void => {
  last = event;
  router.push('guest.event', { eventId: event.id }, press);
};
