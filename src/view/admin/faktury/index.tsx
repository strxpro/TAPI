import { defineFeature } from '../../shell/routes';

declare module '../../shell/routes' {
  interface RouteParams {
    /** Transfers we wait for and paid periods that end. */
    'admin.invoices': Record<never, never>;
  }
}

export default defineFeature({ routes: { 'admin.invoices': () => import('./Invoices') } });
