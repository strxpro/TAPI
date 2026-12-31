/** Everything the map can be narrowed by, besides the kinds on the chips. Each says how many places are left with it. */
import { useMemo, useState } from 'react';
import type { VenueTrait } from '../../api/contract';
import { countPins } from '../../api';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Icon, SheetHead, type IconName } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { extrasOf, NO_FILTER, passes, usePlaces } from './places';
import './mapa.css';

export default function Filters({ params, close }: SheetProps<'map-filters'>) {
  const t = useT(copy);
  const w = glossary[useLocale()];
  const { pins } = usePlaces();
  const [filter, setFilter] = useState(params.filter);
  const counts = useMemo(() => countPins(pins), [pins]);
  const left = pins.filter((pin) => passes(pin, filter)).length;
  const kept = pins.filter((pin) => pin.saved || pin.followed).length;
  const traits = (Object.entries(counts.traits) as [VenueTrait, number][]).filter(([trait]) => trait in w.traits).sort((a, b) => b[1] - a[1]);

  const row = (key: string, icon: IconName | null, name: string, count: number, on: boolean, flip: () => void) => (
    <button key={key} type="button" className="sift" data-press="" aria-pressed={on} disabled={!count && !on} onClick={() => (feel(on ? 'cofnij' : 'klocek'), flip())}>
      {on ? <Icon name="check" size={17} weight={2.6} /> : icon ? <Icon name={icon} size={17} weight={2} /> : null}<b>{name}</b><small>{count}</small>
    </button>
  );
  return (
    <div className="sifts">
      <SheetHead title={t('filters')} />
      <div>
        {row('open', 'clock', t('openNow'), counts.open, filter.open, () => setFilter({ ...filter, open: !filter.open }))}
        {row('offer', 'tag', t('withOffer'), counts.offer, filter.offer, () => setFilter({ ...filter, offer: !filter.offer }))}
        {kept ? row('kept', 'bookmark', t('kept'), kept, filter.kept, () => setFilter({ ...filter, kept: !filter.kept })) : null}
      </div>
      {traits.length ? <h2>{t('whatThere')}</h2> : null}
      <div>
        {traits.map(([trait, count]) => {
          const on = filter.traits.includes(trait);
          return row(trait, null, w.traits[trait], count, on, () => setFilter({ ...filter, traits: on ? filter.traits.filter((one) => one !== trait) : [...filter.traits, trait] }));
        })}
      </div>
      <Button onPress={() => close(filter)}>{t('showCount', { count: left })}</Button>
      {extrasOf(filter) ? <Button look="quiet" onPress={() => (feel('cofnij'), setFilter({ ...NO_FILTER, category: filter.category }))}>{t('clearAll')}</Button> : null}
    </div>
  );
}
