import { useState } from 'react';
import { CITY } from '../../config/business';
import type { LatLng } from '../../api/contract';
import { useLocale, useT } from '../../i18n/core';
import { open } from '../../feel/bridge';
import { look } from '../../theme';
import { Button, feel, Text, Word } from '../../kit';
import { CityMap } from '../../map';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';

const [SOUTH, WEST, NORTH, EAST] = CITY.bounds;
const inside = ({ lat, lng }: LatLng) => lat >= SOUTH && lat <= NORTH && lng >= WEST && lng <= EAST;

export default function Pin({ params: { at }, close }: SheetProps<'city-pin'>) {
  const t = useT(copy);
  const locale = useLocale();
  const [now, setNow] = useState<LatLng>(at ?? CITY.center);
  const good = inside(now);
  return (
    <>
      <Word heading={2} height={62} style={{ margin: '6px 74px 4px 12px' }}>{t('pinHere')}</Word>
      {good ? null : <Text kind="small" style={{ padding: '0 12px 8px' }}>{t('pinOutside')}</Text>}
      <div data-own-drag="" style={{ position: 'relative', height: 'min(56vh, 460px)', borderRadius: 40, overflow: 'hidden' }}>
        <CityMap onLink={(url) => void open.url(url, true)} theme={look()} locale={locale} start={{ ...now, zoom: at ? 16 : 13 }} style={{ position: 'absolute', inset: 0 }}
          picker={{ onPick: (point) => { feel('dotyk'); setNow({ lat: Number(point.lat.toFixed(6)), lng: Number(point.lng.toFixed(6)) }); } }} />
      </div>
      <Button disabled={!good} onPress={() => close(now)}>{t('pinHere')}</Button>
    </>
  );
}
