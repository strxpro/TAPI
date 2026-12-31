/** „Odkryta mapa”: the ring, six numbers behind it and the districts one by one. */
import { useEffect, useMemo, useState } from 'react';
import { districtAt, useQuery, type Here } from '../../api';
import { CITY, POINTS } from '../../config/business';
import { location } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Icon, SheetHead } from '../../kit';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { inCity, useDiscovery, usePlaces } from './places';
import { Ring } from './Ring';
import './mapa.css';

/** Where I am, only when the phone has already been allowed to say it: this sheet asks for nothing. */
function useHere(): Here | null {
  const [here, setHere] = useState<Here | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      if ((await location.permission().catch(() => null)) !== 'granted') return;
      const found = await location.get({ maxAgeMs: 300_000, timeoutMs: 8_000 }).catch(() => null);
      if (alive && found?.status === 'ok' && inCity(found)) setHere(found);
    })();
    return () => void (alive = false);
  }, []);
  return here;
}

export default function Uncovered({ close }: SheetProps<'uncovered'>) {
  const t = useT(copy);
  const f = useFormat();
  const { pins } = usePlaces();
  const { quarters, places, share } = useDiscovery(pins);
  const my = useQuery('map.stats').data?.my;
  const here = useHere();
  const district = useMemo(() => (here ? districtAt(here, pins) : null), [here, pins]);

  const districts = useMemo(() => {
    const found = new Map<string, { seen: number; all: number }>();
    for (const { district: name, visited } of pins) {
      if (!name) continue;
      const row = found.get(name) ?? { seen: 0, all: 0 };
      found.set(name, { seen: row.seen + Number(visited), all: row.all + 1 });
    }
    return [...found].sort(([a, x], [b, y]) => y.seen / y.all - x.seen / x.all || y.all - x.all || a.localeCompare(b));
  }, [pins]);

  const ahead = quarters.all - quarters.seen;
  const stats = [
    { value: `${quarters.seen}/${quarters.all}`, name: t('quarters') },
    { value: `${places.seen}/${places.all}`, name: t('placesSeen') },
    ...(my ? [
      { value: f.number(my.saved, 0), name: t('saved', { count: my.saved }) },
      { value: f.number(my.followed, 0), name: t('followed', { count: my.followed }) },
      { value: f.number(my.discoveryPoints, 0), name: t('discovery', { count: my.discoveryPoints }) },
    ] : []),
    { value: f.number(ahead, 0), name: t('ahead', { count: ahead }) },
  ];
  const tap = () => {
    close();
    router.select('guest.tap');
  };
  return (
    <div className="un">
      <SheetHead title={t('yourMap', { city: t('ofCity') })} sub={district ? t('youIn', { city: CITY.name, district }) : t(quarters.seen ? 'fogMoves' : 'fogStands', { city: CITY.name })} />
      <div className="un-ring"><Ring value={share} size={148} stroke={15} dot><b>{Math.round(share * 100)}%</b><small>{t('uncovered')}</small></Ring></div>
      <dl className="un-stats">
        {stats.map((stat, i) => <div key={stat.name} style={{ animationDelay: `${i * 40}ms` }}><dt>{stat.name}</dt><dd>{stat.value}</dd></div>)}
      </dl>
      {districts.length ? (
        <>
          <h2>{t('districts')}</h2>
          <div className="un-rows">
            {districts.map(([name, { seen, all }]) => (
              <button key={name} type="button" data-press="" aria-label={t('districtLabel', { name, seen, all })} onClick={() => (feel('przeskok'), close({ district: name }))}>
                <i data-on={seen > 0 || undefined}><Icon name={seen > 0 ? 'check' : 'pin'} size={16} weight={2.4} /></i>
                <span><b>{name}</b><small>{t('ofPlaces', { seen, all })}</small></span>
                <em>{Math.round((seen / all) * 100)}%</em>
              </button>
            ))}
          </div>
        </>
      ) : null}
      <p className="un-hint">{t('hint', { points: POINTS.visit + POINTS.firstVisit })}</p>
      <Button icon="scan" onPress={tap}>{t('toTap')}</Button>
    </div>
  );
}
