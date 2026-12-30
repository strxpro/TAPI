import { defineFeature } from '../../shell/routes';

export default defineFeature({
  sheets: {
    'sign-in': () => import('./SignIn'),
    terms: () => import('./Terms'),
  },
});
