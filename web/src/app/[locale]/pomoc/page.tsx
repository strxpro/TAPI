import type { Metadata } from 'next';
import { COUPON, TAP } from '@tapi/config/business';
import { pages } from '@/copy/pages';
import { fill, localePath } from '@/lib/i18n';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LocaleParams } from '@/lib/page';
import { Word } from '@/components/Word';
import s from '@/styles/site.module.css';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  return pageMeta({ locale, path: '/pomoc', ...pages[locale].help.meta });
}

export default async function Help({ params }: LocaleParams) {
  const locale = await localeOf(params);
  const t = pages[locale].help;
  const numbers = { hours: TAP.againAfterHours, max: TAP.maxPerDay, minutes: COUPON.minutes };
  return (
    <div className={s.page}>
      <h1 className={s.pageTitle}><Word ratio={2.4} wide={2.8}>{t.title}</Word></h1>
      <div>
        {t.items.map((item) => (
          <details key={item.q} className={s.faq} data-tone="block"><summary>{item.q}</summary><p>{fill(item.a, numbers)}</p></details>
        ))}
      </div>
      <p className={s.foot}>{t.more} <a href={localePath(locale, '/kontakt')}>{t.contact}</a></p>
    </div>
  );
}
