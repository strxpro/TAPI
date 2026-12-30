import { preloadMap } from '../../map';
import { defineFeature } from '../../shell/routes';

// The map is the heaviest thing in the app. It wakes up once the first screen has long been standing.
setTimeout(() => (typeof requestIdleCallback === 'function' ? requestIdleCallback(preloadMap, { timeout: 4000 }) : preloadMap()), 3500);

export default defineFeature({ routes: { 'guest.map': () => import('./Map') } });
