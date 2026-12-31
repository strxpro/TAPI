/**
 * Where the guest has walked, kept on this phone alone: it is never sent anywhere. Only real positions are joined. After a break, a jump
 * or a bus nobody knows the way between two points, so a new line begins.
 */
import type { DateKey, Iso, LatLng } from '../api/contract';
import { dateKey } from '../i18n/core';
import { distanceM } from './geo';

export type Trail = readonly (readonly LatLng[])[];
export interface Footstep extends LatLng {
  accuracyM: number;
}

/** A worse position than this says nothing about the street. */
const SURE_M = 35;
/** Closer than this is standing, not walking. */
const STEP_M = 14;
/** Further than this, or later, or faster: not a walk that we have seen. */
const JUMP_M = 180;
const GAP_MS = 90_000;
const FAST_M_S = 4;
/** About 40 km of steps, 25 kB. */
const MOST = 2_800;

/** The path with one position more; the same one when it says nothing new. `idleMs`: since the last position that was taken. */
export function walk(trail: Trail, { lat, lng, accuracyM }: Footstep, idleMs: number): Trail {
  if (accuracyM > SURE_M) return trail;
  const here = { lat, lng };
  const line = trail.at(-1);
  const last = line?.at(-1);
  if (!line || !last) return [[here]];
  const far = distanceM(last, here);
  if (far < STEP_M) return trail;
  const seen = far < JUMP_M && idleMs < GAP_MS && far / Math.max(1, idleMs / 1000) < FAST_M_S;
  // A line of one point was no walk.
  const next: Trail = seen ? [...trail.slice(0, -1), [...line, here]] : [...trail.slice(0, line.length > 1 ? undefined : -1), [here]];
  let extra = next.reduce((sum, { length }) => sum + length, 0) - MOST;
  return extra <= 0 ? next : next.flatMap((old) => {
    const cut = Math.min(old.length, Math.max(0, extra));
    extra -= cut;
    return old.length - cut > 0 ? [old.slice(cut)] : [];
  });
}

/** A night out belongs to the evening it began in: for us a day ends at four in the morning. */
const NIGHT_MS = 4 * 3_600_000;
export const dayOf = (at: Iso | number): DateKey => dateKey(new Date(at).getTime() - NIGHT_MS);

/** Whole numbers, each written as the way from the one before: a step takes about eight letters. */
export const pack = (trail: Trail): string =>
  trail.map((line) => {
    let [a, b] = [0, 0];
    return line.map(({ lat, lng }) => {
      const [y, x] = [Math.round(lat * 1e5), Math.round(lng * 1e5)];
      const step = `${(y - a).toString(36)},${(x - b).toString(36)}`;
      [a, b] = [y, x];
      return step;
    }).join(' ');
  }).join('|');
export function unpack(text: string): Trail {
  if (!text) return [];
  return text.split('|').flatMap((line) => {
    let [a, b] = [0, 0];
    const points: LatLng[] = [];
    for (const step of line.split(' ')) {
      const [y, x] = step.split(',').map((n) => parseInt(n, 36));
      if (!Number.isFinite(y) || !Number.isFinite(x)) return [];
      [a, b] = [a + y!, b + x!];
      points.push({ lat: a / 1e5, lng: b / 1e5 });
    }
    return [points];
  });
}
