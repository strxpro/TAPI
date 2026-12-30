import { defineFeature } from '../../shell/routes';

export default defineFeature({ sheets: { search: () => import('./Search') } });
