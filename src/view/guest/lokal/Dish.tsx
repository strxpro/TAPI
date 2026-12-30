import type { MenuItem } from '../../api/contract';
import { ALLERGENS } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Photo } from '../../kit';
import { copy } from './copy';
import { capital } from './parts';

/** One dish: the name and the price on one line, what is in it under them. `short`: on the page of the venue. */
export function DishRow({ dish, short = false }: { dish: MenuItem; short?: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const price = dish.priceGrosze === null ? null : f.money(dish.priceGrosze);
  const note = f.pick(dish.note);
  const list = dish.allergens;
  // "Vegan" already says "vegetarian".
  const diet = dish.diet.filter((one) => !(one === 'vegetarian' && dish.diet.includes('vegan'))).map((one) => t(one));
  const allergens = list === null ? w.legal.allergensUnknown : list.length ? t('contains', { list: list.map((one) => f.pick(ALLERGENS[one])).join(', ') }) : t('noAllergens');
  return (
    <li className="v-dish" data-out={dish.available ? undefined : ''}>
      <div>
        <p className="v-dish-name"><span>{f.pick(dish.name)}</span><b>{dish.available ? price : t('soldOut')}</b></p>
        {dish.discount ? <p className="v-dish-note">{t('discount', { regular: f.money(dish.discount.regularGrosze), lowest: f.money(dish.discount.lowest30Grosze) })}</p> : null}
        {note ? <p className="v-dish-text">{note}</p> : null}
        {short ? null : <p className="v-dish-note">{[diet.length ? `${capital(diet.join(', '))}.` : '', allergens].filter(Boolean).join(' ')}</p>}
      </div>
      {!short && dish.photo ? <Photo photo={dish.photo} size={72} radius={14} /> : null}
    </li>
  );
}
