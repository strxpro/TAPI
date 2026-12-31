/** How to get there. Minutes only where they can be counted honestly: on foot and by bike, from the distance. */
import { minutesByBike, minutesOnFoot, useQuery, useTown } from '../../api';
import type { LatLng } from '../../api/contract';
import { TOWN } from '../../config/business';
import { boot, open } from '../../feel/bridge';
import { Button, feel, Icon, SheetHead, type IconName } from '../../kit';
import { useFormat, useT } from '../../i18n/core';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { copy } from './copy';
import { inTown } from './places';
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
  const { town } = useTown();
  const pin = useQuery('venues.pins', { town: town.id }).data?.find((one) => one.lat === lat && one.lng === lng);
  const minutes: Partial<Record<Mode, number>> = distanceM === null ? {} : { walk: minutesOnFoot(distanceM), bike: minutesByBike(distanceM) };
  // A small town has no trams.
  const nameOf = (mode: Mode) => t(mode === 'tram' && town.id !== TOWN.first ? 'bus' : mode);
  return (
    <div {...(pin && barwa(pin))}>
      <SheetHead title={t('way')} sub={distanceM === null ? name : `${name} · ${t('leftLine', { distance: f.distance(distanceM) })}`} />
      <div className="way">
        {MODES.map(([mode, icon]) => (
          <button key={mode} type="button" data-press="" aria-label={t('wayBy', { mode: nameOf(mode) })} onPointerDown={() => feel('ugiecie')} onClick={() => (close(), openWay({ lat, lng }, mode))}>
            <Icon name={icon} size={28} weight={1.9} /><b>{nameOf(mode)}</b>
            {minutes[mode] ? <small>{t('aboutMin', { count: minutes[mode] })}</small> : null}
          </button>
        ))}
      </div>
      <p className="way-note">{t(distanceM === null ? 'wayNote' : 'minutesNote')}</p>
      {/* Our map shows the chosen town; a place of another one is only in the maps of the phone. */}
      {inTown({ lat, lng }, town) ? <Button look="soft" icon="route" onPress={() => (feel('klocek'), close(), startGoing({ lat, lng, name, mode: 'walk' }))}>{t('showWay')}</Button> : null}
      <Button look="quiet" onPress={() => close()}>{t('cancel')}</Button>
    </div>
  );
}
