import { defineFeature } from '../../shell/routes';

export default defineFeature({
  routes: { 'biz.start': () => import('./Start') },
});
