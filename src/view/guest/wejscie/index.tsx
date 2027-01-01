import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    /** „Skąd o nas wiesz?”: one question, asked from the Profile. */
    heard: { params: Record<never, never>; result: void };
  }
}

export default defineFeature({
  sheets: {
    'sign-in': () => import('./SignIn'),
    terms: () => import('./Terms'),
    heard: () => import('../rejestracja/Skad'),
  },
});
