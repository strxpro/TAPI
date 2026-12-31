/**
 * Where „Oceny i zdjęcia w Google” leads. A link the venue gave itself wins; a real place from our list is looked for by its
 * name and address (Maps URLs: free, without a key). A place made up for the demo is not in Google, so there is nothing to open.
 */
import type { VenueDetail } from '../../api/contract';

type Place = Pick<VenueDetail, 'name' | 'address' | 'listed' | 'sample'> & { links?: Partial<VenueDetail['links']>; town?: { name: { pl: string } } | null };

export function googlePage({ name, address, town, links, listed, sample }: Place): string | null {
  if (links?.googleProfile) return links.googleProfile;
  if (!listed || sample) return null;
  const city = town?.name.pl ?? '';
  const query = [name, address, city && !address.includes(city) ? city : ''].filter(Boolean).join(', ');
  return `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query })}`;
}
