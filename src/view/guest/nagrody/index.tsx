import { defineFeature } from '../../shell/routes';

export default defineFeature({ routes: { 'guest.points': () => import('./Points'), 'guest.visits': () => import('./Visits') } });
