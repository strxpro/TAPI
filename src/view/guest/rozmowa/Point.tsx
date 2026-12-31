/** One point on a still map: the one kept in the phone, without the live engine. */
import { useEffect, useMemo, useState } from 'react';
import type { LatLng, Person } from '../../api/contract';
import { useTown } from '../../api';
import { useLocale } from '../../i18n/core';
import { CityMap } from '../../map';
import { look, onTheme } from '../../theme';
import { Twarz } from './parts';

export default function Point({ at, who }: { at: LatLng; who: Person }) {
  const locale = useLocale();
  const { town } = useTown();
  const [theme, setTheme] = useState(look);
  useEffect(() => onTheme(() => setTheme(look())), []);
  const pins = useMemo(() => [{ id: 'here', label: who.name, lat: at.lat, lng: at.lng }], [at.lat, at.lng, who.name]);
  const start = useMemo(() => ({ lat: at.lat, lng: at.lng, zoom: 15.6 }), [at.lat, at.lng]);
  return <CityMap town={town} start={start} pins={pins} live={false} fixed theme={theme} locale={locale} renderPin={() => <Twarz who={who} size={40} rim />} pinAnchor="bottom" style={{ position: 'absolute', inset: 0 }} />;
}
