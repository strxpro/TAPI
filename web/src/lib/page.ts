import 'server-only';
import { notFound } from 'next/navigation';
import type { Locale } from '@tapi/api/contract';
import { isLocale } from './i18n';

export type LocaleParams = { params: Promise<{ locale: string }> };
export type LinkParams<Key extends string> = { params: Promise<{ locale: string } & Record<Key, string>> };

export async function localeOf(params: Promise<{ locale: string }>): Promise<Locale> {
  const { locale } = await params;
  return isLocale(locale) ? locale : notFound();
}
