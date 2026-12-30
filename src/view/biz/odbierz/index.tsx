import { defineFeature } from '../../shell/routes';

export default defineFeature({ routes: { 'biz.redeem': () => import('./Redeem') } });
