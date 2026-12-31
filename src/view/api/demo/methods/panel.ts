/** The two sides a guest never sees. They are read with the first question a panel asks (`openPanel` in ../registry.ts). */
import type { Handlers } from '../context';
import { admin } from './admin';
import { biz } from './biz';

export const panel: readonly Handlers[] = [biz, admin];
