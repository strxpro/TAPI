/**
 * Points are for touching a stand, not for a screen that the phone brings back after a night in the background.
 * This module wakes up before the first link is opened, so every place it finds in the router was restored.
 */
import { router } from '../../shell/app';

const restored = new Set(Object.values(router.nav.stacks).flat().map((entry) => entry.key));

export const isRestored = (entryKey: string): boolean => restored.has(entryKey);
