import { defineFeature } from '../../shell/routes';
import './fresh';

export default defineFeature({
  routes: { 'guest.tap': () => import('./Tap'), 'guest.stamp': () => import('./Stamp') },
  sheets: { 'type-code': () => import('./TypeCode') },
});
