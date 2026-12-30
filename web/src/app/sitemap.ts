import type { MetadataRoute } from 'next';
import { data } from '@/lib/data';
import { indexable, siteUrl } from '@/lib/env';
import { LOCALES, localePath } from '@/lib/i18n';
import { languages } from '@/lib/meta';

export const dynamic = 'force-dynamic';

const PAGES = ['/', '/dla-lokali', '/pobierz', '/pomoc', '/kontakt', '/regulamin', '/prywatnosc', '/umowa-dla-lokali', '/usun-konto'];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!indexable) return [];
  const paths = [...PAGES];
  // Pins hold no address, the list does. 50 on a page, the contract allows a thousand public venues.
  let cursor: string | undefined;
  do {
    const page = await data.read('venues.list', { sort: 'new', limit: 50, ...(cursor ? { cursor } : {}) });
    paths.push(...page.items.map((venue) => `/v/${venue.slug}`));
    cursor = page.cursor ?? undefined;
  } while (cursor && paths.length < 1_100);
  const events = await data.read('events.list', { limit: 50 });
  paths.push(...events.items.map((event) => `/w/${encodeURIComponent(event.id)}`));
  return paths.flatMap((path) => LOCALES.map((locale) => ({ url: `${siteUrl}${localePath(locale, path)}`, alternates: { languages: languages(path) } })));
}
