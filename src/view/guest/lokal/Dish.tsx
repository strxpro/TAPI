/** A dish in the menu: its photograph in a frame, or the thing it is, cut out of paper. Touched, it grows into everything the venue has written about it. */
import { createContext, use, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { L10n, MenuItem, VenueKind } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { feel, Photo, Rysunek, windowPath } from '../../kit';
import { watchSize } from '../../kit/okno/watch';
import { copy } from './copy';
import { Still, Thing, type ThingName } from './menu-art';
import { menuCopy } from './menu-copy';
import type { Range } from './menu-find';
import { thingOf } from './menu-kind';
import { rhythm, type Group } from './menu-want';
import './menu.css';

/** What a menu belongs to. */
export interface Place {
  id: string;
  kind: VenueKind;
  currency?: 'PLN' | 'EUR';
}
export const SIGNS = { vegetarian: 'carrot', vegan: 'sprout', gluten_free: 'wheat', spicy: 'chili' } as const satisfies Record<string, ThingName>;

/** Tells a dish that it is about to be seen. A menu of eighty draws only what is near. */
export const NearContext = createContext<((el: Element, seen: () => void) => () => void) | null>(null);

/** „Vegan” already says „vegetarian”. */
export const dietsOf = ({ diet }: MenuItem) => diet.filter((one) => !(one === 'vegetarian' && diet.includes('vegan')));

export function usePrice({ currency }: Pick<Place, 'currency'>): (grosze: number) => string {
  const f = useFormat();
  return (grosze) => f.money(grosze, currency ? { currency } : {});
}

/** The thing of a dish. A mug or an hour at the potter's wheel is nothing to eat: the thing of the place stands there. */
export function Thingy({ dish, section, kind }: { dish: MenuItem; section: L10n; kind: VenueKind }) {
  const name = thingOf(dish, section, kind);
  return name ? <Still name={name} of={dish.id} /> : <span className="m-other"><Rysunek kind={kind} /></span>;
}

/** „61 zł” and „30 cm” never part at the end of a line. */
export const whole = (text: string): string => text.replace(/(\d) (?=(zł|€|cm|ml|g|l)(?![a-ząćęłńóśźż]))/g, '$1\u00a0');

const Marked = ({ text, marks }: { text: string; marks: readonly Range[] | undefined }) => {
  if (!marks?.length) return text;
  const parts = [];
  let at = 0;
  for (const [from, to] of marks) {
    if (from < at) continue;
    parts.push(text.slice(at, from), <mark key={from}>{text.slice(from, to)}</mark>);
    at = to;
  }
  return <>{parts}{text.slice(at)}</>;
};

export interface DishProps {
  dish: MenuItem;
  section: L10n;
  place: Place;
  wide: boolean;
  marks?: readonly Range[] | undefined;
  onOpen(dish: MenuItem, section: L10n): void;
}
export function Dish({ dish, section, place, wide, marks, onOpen }: DishProps) {
  const t = useT(copy);
  const m = useT(menuCopy);
  const f = useFormat();
  const price = usePrice(place);
  const el = useRef<HTMLButtonElement>(null);
  const watch = use(NearContext);
  const [near, setNear] = useState(watch === null);
  useEffect(() => (near || !watch || !el.current ? undefined : watch(el.current, () => setNear(true))), [near, watch]);
  const name = f.pick(dish.name);
  const note = whole(f.pick(dish.note));
  const diets = dietsOf(dish);
  return (
    <button
      ref={el} type="button" className="m-dish" data-press="" data-glide={dish.id} data-wide={wide || undefined} data-shot={dish.photo ? '' : undefined} data-out={dish.available ? undefined : ''}
      onClick={() => { feel('dotyk'); onOpen(dish, section); }}
    >
      {dish.photo ? <span className="m-shot">{near ? <Photo photo={dish.photo} /> : null}</span> : null}
      <span className="m-words">
        <b><Marked text={name} marks={marks} /></b>
        {note ? <small>{note}</small> : null}
        {diets.length ? <span className="m-signs">{diets.map((one) => <span key={one} role="img" aria-label={m(`diet_${one}`)}>{near ? <Thing name={SIGNS[one]} /> : null}</span>)}</span> : null}
        {dish.discount ? <small className="m-was">{t('discount', { regular: price(dish.discount.regularGrosze), lowest: price(dish.discount.lowest30Grosze) })}</small> : null}
        <i>{!dish.available ? t('soldOut') : dish.priceGrosze === null ? null : price(dish.priceGrosze)}</i>
      </span>
      {dish.photo ? null : <span className="m-pic">{near ? <Thingy dish={dish} section={section} kind={place.kind} /> : null}</span>}
    </button>
  );
}

const SHOT = { wide: 214, half: 132, inset: 7, open: 0.94, corner: 24 } as const;

/** Dishes one after another, wide and narrow. The window of a photograph is cut once for all of them. */
export function Dishes({ dishes, place, hits, onOpen }: { dishes: Group['dishes']; place: Place; hits?: ReadonlyMap<MenuItem, { marks: readonly Range[] }>; onOpen: DishProps['onOpen'] }) {
  const box = useRef<HTMLDivElement>(null);
  const shots = dishes.some(({ dish }) => dish.photo);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    if (!shots || !box.current) return;
    setW(box.current.clientWidth);
    return watchSize(box.current, (size) => setW(size.w));
  }, [shots]);
  const wide = rhythm(dishes.map(({ dish }) => dish));
  const cut = (room: number, h: number) => `path('${windowPath({ x: 0, y: 0, w: room - 2 * SHOT.inset, h }, SHOT.open, SHOT.corner)}')`;
  return (
    <div ref={box} className="m-dishes" style={w ? { '--cut-wide': cut(w, SHOT.wide), '--cut-half': cut((w - 8) / 2, SHOT.half) } as CSSProperties : undefined}>
      {dishes.map(({ dish, section }, i) => <Dish key={dish.id} dish={dish} section={section} place={place} wide={wide[i] ?? true} marks={hits?.get(dish)?.marks} onOpen={onOpen} />)}
    </div>
  );
}
