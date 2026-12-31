/** Three guests who wrote to the sample venue: one asks today, one asked yesterday, one has an answer. */
import type { BaseRows } from '../store';
import type { LetterRow, LetterThreadRow } from '../schema';
import { threadId } from '../rules/letters';
import { addDays, instant, iso } from '../time';
import { venueId, type Calendar } from './city';

type Said = [from: LetterRow['from'], day: number, time: string, text: string];
const TALKS: [who: string, seen: number, said: Said[]][] = [
  ['bronka', 0, [['guest', 0, '08:10', 'Macie dziś wolny stolik przy oknie? Będziemy we dwie około dwunastej.']]],
  ['hortek', 1, [['guest', 1, '17:25', 'Chyba zostawiłem u Was szary szalik. Leży może na parapecie?']]],
  ['zenobia', 3, [
    ['guest', 3, '10:05', 'Czy sernik bywa też bez glutenu?'],
    ['venue', 3, '10:40', 'W piątki i soboty, od samego rana.'],
    ['guest', 3, '10:42', 'Super, dzięki!'],
  ]],
];

export const lettersSeed = ({ now, today }: Calendar): BaseRows => {
  const at = (daysAgo: number, time: string) => iso(instant(addDays(today, -daysAgo), time));
  const letterThreads: LetterThreadRow[] = [];
  const letters: LetterRow[] = [];
  for (const [who, seen, said] of TALKS) {
    const personId = `p-${who}`;
    const id = threadId(venueId('zorzyk'), personId);
    const begun = said.map(([from, day, time, text], n): LetterRow => ({ id: `lt-${who}-${n + 1}`, demo: true, threadId: id, no: n + 1, from, text, at: at(day, time), removed: false }))
      // Before ten past eight nobody has written today.
      .filter((row) => Date.parse(row.at) <= now);
    const first = begun[0];
    if (!first) continue;
    letterThreads.push({ id, demo: true, key: `ltk-${who}`, venueId: venueId('zorzyk'), personId, at: first.at, closed: false, guestSeen: begun.length, venueSeen: seen });
    letters.push(...begun);
  }
  return { letterThreads, letters };
};
