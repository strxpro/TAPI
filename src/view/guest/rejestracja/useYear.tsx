/** „Z którego jesteś roku?”: the wheel with its words, for a page of its own and for a sheet. */
import { useState } from 'react';
import { LIMITS, oldEnough } from '../../config/business';
import { useT } from '../../i18n/core';
import { thisYear } from '../wejscie/entry';
import { copy } from './copy';
import { Kolo } from './Kolo';

/** Everybody alive is on it, and so are those who are still too young. Before a finger touches it, it stands at `STANDS`. */
const OLDEST = 100;
const YOUNGEST = 5;
const STANDS = 2000;

export function useYear() {
  const t = useT(copy);
  const [year, setYear] = useState<number | null>(null);
  const young = year !== null && oldEnough(year, thisYear(), LIMITS.minAge) === 'no';
  return {
    year,
    /** It can be taken. */
    ready: year !== null && !young,
    why: young ? t('bornYoung', { age: LIMITS.minAge }) : t('bornWhy'),
    word: year === null ? t('bornTurn') : t('bornTake', { year }),
    wheel: <Kolo label={t('bornWheel')} value={year} onChange={setYear} first={thisYear() - OLDEST} last={thisYear() - YOUNGEST} start={STANDS} />,
  };
}
