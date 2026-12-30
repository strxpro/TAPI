/** The demo of this phone: `startApi({ demo: () => import('./api/demo').then(({ createDemo }) => createDemo()) })`. */
import { storage } from '../../feel/bridge';
import { createEngine, type DemoApi, type DemoOptions } from './engine';

export { faults, type Fault } from './faults';
export type { DemoApi } from './engine';

export const createDemo = (options: Partial<DemoOptions> = {}): Promise<DemoApi> => createEngine({ storage, ...options });
