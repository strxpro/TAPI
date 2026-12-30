import type { ReactNode } from 'react';
import type { Metadata, Viewport } from 'next';
import { Site } from '@/components/Site';
import { home } from '@/copy/home';
import { pageMeta } from '@/lib/meta';
import { localeOf } from '@/lib/page';
import '@/styles/base.css';

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', colorScheme: 'light dark' };

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await localeOf(params);
  // Pages say the rest themselves. Whatever forgets to, stays out of search engines.
  return pageMeta({ locale, path: '/', ...home[locale].meta, hidden: true });
}

export default async function Layout({ children, params }: Props & { children: ReactNode }) {
  const locale = await localeOf(params);
  return (
    <html lang={locale}>
      <body><Site locale={locale}>{children}</Site></body>
    </html>
  );
}
