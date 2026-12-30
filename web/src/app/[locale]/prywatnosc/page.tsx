import type { Metadata } from 'next';
import { getLegalDoc } from '@tapi/legal';
import { LegalPage } from '@/components/LegalPage';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LocaleParams } from '@/lib/page';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const { title, short } = getLegalDoc('privacy', locale);
  return pageMeta({ locale, path: '/prywatnosc', title, description: short[0] });
}

export default async function Page({ params }: LocaleParams) {
  return <LegalPage id="privacy" locale={await localeOf(params)} />;
}
