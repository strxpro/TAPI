/** What the sample people said about themselves, and how the sample town uses TAPI: „Kto i co” has something to count. */
import type { DateKey, GoesWith, HeardFrom, InterestId } from '../../contract';
import { CROWD, USAGE } from '../../../config/business';
import type { PersonRow, UsageRow } from '../schema';
import { addDays, weekdayOf } from '../time';
import { FIRST_TOWN } from '../../towns/first';

type Said = readonly [born: number, heard: HeardFrom | null, goes: GoesWith | null, home: boolean, likes?: readonly InterestId[]];
const SAID: Record<string, Said> = {
  ola: [2004, 'friend', 'friends', true], kuba: [2003, 'instagram', 'friends', true], mati: [2005, 'tiktok', 'friends', true, ['street_food', 'cinema', 'pizza']], zosia: [2006, 'friend', 'friends', true],
  hortek: [1981, 'sticker', 'partner', true], bronka: [1999, 'friend', 'partner', true, ['sweets', 'coffee', 'pizza']], zenobia: [1996, 'sticker', 'friends', true, ['art', 'coffee', 'breakfast']], gustaw: [1979, 'venue', 'family', true],
  lucjan: [1990, 'friend', 'family', true, ['breakfast', 'markets', 'pizza']], pelagia: [1994, 'instagram', 'alone', false], tytus: [2002, 'friend', 'friends', true], eulalia: [1997, 'instagram', 'partner', true, ['dinner', 'pizza', 'coffee']],
  wit: [2004, 'venue', 'friends', true, ['coffee', 'live_music']], dobrochna: [2003, 'friend', 'partner', true, ['sweets', 'dates', 'pizza']], klemens: [1971, null, 'family', false],
  balbina: [1988, 'sticker', 'family', true, ['breakfast', 'coffee']], remigiusz: [1984, 'friend', 'partner', true, ['dinner', 'drinks']], celina: [1993, 'instagram', 'friends', true, ['street_food', 'live_music']], donat: [1986, 'sticker', 'family', true, ['pizza', 'dinner']],
  jonasz: [1995, null, 'alone', true, ['books', 'coffee']], fabian: [1998, 'instagram', 'friends', true, ['street_food', 'drinks', 'pizza']], hortensja: [1968, 'venue', 'family', false], bazyli: [1992, 'friend', 'friends', true, ['live_music', 'vinyl']],
  marian: [1960, 'other', null, false], ludwika: [2001, 'sticker', 'friends', true, ['ice_cream', 'sweets']], maurycy: [2007, 'tiktok', 'friends', true, ['street_food', 'clubs']],
};
export const toldBy = (key: string): Partial<PersonRow> => {
  const said = SAID[key];
  if (!said) return {};
  const [birthYear, heardFrom, goesWith, home, interests] = said;
  return { birthYear, heardFrom, goesWith, home: home ? FIRST_TOWN : null, ...(interests && { interests: [...interests] }) };
};

/** On a usual day: how many times it was opened, its main thing done, and TAPI closed there. */
const SCREENS: Partial<Record<(typeof USAGE.screens)[number], readonly [open: number, done: number, left: number]>> = {
  city: [96, 0, 31], map: [41, 9, 17], venue: [58, 12, 11], event: [22, 6, 4], tap: [27, 19, 6], friends: [34, 3, 7], talk: [29, 21, 9], plan: [7, 3, 2], rewards: [18, 4, 3], search: [13, 0, 2], stories: [16, 0, 1], bookings: [6, 2, 1], me: [24, 0, 5], settings: [4, 0, 1],
};
/** Out of a hundred who see the greeting, how many see the next step. */
const STEPS: readonly (readonly [step: (typeof USAGE.steps)[number], share: number])[] = [
  ['hi', 100], ['guide1', 88], ['guide2', 84], ['guide3', 81], ['guide4', 79], ['mail', 61], ['code', 52], ['name', 49], ['born', 48], ['consents', 47], ['likes', 45], ['heard', 43], ['with', 42], ['home', 41], ['ready', 40],
];
/** Yesterday and before: what is done on this phone today stands beside it, not in it. */
export function usageSeed(today: DateKey): UsageRow[] {
  const rows: UsageRow[] = [];
  const put = (date: DateKey, at: UsageRow['at'], act: UsageRow['act'], n: number) => void (n > 0 && rows.push({ id: `sample|${date}|${at}|${act}`, demo: true, date, town: FIRST_TOWN.id, at, act, n }));
  for (let ago = 1; ago < CROWD.days; ago++) {
    const date = addDays(today, -ago);
    // Friday and Saturday are fuller, and there are more people than a month ago.
    const full = ([0.7, 0.7, 0.8, 0.9, 1.3, 1.5, 1.1][weekdayOf(date) - 1] ?? 1) * (1.15 - ago * 0.012);
    for (const [at, [open, done, left]] of Object.entries(SCREENS) as [UsageRow['at'], readonly [number, number, number]][]) {
      put(date, at, 'open', Math.round(open * full));
      put(date, at, 'done', Math.round(done * full));
      put(date, at, 'left', Math.round(left * full));
    }
    for (const [at, share] of STEPS) put(date, at, 'open', Math.round(share * full * 0.07));
  }
  return rows;
}
