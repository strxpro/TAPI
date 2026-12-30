import { defineFeature } from '../../shell/routes';

export default defineFeature({ routes: { 'biz.menu': () => import('./Menu') } });
