/** What was typed against what a thing is called. Pure, so the words of the doors are tested without a screen. */

/** Without accents and capitals, the way the server compares. */
export const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/gi, 'l').toLowerCase();

/** Every typed word begins some word of it. */
export const says = (text: string, q: string): boolean => {
  const all = plain(text).split(/[^\p{L}\p{N}]+/u);
  const asked = plain(q).split(/\s+/).filter(Boolean);
  return asked.length > 0 && asked.every((part) => all.some((word) => word.startsWith(part)));
};

/** The doors the letters lead to: the ones called like that before the ones somebody only looks for with that word. */
export function doorsFor<T>(doors: readonly T[], q: string, name: (door: T) => string, words: (door: T) => string): T[] {
  const called = doors.filter((door) => says(name(door), q));
  return [...called, ...doors.filter((door) => !called.includes(door) && says(`${name(door)} ${words(door)}`, q))];
}
