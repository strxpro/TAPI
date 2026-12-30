import { defineFeature } from '../../shell/routes';

export default defineFeature({
  routes: {
    'guest.city': () => import('./City'),
    'guest.event': () => import('./Event'),
    'guest.stories': () => import('./Stories'),
  },
});
