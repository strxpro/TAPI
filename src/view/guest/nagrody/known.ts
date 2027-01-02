/** The reward whose card was touched: its screen has the picture, the name and the price before the server answers. */
import type { Id, Offer } from '../../api/contract';

let last: Offer | null = null;
export const remember = (offer: Offer): void => void (last = offer);
export const known = (id: Id): Offer | null => (last?.id === id ? last : null);
