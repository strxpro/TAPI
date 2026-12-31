/** „Idę do…”: the name, how far it still is, and the maps of the phone for the turns. The way itself is a straight line. */
import { useEffect, useRef } from 'react';
import { metresBetween, minutesByBike, minutesOnFoot } from '../../api';
import type { LatLng } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Icon, Nazwa } from '../../kit';
import { copy } from './copy';
import { endGoing, startGoing, type Going } from './going';
import { MODES, openWay } from './Way';

/** Closer than this one stands at the door, m. */
const THERE = 35;

export function GoingBar({ to, me, onCentre, onAsk }: { to: Going; me: (LatLng & { accuracyM: number }) | null; onCentre(): void; onAsk(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const metres = me ? metresBetween(me, to) : null;
  const there = metres !== null && metres < THERE + Math.min(30, me?.accuracyM ?? 0);
  const said = useRef(false);
  useEffect(() => {
    if (!there || said.current) return;
    said.current = true;
    feel('zatrzask');
  }, [there]);
  const minutes = metres === null ? null : to.mode === 'walk' ? minutesOnFoot(metres) : to.mode === 'bike' ? minutesByBike(metres) : null;
  return (
    <section className="go" aria-label={`${t('going')} ${to.name}`}>
      <header>
        <div><small>{t('going')}</small><Nazwa max={30} lines={2}>{to.name}</Nazwa></div>
        <button type="button" className="go-end" data-press="" aria-label={t('stop')} onClick={() => (feel('cofnij'), endGoing())}><Icon name="close" size={18} weight={2.4} /></button>
      </header>
      <p role="status">
        {there ? <b>{t('here2')}</b> : metres === null ? <button type="button" data-press="" onClick={onAsk}>{t('noPlace')}</button> : <><b>{minutes ? t('aboutMin', { count: minutes }) : f.distance(metres)}</b> <span>{minutes ? t('leftLine', { distance: f.distance(metres) }) : t('leftLine', { distance: '' }).trim()}</span></>}
      </p>
      <div className="go-modes" role="radiogroup" aria-label={t('way')}>
        {MODES.map(([mode, icon]) => (
          <button key={mode} type="button" role="radio" data-press="" aria-checked={to.mode === mode} aria-label={t(mode)} onClick={() => (feel('przeskok'), startGoing({ ...to, mode }))}><Icon name={icon} size={22} weight={1.9} /></button>
        ))}
      </div>
      <div className="go-do">
        <button type="button" className="map-round" data-press="" aria-label={t('centre')} onClick={onCentre}><Icon name="near" size={21} weight={1.9} /></button>
        <Button onPress={() => openWay(to, to.mode)}>{t('openMaps')}</Button>
      </div>
    </section>
  );
}
