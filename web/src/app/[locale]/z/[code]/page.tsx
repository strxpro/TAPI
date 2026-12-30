import type { Metadata } from 'next';
import { InvitePage } from '@/components/InvitePage';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LinkParams } from '@/lib/page';

export async function generateMetadata({ params }: LinkParams<'code'>): Promise<Metadata> {
  // Whoever gets the link in a chat sees no names in its preview.
  return pageMeta({ locale: await localeOf(params), path: '/z', title: 'TAPI', hidden: true });
}

export default async function Page({ params }: LinkParams<'code'>) {
  return <InvitePage kind="friend" code={(await params).code} locale={await localeOf(params)} />;
}
