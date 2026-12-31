/**
 * The switch for tests: makes one method slow or broken.
 *
 *   faults.set('venues.list', { delayMs: 3000 });
 *   faults.set('bookings.create', { code: 'offline', times: 1 });
 *
 * From Playwright, before or after the start: `page.evaluate(() => { globalThis.__tapiFaults = { 'venues.list': { code: 'offline' } } })`.
 */
import { ApiError, type ErrorCode, type ErrorDetails, type MethodName } from '../contract';

export type FaultPoint = MethodName | 'auth.sendCode' | 'auth.verifyCode' | 'auth.provider' | 'media.upload' | '*';
export interface Fault {
  delayMs?: number;
  /** Refuses with this code instead of answering. */
  code?: ErrorCode;
  details?: ErrorDetails[ErrorCode];
  /** How many calls it concerns; left out = until cleared. */
  times?: number;
}
type Faults = Partial<Record<FaultPoint, Fault>>;
const home = globalThis as typeof globalThis & { __tapiFaults?: Faults; __tapiSample?: boolean };
/** Tests need the history without the way through the „Pokaz” sheet: the first account on the phone gets it, whatever its address. */
export const firstIsSample = (): boolean => home.__tapiSample === true;

export const faults = {
  set(point: FaultPoint, fault: Fault): void {
    home.__tapiFaults = { ...home.__tapiFaults, [point]: fault };
  },
  clear(): void {
    delete home.__tapiFaults;
  },
};

export async function faultFor(point: FaultPoint): Promise<void> {
  const all = home.__tapiFaults;
  const fault = all?.[point] ?? all?.['*'];
  if (!fault) return;
  if (fault.times !== undefined) {
    if (fault.times <= 0) return;
    fault.times -= 1;
  }
  if (fault.delayMs) await new Promise((resolve) => setTimeout(resolve, fault.delayMs));
  if (fault.code) throw new ApiError(fault.code, (fault.details ?? {}) as ErrorDetails[ErrorCode]);
}
