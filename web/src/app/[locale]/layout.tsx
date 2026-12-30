import type { ReactNode } from 'react';
import type { Metadata, Viewport } from 'next';
import { Site } from '@/components/Site';
import { home } from '@/copy/home';
import { pageMeta } from '@/lib/meta';
import { fonts } from '@/lib/fonts';
import { localeOf } from '@/lib/page';
import '@/styles/base.css';
import { groundOf } from '@tapi/theme/tokens';

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', colorScheme: 'light dark', themeColor: [{ media: '(prefers-color-scheme: light)', color: groundOf('guest', 'light')[0] }, { media: '(prefers-color-scheme: dark)', color: groundOf('guest', 'dark')[0] }] };

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await localeOf(params);
  // Pages say the rest themselves. Whatever forgets to, stays out of search engines.
  return pageMeta({ locale, path: '/', ...home[locale].meta, hidden: true });
}

export default async function Layout({ children, params }: Props & { children: ReactNode }) {
  const locale = await localeOf(params);
  return (
    <html lang={locale} className={fonts}>
      <body><Site locale={locale}>{children}</Site></body>
    </html>
  );
}
