import { defineFeature } from '../../shell/routes';

export default defineFeature({ routes: { 'admin.audit': () => import('./Audit') } });
