/** Who follows which place, and which places recommend each other. */
import type { BaseRows } from '../store';
import { addDays, instant, iso } from '../time';
import { venueId, type Calendar } from './city';
import { FIRST_PERSON } from './people';

/** Days ago. Only the first person has a bell: a message to somebody invented reaches nobody. */
const FOLLOWERS: [person: string, venue: string, days: number, bell?: true][] = [
  [FIRST_PERSON, 'zarko', 16, true], [FIRST_PERSON, 'hortensja', 11], [FIRST_PERSON, 'siorb', 9],
  ['p-hortek', 'zorzyk', 41], ['p-bronka', 'zorzyk', 33], ['p-zenobia', 'zorzyk', 20], ['p-pelagia', 'zorzyk', 12], ['p-lucjan', 'zorzyk', 5], ['p-eulalia', 'zorzyk', 3], ['p-gustaw', 'zorzyk', 1],
  ['p-eulalia', 'ulep', 17], ['p-gustaw', 'ulep', 36], ['p-lucjan', 'trzask', 14], ['p-bronka', 'zarko', 9], ['p-tytus', 'lomot', 19], ['p-zenobia', 'hortensja', 13],
];
/** In the order in which each of them shows the others. */
const RECOMMENDED: [venue: string, others: string[]][] = [
  ['zorzyk', ['kromus', 'hortensja']], ['kromus', ['zorzyk']], ['wieloryb', ['zorzyk', 'trzask']], ['siorb', ['lomot']], ['lomot', ['siorb', 'trzask']], ['hortensja', ['galgan']],
];

export function townSeed({ today }: Calendar): BaseRows {
  const at = (days: number): string => iso(instant(addDays(today, -days), '18:20'));
  return {
    follows: FOLLOWERS.map(([personId, venue, days, bell]) => ({ id: `${personId}:${venueId(venue)}`, demo: true, personId, venueId: venueId(venue), at: at(days), notifyAt: bell ? at(days) : null })),
    recommendations: RECOMMENDED.flatMap(([venue, others], n) => others.map((other, i) => ({
      id: `${venueId(venue)}:${venueId(other)}`, demo: true as const, venueId: venueId(venue), otherId: venueId(other), on: true, place: i + 1, at: at(8 + n * 3 + i), refused: false, toldAt: at(8 + n * 3 + i),
    }))),
  };
}
