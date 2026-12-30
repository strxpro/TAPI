import 'server-only';
import type { Metadata } from 'next';
import type { Locale } from '@tapi/api/contract';
import { indexable, siteUrl, stores } from './env';
import { LOCALES, localePath } from './i18n';

const OG_LOCALE: Record<Locale, string> = { pl: 'pl_PL', en: 'en_GB', it: 'it_IT' };

export const languages = (path: string): Record<string, string> => ({
  ...Object.fromEntries(LOCALES.map((locale) => [locale, `${siteUrl}${localePath(locale, path)}`])),
  'x-default': `${siteUrl}${localePath('pl', path)}`,
});

interface PageMeta {
  locale: Locale;
  /** Without the language: "/pobierz". */
  path: string;
  title: string;
  description?: string;
  /** Pages behind a code, samples, empty answers. */
  hidden?: boolean;
  /** Which picture of `/og/…` stands in the link preview. */
  og?: string;
}

export function pageMeta({ locale, path, title, description, hidden = false, og = 'strona/tapi' }: PageMeta): Metadata {
  const url = `${siteUrl}${localePath(locale, path)}`;
  const image = { url: `${siteUrl}/og/${og}?l=${locale}`, width: 1200, height: 630, alt: title };
  const open = indexable && !hidden;
  return {
    metadataBase: new URL(siteUrl),
    title: title.includes('TAPI') ? title : `${title} · TAPI`,
    description,
    alternates: hidden ? undefined : { canonical: url, languages: languages(path) },
    robots: open ? { index: true, follow: true, 'max-image-preview': 'large' } : { index: false, follow: false },
    openGraph: { type: 'website', siteName: 'TAPI', locale: OG_LOCALE[locale], url, title, description, images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image.url] },
    // Safari shows its own quiet strip on top: „Otwórz w aplikacji”.
    ...(stores.appStoreId ? { itunes: { appId: stores.appStoreId, appArgument: url } } : {}),
    formatDetection: { telephone: false, address: false, email: false },
  };
}
