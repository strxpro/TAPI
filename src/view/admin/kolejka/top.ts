/** Another screen of the panel asks for one matter to lie on top when the queue opens. */
import type { Id } from '../../api/contract';
import { router } from '../../shell/app';

let wanted: Id | null = null;
export const wantedMatter = (): Id | null => wanted;
export const gotMatter = (): void => void (wanted = null);
export function showMatter(itemId: Id): void {
  wanted = itemId;
  router.select('admin.queue');
}
