/** „Idę do…” over the map: how far it still is, back into the guide, or the end of the way. */
import { metresBetween, minutesByBike, minutesOnFoot } from '../../api';
import type { LatLng } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Icon, Nazwa } from '../../kit';
import { copy as way } from '../dojazd/copy';
import { copy } from './copy';
import { endGoing, startGoing, type Going } from './going';

export function GoingBar({ to, me, onCentre, onAsk }: { to: Going; me: (LatLng & { accuracyM: number }) | null; onCentre(): void; onAsk(): void }) {
  const t = useT(copy);
  const w = useT(way);
  const f = useFormat();
  const metres = me ? metresBetween(me, to) : null;
  const minutes = metres === null ? null : to.mode === 'bike' ? minutesByBike(metres) : minutesOnFoot(metres);
  return (
    <section className="go" aria-label={`${w('going')} ${to.name}`}>
      <header>
        <div><small>{w('going')}</small><Nazwa max={30} lines={2}>{to.name}</Nazwa></div>
        <button type="button" className="go-end" data-press="" aria-label={w('stop')} onClick={() => (feel('cofnij'), endGoing())}><Icon name="close" size={18} weight={2.4} /></button>
      </header>
      <p role="status">{metres === null || minutes === null ? <button type="button" data-press="" onClick={onAsk}>{t('noPlace')}</button> : <><b>{w('about', { count: minutes })}</b> <span>{f.distance(metres)} {w('straight')}</span></>}</p>
      <div className="go-do">
        <button type="button" className="map-round" data-press="" aria-label={t('centre')} onClick={onCentre}><Icon name="near" size={21} weight={1.9} /></button>
        <Button onPress={() => (feel('rosnie'), startGoing(to))}>{w('resume')}</Button>
      </div>
    </section>
  );
}
