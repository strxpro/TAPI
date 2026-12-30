import { defineFeature } from '../../shell/routes';

export default defineFeature({ routes: { 'biz.reviews': () => import('./Reviews') } });
