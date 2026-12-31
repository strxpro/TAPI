import { defineFeature } from '../../shell/routes';

export default defineFeature({ routes: { 'biz.letters': () => import('./Letters') } });
