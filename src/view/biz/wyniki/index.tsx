import { defineFeature } from '../../shell/routes';

export default defineFeature({
  routes: { 'biz.results': () => import('./Results') },
});
