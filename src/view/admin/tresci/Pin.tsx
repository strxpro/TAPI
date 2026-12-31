import { useState } from 'react';
import { useTown } from '../../api';
import { COUNTRIES } from '../../config/business';
import type { LatLng } from '../../api/contract';
import { useLocale, useT } from '../../i18n/core';
import { open } from '../../feel/bridge';
import { look } from '../../theme';
import { Button, feel, SheetHead } from '../../kit';
import { CityMap } from '../../map';
import type { SheetProps } from '../../shell/sheets';
import { Note } from '../parts';
import { copy } from './copy';
import './tresci.css';

/** The same rule as in the engine: any country we work in, not one town. */
const inside = ({ lat, lng }: LatLng) => Object.values(COUNTRIES).some(({ bounds: [south, west, north, east] }) => lat >= south && lat <= north && lng >= west && lng <= east);

export default function Pin({ params: { at }, close }: SheetProps<'city-pin'>) {
  const t = useT(copy);
  const locale = useLocale();
  const { town } = useTown();
  const [now, setNow] = useState<LatLng>(at ?? { lat: town.lat, lng: town.lng });
  const good = inside(now);
  return (
    <div className="tr-form">
      <SheetHead title={t('pinTitle')} />
      {good ? null : <Note alert>{t('pinOutside')}</Note>}
      <div data-own-drag="" className="tr-map">
        <CityMap onLink={(url) => void open.url(url, true)} theme={look()} locale={locale} start={{ ...now, zoom: at ? 16 : 13 }} style={{ position: 'absolute', inset: 0 }}
          picker={{ onPick: (point) => { feel('dotyk'); setNow({ lat: Number(point.lat.toFixed(6)), lng: Number(point.lng.toFixed(6)) }); } }} />
      </div>
      <Button disabled={!good} onPress={() => close(now)}>{t('pinHere')}</Button>
    </div>
  );
}
