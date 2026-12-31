/** What the invented places are known for, and which of them is new. */
import type { VenueTrait } from '../../contract';

export const KNOWN_FOR: Record<string, VenueTrait[]> = {
  zorzyk: ['specialty_coffee', 'own_bakery', 'laptops'],
  kromus: ['own_bakery', 'kids'],
  knotek: ['gluten_free', 'step_free'],
  siorb: ['plant_based', 'late_kitchen'],
  zarko: ['gluten_free', 'late_kitchen', 'kids'],
  galgan: ['plant_based', 'dogs', 'kids'],
  trzask: ['vinyl', 'second_hand'],
  wieloryb: ['board_games', 'second_hand', 'laptops'],
  mlask: ['plant_based', 'late_kitchen', 'alcohol_free'],
  hortensja: ['own_bakery', 'garden', 'dogs', 'kids'],
  lomot: ['alcohol_free', 'live_music'],
  ulep: ['handmade', 'kids'],
};
/** On the map only for so many days. The others for months. */
export const OPENED: Partial<Record<string, number>> = { trzask: 29 };
