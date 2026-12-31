/** A place for our list: from a few fields, or from the text of a file. No React. */
import type { DateKey, ListedInput } from '../../api/contract';

export const keyOf = (name: string): string =>
  name.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/\p{Mn}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).replace(/-+$/, '') || 'lokal';

/** „www.lokal.pl” is typed more often than the whole address. */
const wholeLink = (text: string): string => (/^https?:/i.test(text) ? text.replace(/^http:/i, 'https:') : `https://${text}`);
const hostOf = (link: string): string => {
  try {
    return new URL(link).hostname.replace(/^www\./, '');
  } catch {
    return link;
  }
};

export function listedByHand(card: Pick<ListedInput, 'name' | 'kind' | 'address' | 'lat' | 'lng'>, website: string, phone: string, checkedOn: DateKey): ListedInput {
  const link = wholeLink(website.trim());
  return { key: keyOf(card.name), ...card, website: link, phone: phone.trim() || null, checkedOn, sources: [{ name: hostOf(link), url: link }] };
}

/** The places in the text: a list, one place, or a list under `places`. `null` = not such a file. The engine checks the rest. */
export function placesIn(text: string): ListedInput[] | null {
  let read: unknown;
  try {
    read = JSON.parse(text);
  } catch {
    return null;
  }
  const inside = typeof read === 'object' && read !== null && 'places' in read ? read.places : read;
  const all: unknown[] = Array.isArray(inside) ? inside : [inside];
  if (!all.length || !all.every((one) => typeof one === 'object' && one !== null && 'key' in one && 'name' in one)) return null;
  // Pictures have a way of their own, with an author and a label.
  return all.map((one) => {
    const { photos: _photos, logo: _logo, ...place } = one as ListedInput & { photos?: unknown; logo?: unknown };
    return place;
  });
}
