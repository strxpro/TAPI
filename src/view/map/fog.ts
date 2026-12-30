/** What the guest has uncovered: the honest number and the holes to cut. */
import type { Fog, LatLng } from '../api/contract';
import { FOG, fogCell } from '../config/business';
import { distanceM } from './geo';

export interface FogProgress {
  done: number;
  total: number;
  /** 0–1. */
  ratio: number;
  /** Whole percent, rounded down: 100 appears only when every cell is uncovered. */
  percent: number;
}

/** Share of the cells that hold a public venue, counted the way the contract counts it. */
export function fogProgress(fog: Pick<Fog, 'cells' | 'total'>): FogProgress {
  const total = Math.max(0, fog.total);
  const done = Math.min(new Set(fog.cells).size, total);
  const ratio = total ? done / total : 0;
  // The nudge undoes binary dust: 0.29 * 100 is 28.999…
  return { done, total, ratio, percent: Math.floor(ratio * 100 + 1e-9) };
}

const CELL = /^(-?\d+)_(-?\d+)$/;

/** The middle of a cell, `null` for something that is not a cell. */
export function cellCentre(cell: string): LatLng | null {
  const match = CELL.exec(cell);
  if (!match) return null;
  return {
    lat: ((Number(match[1]) + 0.5) * FOG.latStep) / 1e6,
    lng: ((Number(match[2]) + 0.5) * FOG.lngStep) / 1e6,
  };
}

/**
 * Where to clear: around every visited place, and in the middle of cells that are uncovered
 * though their place is gone (a closed venue does not take the discovery back).
 */
export function fogHoles(fog: Pick<Fog, 'cells' | 'places'> | null): LatLng[] {
  if (!fog) return [];
  const holes = fog.places.map(({ lat, lng }) => ({ lat, lng }));
  const covered = new Set(holes.map((h) => fogCell(h.lat, h.lng)));
  for (const cell of fog.cells) {
    if (covered.has(cell)) continue;
    const centre = cellCentre(cell);
    if (centre) holes.push(centre);
  }
  return holes;
}

/** The same place, give or take a rounding of coordinates. */
export const samePlace = (a: LatLng, b: LatLng): boolean => distanceM(a, b) < 5;
