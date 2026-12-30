/** „Odkryta mapa”: the ring, the numbers behind it and the districts one by one. */
import { useMemo } from 'react';
import { useQuery, useSession } from '../../api';
import { Button, Eyebrow, feel, Icon } from '../../kit';
import { useFormat, useT } from '../../i18n/core';
import { CITY } from '../../config/business';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { useDiscovery, usePlaces } from './places';
import { Ring } from './Ring';
import './mapa.css';

export default function Uncovered({ close }: SheetProps<'uncovered'>) {
  const t = useT(copy);
  const f = useFormat();
  const signedIn = Boolean(useSession()?.me);
  const { pins, cards } = usePlaces();
  const { quarters, places, share } = useDiscovery(pins);
  const points = useQuery('points.get', {}, { enabled: signedIn }).data;
  const saved = useQuery('saves.list', {}, { enabled: signedIn }).data;

  const districts = useMemo(() => {
    const found = new Map<string, { seen: number; all: number }>();
    for (const pin of pins) {
      const name = cards.get(pin.id)?.district;
      if (!name) continue;
      const row = found.get(name) ?? { seen: 0, all: 0 };
      found.set(name, { seen: row.seen + Number(pin.visited), all: row.all + 1 });
    }
    return [...found].sort(([a, x], [b, y]) => y.seen / y.all - x.seen / x.all || y.all - x.all || a.localeCompare(b));
  }, [pins, cards]);

  const stats = [
    { value: `${quarters.seen}/${quarters.all}`, name: t('quarters') },
    { value: `${places.seen}/${places.all}`, name: t('placesSeen') },
    ...(points ? [{ value: f.number(points.visits, 0), name: t('visits', { count: points.visits }) }, { value: f.number(points.balance, 0), name: t('points', { count: points.balance }) }] : []),
    ...(saved ? [{ value: f.number(saved.venues.length, 0), name: t('saved', { count: saved.venues.length }) }] : []),
    { value: f.number(quarters.all - quarters.seen, 0), name: t('ahead', { count: quarters.all - quarters.seen }) },
  ];
  const tap = () => {
    close();
    router.select('guest.tap');
  };
  return (
    <div className="un">
      <Eyebrow>{t('uncovered')}</Eyebrow>
      <header>
        <Ring value={share} size={108} stroke={9} dot><b>{Math.round(share * 100)}%</b><small>{t('uncoveredWord')}</small></Ring>
        <div><h1>{t('yourMap', { city: t('ofCity') })}</h1><p>{t(quarters.seen ? 'fogMoves' : 'fogStands', { city: CITY.name })}</p></div>
      </header>
      <div className="un-stats">
        {stats.map((stat, i) => <div key={stat.name} style={{ animationDelay: `${i * 45}ms` }}><b>{stat.value}</b><span>{stat.name}</span></div>)}
      </div>
      {districts.length ? (
        <>
          <Eyebrow>{t('districts')}</Eyebrow>
          <div className="un-rows">
            {districts.map(([name, { seen, all }]) => (
              <button key={name} type="button" data-press="" aria-label={t('districtLabel', { name, seen, all })} onClick={() => (feel('przeskok'), close({ district: name }))}>
                <i data-on={seen > 0 || undefined}><Icon name="check" size={14} weight={2.6} /></i>
                <span><b>{name}</b><small>{t('ofPlaces', { seen, all })}</small></span>
                <em>{Math.round((seen / all) * 100)}%</em>
              </button>
            ))}
          </div>
        </>
      ) : null}
      <p className="un-hint"><Icon name="info" size={17} weight={1.8} />{t('hint')}</p>
      <Button icon="scan" onPress={tap}>{t('toTap')}</Button>
    </div>
  );
}
