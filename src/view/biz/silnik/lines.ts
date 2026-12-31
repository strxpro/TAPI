import { tie } from '../../i18n/core';

/** The words in lines that let the letters be as big as they can: `sizeOf(lines)` says how big that is. */
export function breakLines(text: string, most: number, widthOf: (line: string) => number, sizeOf: (lines: string[]) => number): string[] {
  // A one-letter word stays with the next one.
  const words = tie(text.trim()).split(/[ \n\t]+/).filter(Boolean);
  let best = [words.join(' ')];
  for (let count = 2; count <= Math.min(most, words.length); count++) {
    // The narrowest column the words fit into in `count` lines.
    let [low, high] = [0, widthOf(words.join(' '))];
    let found = best;
    for (let i = 0; i < 18; i++) {
      const middle = (low + high) / 2;
      const lines = pour(words, middle, widthOf);
      if (lines.length <= count) {
        found = lines;
        high = middle;
      } else low = middle;
    }
    // One more line has to be worth it.
    if (sizeOf(found) > sizeOf(best) * 1.06) best = found;
  }
  return best;
}
function pour(words: string[], width: number, widthOf: (line: string) => number): string[] {
  const lines: string[] = [];
  for (const word of words) {
    const last = lines.at(-1);
    const longer = last === undefined ? word : `${last} ${word}`;
    if (last !== undefined && widthOf(longer) <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}
