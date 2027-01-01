import { storage } from '../../feel/bridge';

/** Somebody would rather not say where they heard of us: on this phone nobody asks again. */
const KEY = 'guest.heard.no';
export const maybeAsked = (): boolean => storage.get(KEY) === null;
export const asksNoMore = (): void => void storage.set(KEY, '1').catch(() => {});
