/** Finding a dish while its name is being written: without Polish letters, in any order of words, and with a slip of the finger. */

/** One letter in, one letter out, so a place in the result is the same place in the text. */
export const plain = (text: string): string =>
  Array.from({ length: text.length }, (_, i) => {
    const letter = text[i]!.toLowerCase();
    return letter === 'ł' ? 'l' : (letter.normalize('NFD')[0] ?? letter);
  }).join('');

export type Range = readonly [from: number, to: number];
interface Piece { word: string; at: number }

const wordsIn = (text: string): Piece[] => [...plain(text).matchAll(/[\p{L}\p{N}]+/gu)].map(({ 0: word, index }) => ({ word, at: index }));

/** How many letters are wrong between what was written and the beginning of a word; stops counting above `most`. */
function slips(typed: string, word: string, most: number): number {
  const target = word.slice(0, typed.length + most);
  let row = Array.from({ length: target.length + 1 }, (_, i) => i);
  let before = row;
  for (let i = 1; i <= typed.length; i++) {
    const next = [i];
    for (let j = 1; j <= target.length; j++) {
      let cost = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + Number(typed[i - 1] !== target[j - 1]));
      // Two letters the wrong way round are one slip.
      if (i > 1 && j > 1 && typed[i - 1] === target[j - 2] && typed[i - 2] === target[j - 1]) cost = Math.min(cost, before[j - 2]! + 1);
      next.push(cost);
    }
    if (Math.min(...next) > most) return Infinity;
    [before, row] = [row, next];
  }
  // The rest of the word has not been written yet.
  return Math.min(...row);
}
const forgiven = (length: number): number => (length < 4 ? 0 : length < 8 ? 1 : 2);

export interface Searched { name: string; rest: string }
export interface Hit { slip: boolean; marks: readonly Range[] }

/** `null` = not this one. Every written word must be somewhere: in the name, or in the note and the section. */
export function findIn(query: string, { name, rest }: Searched): Hit | null {
  const typed = wordsIn(query);
  if (!typed.length) return { slip: false, marks: [] };
  const inName = wordsIn(name);
  const inRest = wordsIn(rest);
  const marks: Range[] = [];
  let slip = false;
  for (const { word } of typed) {
    const starts = inName.filter((one) => one.word.startsWith(word));
    const inside = starts.length || word.length < 3 ? starts : inName.filter((one) => one.word.includes(word));
    if (inside.length) {
      marks.push(...inside.map((one): Range => [one.at + one.word.indexOf(word), one.at + one.word.indexOf(word) + word.length]));
      continue;
    }
    if (inRest.some((one) => one.word.startsWith(word) || (word.length > 3 && one.word.includes(word)))) continue;
    const most = forgiven(word.length);
    const near = most ? inName.filter((one) => one.word.length > 2 && one.word[0] === word[0] && slips(word, one.word, most) <= most) : [];
    if (near.length) marks.push(...near.map((one): Range => [one.at, one.at + one.word.length]));
    else if (!most || !inRest.some((one) => one.word[0] === word[0] && slips(word, one.word, most) <= most)) return null;
    slip = true;
  }
  return { slip, marks: marks.sort((a, b) => a[0] - b[0]) };
}

/** Whoever wrote it well sees only that. The near ones come when there is nothing else. */
export function findAll<T>(query: string, list: readonly T[], of: (one: T) => Searched): Map<T, Hit> {
  const hits = list.flatMap((one) => { const hit = findIn(query, of(one)); return hit ? [[one, hit] as const] : []; });
  const exact = hits.filter(([, hit]) => !hit.slip);
  return new Map(exact.length ? exact : hits);
}

/** Always the same for the same dish, different from its neighbours. */
export function hashOf(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b);
  return (hash ^ (hash >>> 13)) >>> 0;
}
