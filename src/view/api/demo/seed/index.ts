/** All sample rows, made again from the calendar at every start. Nothing here is saved. */
import type { BaseRows } from '../store';
import type { TableName } from '../schema';
import { dateOf } from '../time';
import { adminSeed } from './admin';
import { bizSeed } from './biz';
import { calendarFor, citySeed, type Calendar } from './city';
import { peopleSeed } from './people';
import { talksSeed } from './talks';

export { FIRST_PERSON, FIRST_VENUES, welcomeFirst } from './people';
export { venueId, type Calendar } from './city';

const PARTS: ((calendar: Calendar) => BaseRows)[] = [citySeed, peopleSeed, talksSeed, bizSeed, adminSeed];

export function seed(now: number): BaseRows {
  const calendar = calendarFor(now, dateOf(now));
  const all: Partial<Record<TableName, unknown[]>> = {};
  for (const part of PARTS) {
    for (const [name, rows] of Object.entries(part(calendar)) as [TableName, unknown[]][]) all[name] = [...(all[name] ?? []), ...rows];
  }
  return all as BaseRows;
}
