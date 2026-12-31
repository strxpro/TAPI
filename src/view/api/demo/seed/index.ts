/** All sample rows, made again from the calendar at every start. Nothing here is saved. */
import type { BaseRows } from '../store';
import type { DateKey } from '../../contract';
import type { TableName } from '../schema';
import { dateOf } from '../time';
import { adminSeed } from './admin';
import { bizSeed } from './biz';
import { calendarFor, citySeed, type Calendar } from './city';
import { lettersSeed } from './letters';
import { peopleSeed } from './people';
import { socialSeed } from './social';
import { talksSeed } from './talks';
import { townSeed } from './town';

export { FIRST_PERSON, FIRST_VENUES, welcomeFirst } from './people';
export { venueId, type Calendar } from './city';

/** A long part stops now and then with a bare `yield`: there is where the phone may draw. */
export type Part = (calendar: Calendar) => BaseRows | Generator<undefined, BaseRows>;
const PARTS: Part[] = [citySeed, peopleSeed, townSeed, talksSeed, socialSeed, bizSeed, lettersSeed, adminSeed];

type AllRows = Partial<Record<TableName, unknown[]>>;
function add(all: AllRows, rows: BaseRows): void {
  for (const [name, some] of Object.entries(rows) as [TableName, unknown[]][]) all[name] = [...(all[name] ?? []), ...some];
}

function* rows(now: number, more: readonly Part[]): Generator<undefined, BaseRows> {
  const calendar = calendarFor(now, dateOf(now));
  const all: AllRows = {};
  for (const part of [...PARTS, ...more]) {
    const made = part(calendar);
    add(all, Symbol.iterator in made ? yield* made : made);
    yield;
  }
  return all as BaseRows;
}

function drain(work: Generator<undefined, BaseRows>): BaseRows {
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}

/** `more`: the packs this phone has read (`packs.ts`). */
export const seed = (now: number, more: readonly Part[] = []): BaseRows => drain(rows(now, more));

/** The rows of one pack alone. */
export function seedPart(part: Part, now: number, today: DateKey): BaseRows {
  const made = part(calendarFor(now, today));
  return Symbol.iterator in made ? drain(made) : made;
}

/** The same rows for the start of the app: with breaks, so the opening keeps moving on a slow phone. */
export async function seedInBreaks(now: number, more: readonly Part[] = []): Promise<BaseRows> {
  const work = rows(now, more);
  for (let since = performance.now(); ; ) {
    const { done, value } = work.next();
    if (done) return value;
    if (performance.now() - since < BREAK_MS) continue;
    await new Promise((resolve) => setTimeout(resolve));
    since = performance.now();
  }
}
/** Two frames of work, then a breath. */
const BREAK_MS = 32;
