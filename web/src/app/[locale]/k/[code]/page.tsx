import type { Metadata } from 'next';
import { Note } from '@/components/Note';
import { links as copy } from '@/copy/links';
import { openInApp } from '@/lib/appLink';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LinkParams } from '@/lib/page';
import s from '@/styles/site.module.css';

export async function generateMetadata({ params }: LinkParams<'code'>): Promise<Metadata> {
  return pageMeta({ locale: await localeOf(params), path: '/k', title: 'TAPI', hidden: true });
}

/** Somebody read a guest's coupon with an ordinary camera. Whether it is valid only the venue's staff may see. */
export default async function CouponPage({ params }: LinkParams<'code'>) {
  const locale = await localeOf(params);
  const t = copy[locale];
  return <Note {...t.claim} thing="tort" hue={92}><a className={s.button} href={await openInApp('claim', (await params).code, locale)}>{t.open}</a></Note>;
}
