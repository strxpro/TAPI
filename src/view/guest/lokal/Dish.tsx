import { useState } from 'react';
import type { DietTag, MenuItem, MenuSection } from '../../api/contract';
import { ALLERGENS } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { feel, Photo } from '../../kit';
import { copy } from './copy';
import { capital } from './parts';

const DIETS: readonly DietTag[] = ['vegetarian', 'vegan', 'gluten_free', 'spicy'];
export const dietsIn = (menu: readonly MenuSection[]): DietTag[] => DIETS.filter((diet) => menu.some(({ items }) => items.some((dish) => dish.diet.includes(diet))));
/** Vegan is vegetarian too. */
export const suits = (dish: MenuItem, diet: DietTag | null): boolean => diet === null || dish.diet.includes(diet) || (diet === 'vegetarian' && dish.diet.includes('vegan'));

/** A choice dims the rest of the menu instead of hiding it: the page does not jump, and what the friends eat is still there. */
export function DietKeys({ all, value, onChange }: { all: readonly DietTag[]; value: DietTag | null; onChange(value: DietTag | null): void }) {
  const t = useT(copy);
  if (!all.length) return null;
  return (
    <div className="l-diets" role="group" aria-label={t('diets')}>
      {all.map((diet) => (
        <button key={diet} type="button" data-press="" aria-pressed={value === diet} onClick={() => { feel(value === diet ? 'dotyk' : 'wybor'); onChange(value === diet ? null : diet); }}>{t(diet)}</button>
      ))}
    </div>
  );
}

/** One dish: the name and the price on one line, what is in it under them. Touched, it tells everything the venue has written. */
export function DishRow({ dish, dim = false, currency }: { dish: MenuItem; dim?: boolean; currency?: 'PLN' | 'EUR' }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const [open, setOpen] = useState(false);
  const money = (grosze: number) => f.money(grosze, currency ? { currency } : {});
  const note = f.pick(dish.note);
  const list = dish.allergens;
  // "Vegan" already says "vegetarian".
  const diet = dish.diet.filter((one) => !(one === 'vegetarian' && dish.diet.includes('vegan'))).map((one) => t(one));
  const allergens = list === null ? w.legal.allergensUnknown : list.length ? t('contains', { list: list.map((one) => f.pick(ALLERGENS[one])).join(', ') }) : t('noAllergens');
  return (
    <li className="l-dish" data-dim={dim || undefined} data-out={dish.available ? undefined : ''}>
      <button type="button" data-press="" aria-expanded={open} onClick={() => { feel('dotyk'); setOpen(!open); }}>
        {dish.photo ? <Photo photo={dish.photo} size={56} radius={16} /> : null}
        <span className="l-dish-main">
          <b>{f.pick(dish.name)}</b>
          {note || diet.length ? <small>{[note, diet.join(', ')].filter(Boolean).join(note.endsWith('.') ? ' ' : ', ')}</small> : null}
        </span>
        <i>{!dish.available ? t('soldOut') : dish.priceGrosze === null ? null : money(dish.priceGrosze)}</i>
      </button>
      {dish.discount ? <p>{t('discount', { regular: money(dish.discount.regularGrosze), lowest: money(dish.discount.lowest30Grosze) })}</p> : null}
      {open ? (
        <div className="l-dish-more">
          {dish.photo ? <Photo photo={dish.photo} height={210} radius={22} /> : null}
          <p>{capital(allergens)}{dish.priceGrosze === null ? ` ${t('askPrice')}` : ''}</p>
        </div>
      ) : null}
    </li>
  );
}
