import { defineFeature } from '../../shell/routes';
import type { Quick } from '../rejestracja/asked';

declare module '../../shell/sheets' {
  interface SheetMap {
    /** What may be left after making an account: where one knows us from, with whom one goes out, where one lives. One after another, from the card in „Profil”. */
    heard: { params: { /** Only this one, also when it has been answered. */ ask?: Quick }; result: void };
  }
}

export default defineFeature({
  sheets: {
    'sign-in': () => import('./SignIn'),
    terms: () => import('./Terms'),
    heard: () => import('../rejestracja/Skad'),
  },
});
