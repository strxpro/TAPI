/**
 * The map of the city. This file is small; MapLibre and its worker (about 1.5 MB) wake up with
 * the first <CityMap>, or earlier when somebody calls `preloadMap()`.
 */
import { lazy, Suspense } from 'react';
import { groundUnder, GUEST_DARK, GUEST_LIGHT, VEIL } from './colors';
import type { CityMapProps } from './types';

const load = () => import('./CityMap');
const Loaded = lazy(load);

/** Call it when the app is idle, so the tab „Mapa” opens at once. */
export const preloadMap = (): void => void load();

export function CityMap(props: CityMapProps) {
  const ground = groundUnder(props.colors ?? (props.theme === 'dark' ? GUEST_DARK : GUEST_LIGHT), props.fog === undefined ? null : props.fogOpacity ?? VEIL[props.theme ?? 'light']);
  return (
    <Suspense fallback={<div className={props.className} style={{ background: ground, ...props.style }} aria-busy="true" />}>
      <Loaded {...props} />
    </Suspense>
  );
}

export { GUEST_DARK, GUEST_LIGHT, type MapColors } from './colors';
export { cellCentre, fogProgress, type FogProgress } from './fog';
export { distanceM, formatDistance, lengthM } from './geo';
export { holdGl, useOnScreen, type GlUser } from './gl';
export { KRAKOW } from './krakow';
export type { LabelFont } from './style';
export type * from './types';
