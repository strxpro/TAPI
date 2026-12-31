/** All sample rows, made again from the calendar at every start. Nothing here is saved. */
import type { BaseRows } from '../store';
import type { TableName } from '../schema';
import { dateOf } from '../time';
import { adminSeed } from './admin';
import { bizSeed } from './biz';
import { calendarFor, citySeed, type Calendar } from './city';
import { peopleSeed } from './people';
import { talksSeed } from './talks';
import { townSeed } from './town';

export { FIRST_PERSON, FIRST_VENUES, welcomeFirst } from './people';
export { venueId, type Calendar } from './city';

const PARTS: ((calendar: Calendar) => BaseRows)[] = [citySeed, peopleSeed, townSeed, talksSeed, bizSeed, adminSeed];

type AllRows = Partial<Record<TableName, unknown[]>>;
function add(all: AllRows, rows: BaseRows): void {
  for (const [name, some] of Object.entries(rows) as [TableName, unknown[]][]) all[name] = [...(all[name] ?? []), ...some];
}

export function seed(now: number): BaseRows {
  const calendar = calendarFor(now, dateOf(now));
  const all: AllRows = {};
  for (const part of PARTS) add(all, part(calendar));
  return all as BaseRows;
}

/** The same rows for the start of the app: with breaks, so the opening keeps moving on a slow phone. */
export async function seedInBreaks(now: number): Promise<BaseRows> {
  const calendar = calendarFor(now, dateOf(now));
  const all: AllRows = {};
  for (const part of PARTS) {
    add(all, part(calendar));
    await new Promise((resolve) => setTimeout(resolve));
  }
  return all as BaseRows;
}
