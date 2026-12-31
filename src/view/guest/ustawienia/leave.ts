import { signOut } from '../../api';
import { notify, storage } from '../../feel/bridge';
import { router } from '../../shell/app';
import { forget } from '../rejestracja/pamiec';

/** Collections that have not reached the account yet, see api/moveCollections.ts. */
const LISTS = 'ja.collections.';
export const listsHere = (): boolean => storage.keys().some((key) => key.startsWith(LISTS));

/** Leaves nothing of this person on the phone, also without a connection. */
export async function leave(): Promise<void> {
  notify.cancelAll();
  notify.clear();
  notify.badge(0);
  for (const key of storage.keys()) if (key.startsWith(LISTS)) void storage.set(key, null).catch(() => {});
  // And the answers of a registration that was never finished.
  forget();
  await signOut();
  router.select('guest.me');
}
