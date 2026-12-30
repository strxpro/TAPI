import { signOut } from '../../api';
import { notify, storage } from '../../feel/bridge';
import { router } from '../../shell/app';
import { COLLECTIONS } from '../ja/collections';

/** Leaves nothing of this person on the phone, also without a connection. */
export async function leave(): Promise<void> {
  notify.cancelAll();
  notify.clear();
  notify.badge(0);
  for (const key of storage.keys()) if (key.startsWith(COLLECTIONS)) void storage.set(key, null).catch(() => {});
  await signOut();
  router.select('guest.me');
}
