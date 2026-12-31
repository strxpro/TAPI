/** `countView()`: the counter of openings connected to this phone. */
import { storage } from '../feel/bridge';
import type { Id } from './contract';
import { data } from './hooks';
import { ViewCounter } from './viewCounter';

let made: ViewCounter | null = null;
/** Call it when the card is open and its data has come, not from a list and not from the owner's preview. */
export const countView = (venueId: Id): void =>
  void (made ??= new ViewCounter({ get: storage.get, set: storage.set }, (id) => data.call('venues.viewed', { venueId: id }))).count(venueId);
