/** What of the fog is new to the person who holds the phone. No React, no DOM. */
import type { Id } from '../../api/contract';

/** Which cells this person has already seen open. A second person on the phone starts from their own. */
export function freshCells(note: string | null, me: Id, cells: readonly string[]): string[] {
  let seen: unknown;
  try {
    const kept = JSON.parse(note ?? 'null') as { me?: unknown; cells?: unknown } | null;
    if (kept?.me === me) seen = kept.cells;
  } catch {
    // Written by an older version: everything is new once.
  }
  const known = new Set(Array.isArray(seen) ? seen : []);
  return [...new Set(cells)].filter((cell) => !known.has(cell));
}
