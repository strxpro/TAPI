import type { Metadata } from 'next';
import { getLegalDoc } from '@tapi/legal';
import { LegalPage } from '@/components/LegalPage';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LocaleParams } from '@/lib/page';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const { title, short } = getLegalDoc('biz', locale);
  return pageMeta({ locale, path: '/umowa-dla-lokali', title, description: short[0] });
}

export default async function Page({ params }: LocaleParams) {
  return <LegalPage id="biz" locale={await localeOf(params)} />;
}
