/** What people type when they look for food they can eat. Both the magnifier of the town and the rows under it read these. */
import type { DietTag } from './contract';

export const DIET_WORDS: Record<DietTag, string> = {
  vegetarian: 'wege vege wegetariańskie vegetarian vegetariano',
  vegan: 'wegańskie wege vege vegan vegano',
  gluten_free: 'bez glutenu bezglutenowe gluten free senza glutine',
  spicy: 'ostre pikantne spicy hot piccante',
};
