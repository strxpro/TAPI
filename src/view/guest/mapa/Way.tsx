/** How to get there. Minutes only where they can be counted honestly: on foot and by bike, from the distance. */
import { useQuery, minutesByBike, minutesOnFoot } from '../../api';
import type { LatLng } from '../../api/contract';
import { boot, open } from '../../feel/bridge';
import { Button, feel, Icon, SheetHead, type IconName } from '../../kit';
import { useFormat, useT } from '../../i18n/core';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { startGoing, type Mode } from './going';
import './mapa.css';

export const MODES: readonly (readonly [Mode, IconName])[] = [['walk', 'walk'], ['bike', 'bike'], ['car', 'car'], ['tram', 'bus']];
const GOOGLE: Record<Mode, string> = { walk: 'walking', car: 'driving', bike: 'bicycling', tram: 'transit' };

/** The maps of the phone, with this way of going chosen. */
export function openWay({ lat, lng }: LatLng, mode: Mode): void {
  feel('zatrzask');
  if (mode === 'walk') return void open.maps(lat, lng);
  const point = `${lat.toFixed(6)},${lng.toFixed(6)}`;
  // The maps of the iPhone have no sign for a bike in a link.
  const apple = boot.platform === 'ios' && mode !== 'bike';
  void open.url(apple ? `https://maps.apple.com/?daddr=${point}&dirflg=${mode === 'car' ? 'd' : 'r'}` : `https://www.google.com/maps/dir/?api=1&destination=${point}&travelmode=${GOOGLE[mode]}`);
}

export default function Way({ params: { lat, lng, name, distanceM }, close }: SheetProps<'way'>) {
  const t = useT(copy);
  const f = useFormat();
  const kind = useQuery('venues.pins').data?.find((pin) => pin.lat === lat && pin.lng === lng)?.kind;
  const minutes: Partial<Record<Mode, number>> = distanceM === null ? {} : { walk: minutesOnFoot(distanceM), bike: minutesByBike(distanceM) };
  return (
    <div data-kind={kind}>
      <SheetHead title={t('way')} sub={distanceM === null ? name : `${name} · ${t('leftLine', { distance: f.distance(distanceM) })}`} />
      <div className="way">
        {MODES.map(([mode, icon]) => (
          <button key={mode} type="button" data-press="" aria-label={t('wayBy', { mode: t(mode) })} onPointerDown={() => feel('ugiecie')} onClick={() => (close(), openWay({ lat, lng }, mode))}>
            <Icon name={icon} size={28} weight={1.9} /><b>{t(mode)}</b>
            {minutes[mode] ? <small>{t('aboutMin', { count: minutes[mode] })}</small> : null}
          </button>
        ))}
      </div>
      <p className="way-note">{t(distanceM === null ? 'wayNote' : 'minutesNote')}</p>
      <Button look="quiet" icon="route" onPress={() => (feel('klocek'), close(), startGoing({ lat, lng, name, mode: 'walk' }))}>{t('showWay')}</Button>
      <Button look="quiet" onPress={() => close()}>{t('cancel')}</Button>
    </div>
  );
}
