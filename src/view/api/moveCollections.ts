/**
 * Lists of places were kept on the phone before the server had a place for them. The first time a person signs in with
 * this version they move: `collections.import` puts them together with what is already there, by name, so a second
 * phone adds to the first one and nothing is doubled.
 */
import { COLLECTION } from '../config/business';
import type { ArgsOf, Collection, Id, ResultOf } from './contract';

const KEY = 'ja.collections.';

interface Phone {
  get(key: string): string | null;
  set(key: string, value: string | null): Promise<unknown>;
}

/** What this phone still keeps. Anything unreadable is left out, it was never shown either. */
export function listsOnPhone(storage: Pick<Phone, 'get'>, personId: Id): ArgsOf<'collections.import'>['collections'] {
  let kept: unknown;
  try {
    kept = JSON.parse(storage.get(KEY + personId) ?? '[]');
  } catch {
    return [];
  }
  return (Array.isArray(kept) ? kept : []).flatMap((one: { name?: unknown; venues?: unknown } | null) =>
    typeof one?.name === 'string' && Array.isArray(one.venues) ? [{ name: one.name, venueIds: one.venues.filter((id): id is Id => typeof id === 'string') }] : []);
}

/**
 * `null` = there was nothing to move. The phone forgets its copy only when the server has it, and only if nobody
 * changed it on the way. A refusal (`limit`, no network) is thrown on, and the lists stay where they were.
 */
export async function moveCollections(
  personId: Id,
  storage: Phone,
  call: (method: 'collections.import', args: ArgsOf<'collections.import'>) => Promise<ResultOf<'collections.import'>>,
): Promise<Collection[] | null> {
  const before = storage.get(KEY + personId);
  const lists = listsOnPhone(storage, personId);
  if (!lists.length) return null;
  let all: Collection[] = [];
  // From the end, so that the first list on the phone stays the first one.
  for (let end = lists.length; end > 0; end -= COLLECTION.perPerson) {
    all = await call('collections.import', { collections: lists.slice(Math.max(0, end - COLLECTION.perPerson), end) });
  }
  if (storage.get(KEY + personId) === before) await storage.set(KEY + personId, null);
  return all;
}
