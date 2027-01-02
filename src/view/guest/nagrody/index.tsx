import { defineFeature } from '../../shell/routes';

export default defineFeature({ routes: { 'guest.visits': () => import('./Visits') } });
