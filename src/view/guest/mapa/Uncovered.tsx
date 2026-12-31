/** „Twoja mapa”: how many places of the town are already mine, which ones still lie under the ice, the numbers behind it and the districts one by one. */
import { useEffect, useId, useMemo, useState, type CSSProperties } from 'react';
import { districtAt, metresBetween, useQuery, useSession, useTown, type Here } from '../../api';
import { useTrail } from '../../map';
import type { VenuePin } from '../../api/contract';
import { POINTS } from '../../config/business';
import { location } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Icon, Okno, PIN, pinPath, say, TextButton } from '../../kit';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { ICE_BOX, SPLINTERS } from '../lokal/ice';
import { copy } from './copy';
import { inTown, useDiscovery, usePlaces } from './places';
import { Ring } from './Ring';
import './mapa.css';
import './uncovered.css';

/** More of them make a wall, not an invitation: the rest is on the map. */
const SHOWN = 12;
const PINS = 84;

/** Where I am, only when the phone has already been allowed to say it: this sheet asks for nothing. */
function useHere(): Here | null {
  const { town } = useTown();
  const [here, setHere] = useState<Here | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      if ((await location.permission().catch(() => null)) !== 'granted') return;
      const found = await location.get({ maxAgeMs: 300_000, timeoutMs: 8_000 }).catch(() => null);
      if (alive && found?.status === 'ok' && inTown(found, town)) setHere(found);
    })();
    return () => void (alive = false);
  }, [town]);
  return here;
}

export default function Uncovered({ close }: SheetProps<'uncovered'>) {
  const t = useT(copy);
  const f = useFormat();
  const { pins: everywhere, town } = usePlaces();
  const pins = useMemo(() => everywhere.filter((pin) => !pin.listed), [everywhere]);
  const { quarters, places, share } = useDiscovery(pins);
  const my = useQuery('map.stats', { town: town.id }).data?.my;
  const here = useHere();
  const { trail, forget } = useTrail(useSession()?.me?.id ?? null);
  const name = f.pick(town.name);
  const district = useMemo(() => (here ? districtAt(here, pins) : null), [here, pins]);
  const album = useMemo(() => {
    const far = (pin: VenuePin) => (here ? metresBetween(here, pin) : 0);
    const sorted = [...pins].sort((a, b) => far(a) - far(b));
    return { missing: sorted.filter((pin) => !pin.visited).slice(0, SHOWN), mine: sorted.filter((pin) => pin.visited).slice(0, SHOWN) };
  }, [pins, here]);

  const districts = useMemo(() => {
    const found = new Map<string, { seen: number; all: number }>();
    for (const { district: quarter, visited } of pins) {
      if (!quarter) continue;
      const row = found.get(quarter) ?? { seen: 0, all: 0 };
      found.set(quarter, { seen: row.seen + Number(visited), all: row.all + 1 });
    }
    return [...found].sort(([a, x], [b, y]) => y.seen / y.all - x.seen / x.all || y.all - x.all || a.localeCompare(b));
  }, [pins]);

  const ahead = quarters.all - quarters.seen;
  const left = places.all - places.seen;
  const stats = [
    { value: `${quarters.seen}/${quarters.all}`, name: t('quarters') },
    { value: f.number(ahead, 0), name: t('ahead', { count: ahead }) },
    ...(my ? [
      { value: f.number(my.saved, 0), name: t('saved', { count: my.saved }) },
      { value: f.number(my.followed, 0), name: t('followed', { count: my.followed }) },
      { value: f.number(my.discoveryPoints, 0), name: t('discovery', { count: my.discoveryPoints }) },
    ] : []),
  ];
  const tap = () => {
    close();
    router.select('guest.tap');
  };
  const wipe = () => {
    feel('cofnij');
    forget();
    say(t('trailGone'));
    close({ forget: true });
  };
  const pinOf = (pin: VenuePin) => (
    <li key={pin.id}>
      <button type="button" data-press="" {...barwa(pin)} aria-label={t('findIt', { name: pin.name, state: t(pin.visited ? 'visited' : 'iced') })} onPointerDown={() => feel(pin.visited ? 'ugiecie' : 'pekniecie')} onClick={() => close({ venueId: pin.id })}>
        <span><Okno size={PINS} photo={pin.cover ?? null} kind={pin.kind} hue={pin} />{pin.visited ? null : <Ice />}</span>
        <b>{pin.name}</b>
      </button>
    </li>
  );
  return (
    <div className="un">
      <header>
        <div>
          <h1>{t('yourMap')}</h1>
          <p className="un-count"><b>{f.number(places.seen, 0)}</b><span>{t('ofAll', { all: places.all })}<small>{t('known', { count: places.seen })}</small></span></p>
        </div>
        <Ring value={share} size={104} stroke={13} dot><b>{Math.round(share * 100)}%</b><small>{t('uncovered')}</small></Ring>
      </header>
      <p className="un-where">{district ? t('youIn', { city: name, district }) : t(quarters.seen ? 'fogMoves' : 'fogStands', { city: name })}{places.seen ? <b>{left ? t('leftHere', { count: left }) : t('leftNone')}</b> : null}</p>
      {album.missing.length ? <section><h2>{t('missing')}</h2><ul className="un-pins">{album.missing.map(pinOf)}</ul></section> : null}
      <Button icon="scan" onPress={tap}>{t('toTap')}</Button>
      <p className="un-hint">{t('hint', { points: POINTS.visit + POINTS.firstVisit })}</p>
      {album.mine.length ? <section><h2>{t('mine')}</h2><ul className="un-pins">{album.mine.map(pinOf)}</ul></section> : null}
      <dl className="un-stats">
        {stats.map((stat) => <div key={stat.name}><dt>{stat.name}</dt><dd>{stat.value}</dd></div>)}
      </dl>
      {districts.length ? (
        <section>
          <h2>{t('districts')}</h2>
          <div className="un-rows">
            {districts.map(([quarter, { seen, all }]) => (
              <button key={quarter} type="button" data-press="" aria-label={t('districtLabel', { name: quarter, seen, all })} onClick={() => (feel('przeskok'), close({ district: quarter }))} style={{ '--part': seen / all } as CSSProperties}>
                <i data-on={seen > 0 || undefined}><Icon name={seen > 0 ? 'check' : 'pin'} size={16} weight={2.4} /></i>
                <span><b>{quarter}</b><small>{t('ofPlaces', { seen, all })}</small></span>
                <em>{Math.round((seen / all) * 100)}%</em>
              </button>
            ))}
          </div>
        </section>
      ) : null}
      <p className="un-hint un-trail">{t('trail')}{trail.length ? <TextButton onPress={wipe}>{t('trailWipe')}</TextButton> : null}</p>
    </div>
  );
}

function Ice() {
  const id = useId();
  return (
    <svg className="un-ice" viewBox={ICE_BOX} width={PINS} height={PINS * PIN} aria-hidden="true">
      <clipPath id={id}><path d={pinPath(100, 100 * PIN)} /></clipPath>
      <g clipPath={`url(#${id})`}>
        {SPLINTERS.map(({ points, x, y, clear }, i) => <polygon key={i} points={points} opacity={1 - clear} style={{ '--x': `${x}px`, '--y': `${y}px` } as CSSProperties} />)}
      </g>
    </svg>
  );
}
