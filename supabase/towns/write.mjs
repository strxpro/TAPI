/** Writes the list down (see `src/view/api/towns/code.ts`). Only `make.mjs` uses it. */
import { DIGITS, HIGH, LETTERS, SIGNS, SPLIT, byRule } from '../../src/view/api/towns/code.ts';

export function packName(name) {
  const packed = name.split(SPLIT).map((word, i) => {
    const small = word.toLowerCase();
    return i % 2 || word === byRule(small, i === 0) ? small : `^${small}`;
  }).join('');
  return packed.replace(/[^\0-\x7f]/g, (sign) => LETTERS[SIGNS.indexOf(sign)] ?? '?');
}
export const sizeOf = (people) => Math.max(0, Math.round(Math.log2(people / 1000) * 4));
const cell = (degrees) => Math.round(degrees * 100);

export function pack(towns) {
  const groups = new Map();
  for (const town of [...towns].sort((a, b) => (a.region < b.region ? -1 : a.region > b.region ? 1 : 0))) groups.set(town.region, [...(groups.get(town.region) ?? []), town]);
  const regions = [];
  const names = [];
  const far = ['', ''];
  let sizes = '';
  for (const [region, all] of groups) {
    const south = Math.min(...all.map(({ lat }) => cell(lat)));
    const west = Math.min(...all.map(({ lng }) => cell(lng)));
    const row = Math.max(...all.map(({ lng }) => cell(lng))) - west + 1;
    regions.push([region, south, west, row, all.length]);
    const placed = all.map((town) => ({ town, at: (cell(town.lat) - south) * row + cell(town.lng) - west }));
    placed.sort((a, b) => a.at - b.at || b.town.people - a.town.people || (a.town.name < b.town.name ? -1 : 1));
    let last = 0;
    for (const { town, at } of placed) {
      const step = at - last;
      last = at;
      far[0] += String.fromCharCode(HIGH + (step >> 6));
      far[1] += DIGITS[step & 63];
      sizes += DIGITS[sizeOf(town.people)];
      names.push(packName(town.name));
    }
  }
  return { regions, names: names.join('\n'), far: far.join(''), sizes };
}
