/**
 * Photographs that do not travel inside the app: the gallery and the dishes of the places on our list. They lie in `assets/foto/<town>/`,
 * tools/preview.mjs puts them on the page at `/foto/`, and this is the only place that knows the address. When the page moves, change it here.
 * A picture replaced by another one gets a new name: phones keep the old address for a month.
 */
export const FOTO = 'https://tapi-pokaz.vercel.app/foto/';

const PREFIX = 'foto/';
export const isFoto = (ref: string): boolean => ref.startsWith(PREFIX);
export const fotoUrl = (ref: string): string | null => (isFoto(ref) ? FOTO + ref.slice(PREFIX.length) : null);
