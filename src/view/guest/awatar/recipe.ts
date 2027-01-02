/**
 * A drawn face as one short word: `face:` and one sign (0–9, a–z) for every part, always in the order of `PARTS`.
 * It travels where the address of a photograph does (`Person.avatar`), and the phone draws it (`draw.ts`).
 * New parts only go to the end and new kinds to the end of their list, so an old word always means the same face.
 */
import { FACE } from '../../config/face';

/** How many kinds of each part there are. */
export const PARTS = {
  skin: 12, shape: 6, hair: 26, hairColour: 16, eyes: 12, brows: 9, nose: 8, mouth: 12, beard: 9, marks: 7, glasses: 8, hat: 12, hatColour: 12, earrings: 6, wear: 12, wearColour: 12, ground: 12,
} as const;
export type Part = keyof typeof PARTS;
export type Recipe = Record<Part, number>;
export const PART_NAMES = Object.keys(PARTS) as Part[];

export const write = (recipe: Recipe): string => FACE + PART_NAMES.map((part) => recipe[part].toString(36)).join('');
/** What this app does not know yet, drawn by a newer one, is its first kind. */
export function read(word: string): Recipe {
  const signs = word.slice(FACE.length);
  return Object.fromEntries(PART_NAMES.map((part, i) => {
    const kind = Number.parseInt(signs[i] ?? '0', 36);
    return [part, kind < PARTS[part] ? kind : 0];
  })) as Recipe;
}

/** What a face usually has none of: the chance that it has some. */
const SOME: Partial<Record<Part, number>> = { beard: 0.26, marks: 0.4, glasses: 0.34, hat: 0.26, earrings: 0.3 };
/** The first kinds of hair colour are those people are born with. */
const BORN = 10;

/** A face out of `next`, which gives numbers from 0 to 1. */
export function faceOf(next: () => number): Recipe {
  const one = (part: Part): number => {
    const some = SOME[part];
    if (some !== undefined) return next() < some ? 1 + Math.floor(next() * (PARTS[part] - 1)) : 0;
    // The last mouth is a sad one: that is for whoever wants it.
    return Math.floor(next() * (part === 'hairColour' && next() < 0.8 ? BORN : part === 'mouth' ? PARTS.mouth - 1 : PARTS[part]));
  };
  const made = Object.fromEntries(PART_NAMES.map((part) => [part, one(part)])) as Recipe;
  // A shirt of the colour behind it would not be seen.
  if (made.wearColour === made.ground) made.wearColour = (made.wearColour + 5) % PARTS.wearColour;
  return made;
}
/** Always the same face for the same person: where the making of one begins. */
export function faceFor(id: string): Recipe {
  let seed = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) seed = Math.imul(seed ^ id.charCodeAt(i), 0x01000193);
  return faceOf(() => {
    seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d);
    seed = Math.imul(seed ^ (seed >>> 12), 0x297a2d39);
    seed ^= seed >>> 15;
    return (seed >>> 0) / 2 ** 32;
  });
}
/** Nobody starts with somebody else's moustache: the first drawing is a plain face. */
export const plainFor = (id: string): string => write({ ...faceFor(id), eyes: 0, brows: 1, mouth: 0, beard: 0, marks: 0, glasses: 0, hat: 0, earrings: 0 });
