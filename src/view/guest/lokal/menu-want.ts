/** What somebody looks for in a menu, and what is left of it then. */
import type { DietTag, L10n, MenuItem, MenuSection } from '../../api/contract';
import { findAll, type Hit } from './menu-find';

export interface Want {
  diets: readonly DietTag[];
  /** `null` = any price, also none given. */
  upTo: number | null;
  photo: boolean;
  /** Only what they have today. */
  here: boolean;
  /** The cheapest first, all sections together. */
  cheap: boolean;
}
export const ANY: Want = { diets: [], upTo: null, photo: false, here: false, cheap: false };
export const howMany = (want: Want): number => want.diets.length + [want.upTo !== null, want.photo, want.here, want.cheap].filter(Boolean).length;

export const DIETS: readonly DietTag[] = ['vegetarian', 'vegan', 'gluten_free', 'spicy'];
/** Vegan is vegetarian too. */
const suits = (dish: MenuItem, diet: DietTag): boolean => dish.diet.includes(diet) || (diet === 'vegetarian' && dish.diet.includes('vegan'));
/** A dish without a price is never said to be within one. */
export const fits = (dish: MenuItem, want: Want): boolean =>
  want.diets.every((diet) => suits(dish, diet)) && (want.upTo === null || (dish.priceGrosze !== null && dish.priceGrosze <= want.upTo)) && (!want.photo || dish.photo !== null) && (!want.here || dish.available);

export const dishesOf = (menu: readonly MenuSection[]): MenuItem[] => menu.flatMap(({ items }) => items);

/** What this venue has really said about its dishes: nothing else may be asked for. */
export interface Offer {
  diets: DietTag[];
  prices: number[];
  photo: boolean;
  here: boolean;
}
export function offerOf(dishes: readonly MenuItem[]): Offer {
  const some = (test: (dish: MenuItem) => boolean) => dishes.some(test) && !dishes.every(test);
  return {
    diets: DIETS.filter((diet) => dishes.some((dish) => suits(dish, diet))),
    prices: [...new Set(dishes.flatMap(({ priceGrosze }) => priceGrosze ?? []))].sort((a, b) => a - b),
    photo: some(({ photo }) => photo !== null),
    here: some(({ available }) => available),
  };
}

export interface Group {
  id: string;
  /** `null`: everything together, from the cheapest. */
  name: L10n | null;
  /** With the section it comes from: that says what it is. */
  dishes: readonly { dish: MenuItem; section: L10n }[];
}
export interface Left {
  groups: readonly Group[];
  count: number;
  hits: ReadonlyMap<MenuItem, Hit>;
}
export function leftOf(menu: readonly MenuSection[], want: Want, query: string, say: (text: L10n) => string): Left {
  const all = menu.flatMap(({ id, name, items }) => items.filter((dish) => fits(dish, want)).map((dish) => ({ dish, section: name, id })));
  const written = query.trim() !== '';
  const found = written ? findAll(query, all, ({ dish, section }) => ({ name: say(dish.name), rest: `${say(dish.note)} ${say(section)}` })) : null;
  const left = found ? all.filter((one) => found.has(one)) : all;
  const hits = new Map([...(found ?? [])].map(([one, hit]) => [one.dish, hit]));
  if (want.cheap) {
    const dishes = [...left].sort((a, b) => (a.dish.priceGrosze ?? Infinity) - (b.dish.priceGrosze ?? Infinity) || 0);
    return { groups: dishes.length ? [{ id: 'cheap', name: null, dishes }] : [], count: left.length, hits };
  }
  const groups = menu.map(({ id, name }) => ({ id, name, dishes: left.filter((one) => one.id === id) })).filter(({ dishes }) => dishes.length);
  return { groups, count: left.length, hits };
}

/** Which of them take the whole width: the first, now and then another, whatever needs more words, and nobody stands alone beside a hole. */
export function rhythm(dishes: readonly MenuItem[]): boolean[] {
  const alone = (i: number) => i >= dishes.length || dishes[i]!.discount !== null;
  const wide: boolean[] = [];
  let pairs = Infinity;
  while (wide.length < dishes.length) {
    const i = wide.length;
    if (alone(i) || alone(i + 1) || pairs >= (dishes[i]!.photo ? 1 : 2)) {
      wide.push(true);
      pairs = 0;
    } else {
      wide.push(false, false);
      pairs++;
    }
  }
  return wide;
}
