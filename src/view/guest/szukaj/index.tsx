import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    /** "Filtruj i sortuj": the choices of `store.ts`, shared by the city and the search. */
    filters: { params: Record<never, never>; result: void };
    /** The magnifier of the business and of the panel of TAPI: searches the things of the world it is opened in. */
    here: { params: Record<never, never>; result: void };
  }
}

export default defineFeature({ sheets: { search: () => import('./Search'), filters: () => import('./Filters'), here: () => import('./Here') } });
