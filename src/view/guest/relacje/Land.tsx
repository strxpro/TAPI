/** The town under a story: the map kept in the app, still, with the door of the place where the pin of the story comes down. */
import { useState } from 'react';
import type { LatLng } from '../../api/contract';
import { useTown } from '../../api';
import { useLocale } from '../../i18n/core';
import { CityMap } from '../../map';
import { look } from '../../theme';

const CLOSE = 16;

export default function Land({ at, tip }: { at: LatLng; tip: number }) {
  const { town } = useTown();
  const locale = useLocale();
  const [theme] = useState(look);
  return <CityMap key={`${at.lat} ${at.lng}`} className="s-map" town={town} theme={theme} locale={locale} live={false} fixed start={{ ...at, zoom: CLOSE }} padding={{ top: 0, left: 0, right: 0, bottom: Math.max(0, innerHeight - 2 * tip) }} />;
}
