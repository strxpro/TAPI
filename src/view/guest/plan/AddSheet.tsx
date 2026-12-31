/** Something more for the plan: what is open then and near, or whatever somebody types. */
import { useDeferredValue, useState } from 'react';
import { useQuery } from '../../api';
import type { PlanStop } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Empty, feel, SearchField, SheetHead, Stack, Wait, Wiersz } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { Trouble, useWords } from '../ekipa/parts';
import { useBenchOf } from './bench';
import { hueOf, Thing } from './Board';
import { copy } from './copy';
import { usePlanCurrency } from './Purse';
import { refOf } from './times';
import './plan.css';

export default function AddSheet({ params: { board }, close }: SheetProps<'plan-add'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const bench = useBenchOf(board);
  const currency = usePlanCurrency(bench?.draft);
  const [typed, setTyped] = useState('');
  const q = useDeferredValue(typed.trim());
  const [at] = useState(() => ({ request: bench?.request, stops: bench ? [...bench.refs] : [], day: bench?.day ?? 0 }));
  const found = useQuery('plans.options', { request: at.request!, stops: at.stops, day: at.day, ...(q && { q }) }, { enabled: Boolean(at.request), keepPrevious: true });
  if (!bench) return <Empty title={t('emptyPlan')} />;
  const take = ({ place }: PlanStop) => {
    feel('klocek');
    bench.add(refOf(place));
    close();
  };
  return (
    <>
      <SheetHead title={t('addTitle')} />
      <SearchField value={typed} onChange={setTyped} label={t('addSearch')} clearLabel={words.buttons.close} />
      {found.status === 'loading' ? <Wait rows={4} /> : found.status === 'error' ? <Trouble error={found.error} height={260} onAgain={() => void found.refetch()} />
        : !found.data.length ? <p className="pl-fine" role="status">{t('addNone')}</p> : (
          <Stack gap={0}>
            {found.data.map((stop) => (
              <Wiersz key={`${stop.place.type}:${stop.place.id}`} start={<span className="pl-add" data-bare={stop.place.cover?.cut ? undefined : stop.place.cover ? '' : undefined} aria-hidden="true" {...hueOf(stop.place)}><Thing place={stop.place} size={50} /></span>} end={stop.arrive} onPress={() => take(stop)}
                sub={[stop.place.district, stop.costGrosze === null ? t('priceThere') : stop.costGrosze ? t('costPerson', { money: f.money(stop.costGrosze, { currency }) }) : t('free')].filter(Boolean).join(' · ')}>{f.pick(stop.place.name)}</Wiersz>
            ))}
          </Stack>
        )}
    </>
  );
}
