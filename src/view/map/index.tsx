/**
 * The map of the town. What a screen gets at once is the map kept in the app (still.ts, a pack of 15–75 kB for a town);
 * MapLibre and its worker (about 1 MB) wake up behind it, or earlier when somebody calls `preloadMap()`.
 */
import { loadEngine } from './CityMap';

/** Call it when the app is idle, so that the live map comes out sooner. */
export const preloadMap = (): void => void loadEngine().catch(() => {});

export { cityOf, KRAKOW, type TownAt } from './cities';
export { CityMap } from './CityMap';
export { GUEST_DARK, GUEST_LIGHT, hourAt, HOURS, type Hour, type MapColors } from './colors';
export { cellCentre, fogProgress, type FogProgress } from './fog';
export { distanceM, formatDistance, lengthM } from './geo';
export { holdGl, useOnScreen, type GlUser } from './gl';
export { hasMini, preloadMini } from './minis';
export { MapPiece, type MapPieceProps, type PieceGrip, type PieceHandle, type PieceStage } from './Piece';
export type { LabelFont } from './style';
export type { Footstep, Trail } from './trail';
export type * from './types';
export { useTrail } from './useTrail';
