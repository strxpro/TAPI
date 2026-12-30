import type { Locale } from '@tapi/api/contract';

export const LOCALES = ['pl', 'en', 'it'] as const satisfies readonly Locale[];
export const isLocale = (value: string): value is Locale => (LOCALES as readonly string[]).includes(value);

/** Polish has no prefix: "/pobierz", "/en/pobierz". The printed links (/v/…, /s/…) work the same way. */
export const localePath = (locale: Locale, path: string): string =>
  locale === 'pl' ? path : path === '/' ? `/${locale}` : `/${locale}${path}`;

/** `fill('do {time}', { time })` */
export const fill = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (whole, name: string) => (name in values ? String(values[name]) : whole));

/** Best supported language of an Accept-Language header. `null` = the header says nothing. */
export function preferredLocale(header: string | null): Locale | null {
  if (!header) return null;
  const wanted = header
    .split(',')
    .map((part, order) => {
      const [tag = '', ...params] = part.trim().toLowerCase().split(';');
      const q = Number(params.find((p) => p.trim().startsWith('q='))?.trim().slice(2) ?? 1);
      return { tag, q: Number.isFinite(q) ? q : 0, order };
    })
    .filter(({ tag, q }) => tag && tag !== '*' && q > 0)
    .sort((a, b) => b.q - a.q || a.order - b.order)
    .map(({ tag }) => tag.split('-')[0] ?? '');
  if (!wanted.length) return null;
  // A guest from Norway reads English, not Polish.
  return wanted.find(isLocale) ?? 'en';
}
