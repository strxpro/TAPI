/** For unit tests: a demo with its own memory and a clock that can be moved. */
import { TERMS } from '../../config/business';
import { isApiError, type ErrorCode, type ErrorDetails, type Id } from '../contract';
import { createEngine, type DemoApi } from './engine';
import { instant } from './time';

export interface Bench {
  api: DemoApi;
  storage: Map<string, string>;
  now(): number;
  set(date: string, time: string): void;
  pass(ms: number): void;
  /** Signs in and accepts the terms. The first one owns sample venues and is the admin. */
  enter(name: string): Promise<Id>;
  /** The same phone after a restart. */
  restart(): Promise<void>;
}

/** The first bytes of a real file, which is what says whether it is a recording. */
export const M4A = new Blob([Uint8Array.from([0, 0, 0, 28, ...new TextEncoder().encode('ftypM4A '), 0, 0, 0, 0])], { type: 'audio/mp4' });
export const WEBM = new Blob([Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3])], { type: 'audio/webm;codecs=opus' });

/** Friday, a quarter past eight in the evening: almost everything is open. */
export async function bench(date = '2027-03-05', time = '20:15'): Promise<Bench> {
  (globalThis as { __tapiSample?: boolean }).__tapiSample = true;
  let now = instant(date, time);
  const storage = new Map<string, string>();
  const open = () => createEngine({
    now: () => now,
    storage: { get: (key) => storage.get(key) ?? null, set: (key, value) => void (value === null ? storage.delete(key) : storage.set(key, value)) },
    shrink: async (_, purpose) => ({ dataUrl: `data:image/${purpose === 'cut' ? 'webp' : 'jpeg'};base64,AAAA`, width: 800, height: 1_000, color: '#445566' }),
  });
  const self: Bench = {
    api: await open(),
    storage,
    now: () => now,
    set: (day, hour) => void (now = instant(day, hour)),
    pass: (ms) => void (now += ms),
    async enter(name) {
      const email = `${name.toLowerCase()}@example.com`;
      await self.api.auth.signOut();
      const { shownCode } = await self.api.auth.sendCode(email, 'pl');
      const { personId } = await self.api.auth.verifyCode(email, shownCode ?? '');
      const { me } = await self.api.call('session.get');
      if (!me?.termsAccepted) await self.api.call('profile.acceptTerms', { version: TERMS.guest, name, age16: true, offersConsent: false, locale: 'pl' });
      return personId;
    },
    async restart() {
      self.api = await open();
    },
  };
  return self;
}

/** The details of the refusal; fails when the call worked or was refused with another code. */
export async function refusal<C extends ErrorCode>(call: Promise<unknown>, code: C): Promise<ErrorDetails[C]> {
  const outcome = await call.then((value) => ({ value }), (error: unknown) => ({ error }));
  if ('error' in outcome && isApiError(outcome.error, code)) return outcome.error.details;
  throw new Error(`expected ${code}, got ${'error' in outcome ? `${String(outcome.error)} ${JSON.stringify((outcome.error as { details?: unknown }).details)}` : JSON.stringify(outcome.value).slice(0, 200)}`);
}
