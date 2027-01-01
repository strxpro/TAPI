/** What is being looked for, said in words: a part for every filter that is on, and the way to take it off. */
import type { Mood, VenueKind, VenueTrait } from '../../api/contract';
import { MOODS, TRAITS } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { GROUPS } from '../miasto/groups';
import { words as town } from '../miasto/words';
import { copy } from './copy';
import type { Wanted } from './store';

export interface Part {
  key: string;
  /** As it stands in the middle of a sentence: "otwarte teraz". */
  name: string;
  /** What to change to take it off. */
  off: Partial<Wanted>;
}
export const capital = (text: string): string => text.charAt(0).toLocaleUpperCase() + text.slice(1);
const small = (text: string): string => text.charAt(0).toLocaleLowerCase() + text.slice(1);
const DOT = '•';
export const dots = (level: number): string => DOT.repeat(level);

export function useParts(wanted: Wanted): Part[] {
  const t = useT(copy);
  const o = useT(town);
  const f = useFormat();
  const w = glossary[useLocale()];
  const { kinds } = wanted;
  const whole = GROUPS.filter((group) => group.kinds.every((kind) => kinds.includes(kind)));
  const rest = kinds.filter((kind) => !whole.some((group) => group.kinds.includes(kind)));
  const without = (gone: readonly VenueKind[]) => ({ kinds: kinds.filter((kind) => !gone.includes(kind)) });
  return [
    ...whole.map((group) => ({ key: group.id, name: small(o(group.id)), off: without(group.kinds) })),
    ...rest.map((kind) => ({ key: kind, name: small(w.venueKinds[kind]), off: without([kind]) })),
    ...(wanted.open ? [{ key: 'open', name: t('isOpen'), off: { open: false } }] : []),
    ...(wanted.at ? [{ key: 'at', name: t('isOpenAt', { time: f.time(wanted.at) }), off: { at: null } }] : []),
    ...(wanted.booking ? [{ key: 'booking', name: t('isBooking'), off: { booking: false } }] : []),
    ...(wanted.offer ? [{ key: 'offer', name: t('isOffer'), off: { offer: false } }] : []),
    ...(wanted.event ? [{ key: 'event', name: t('isEvent'), off: { event: false } }] : []),
    ...(wanted.followed ? [{ key: 'followed', name: t('isFollowed'), off: { followed: false } }] : []),
    ...wanted.moods.map((mood: Mood) => ({ key: mood, name: small(f.pick(MOODS[mood])), off: { moods: wanted.moods.filter((one) => one !== mood) } })),
    ...wanted.traits.map((trait: VenueTrait) => ({ key: trait, name: small(f.pick(TRAITS[trait].name)), off: { traits: wanted.traits.filter((one) => one !== trait) } })),
    ...(wanted.price ? [{ key: 'price', name: t('isPrice', { dots: dots(wanted.price) }), off: { price: null } }] : []),
    ...(wanted.rating ? [{ key: 'rating', name: t('isRating', { rating: wanted.rating.toLocaleString(f.locale, { minimumFractionDigits: 1 }) }), off: { rating: null } }] : []),
    ...(wanted.within ? [{ key: 'within', name: t('isNear', { count: wanted.within }), off: { within: null } }] : []),
    ...(wanted.district ? [{ key: 'district', name: wanted.district, off: { district: null } }] : []),
    ...(wanted.sort !== 'smart' ? [{ key: 'sort', name: t(`first_${wanted.sort}`), off: { sort: 'smart' as const } }] : []),
  ];
}
/** "Kawa, otwarte teraz, z nagrodą, Podgórze, najpierw najbliższe." */
export function useSentence(parts: readonly Part[], typed: string): string {
  const t = useT(copy);
  const q = typed.trim();
  const all = [...(q ? [t('quoted', { q })] : []), ...parts.map(({ name }) => name)];
  return all.length ? `${capital(all.join(', '))}.` : t('sayAll');
}
