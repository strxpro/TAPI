/**
 * Towns in the demo. The first sample venues stand in Kraków, so the list of towns is read only by a call that needs another
 * one, and the places of other towns come in packs (`seed/packs.ts`).
 */
import { TOWN } from '../../config/business';
import type { LatLng, MethodName, Town, TownId, TownRef } from '../contract';
import type { Atlas } from '../towns/atlas';
import { FIRST_TOWN, townRef } from '../towns/first';
import type { Check } from './context';

let atlas: Atlas | null = null;
export async function loadTowns(): Promise<void> {
  atlas ??= (await import('../towns/atlas')).openAtlas();
}

/** These put a pin somewhere, so they have to know what town that is. */
const PINS: ReadonlySet<MethodName> = new Set<MethodName>(['biz.venues.create', 'biz.venue.update', 'admin.venues.create', 'admin.venues.saveListed', 'admin.queue.decide', 'admin.events.save', 'admin.spots.save']);
export const needsTowns = (method: MethodName, args: Parameters<typeof townsIn>[0]): boolean =>
  PINS.has(method) || townsIn(args).some((town) => town !== TOWN.first);

const FIRST_REF = townRef(FIRST_TOWN);
/** The towns a call names. A place for our list names it with its pin: the same place may be there already. */
export const townsIn = ({ town, home, request, place }: { town?: unknown; /** Where somebody lives (`profile.update`). */ home?: unknown; request?: { town?: unknown }; place?: (Partial<LatLng> & { town?: unknown }) | null }): TownId[] =>
  [town, home, request?.town, place?.town, typeof place?.lat === 'number' && typeof place.lng === 'number' ? townAt({ lat: place.lat, lng: place.lng })?.id : null].filter((one): one is TownId => typeof one === 'string');

/** Rows of the sample keep a town only when it is not the first one. */
export const townHere = (row: { town?: TownRef | null }): TownRef => row.town ?? FIRST_REF;
export const inTown = (row: { town?: TownRef | null }, town: TownRef | null | undefined): boolean => !town || townHere(row).id === town.id;

export function townById(id: TownId): Town | null {
  return id === FIRST_TOWN.id ? FIRST_TOWN : (atlas?.get(id) ?? null);
}
/** `null` = everything we have, as a method without `town` answers. */
export function checkTown(check: Check, id: TownId | null | undefined, field = 'town'): Town | null {
  if (id === undefined || id === null) return null;
  const town = townById(id);
  if (!town) check.add(field, 'unknown');
  return town;
}
/** `null`: abroad or at sea, nobody can have a venue there. */
export function townAt(pin: LatLng): Town | null {
  const near = atlas?.nearest(pin);
  return near && near.km <= TOWN.reachKm ? near.town : null;
}
