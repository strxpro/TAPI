/** Whom the new year has been wished already. */
import { storage } from '../../../feel/bridge';
import { yearOf } from './calendar';

/** The last year this phone has been wished. Once for both days together. */
const WISHED = 'tapi.newyear';

export const toWish = (now: Date): number | null => {
  const year = yearOf(now);
  return year && Number(storage.get(WISHED) ?? 0) < year ? year : null;
};
export const wished = (year: number): void => void storage.set(WISHED, String(year)).catch(() => {});
