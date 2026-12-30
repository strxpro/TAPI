import type { Metadata } from 'next';
import { COUPON, TAP } from '@tapi/config/business';
import { pages } from '@/copy/pages';
import { fill, localePath } from '@/lib/i18n';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LocaleParams } from '@/lib/page';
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
    <div className={`${s.section} ${s.prose}`}>
      <h1>{t.title}</h1>
      <div>
        {t.items.map((item) => (
          <details key={item.q} className={s.faq}><summary>{item.q}</summary><p>{fill(item.a, numbers)}</p></details>
        ))}
      </div>
      <p>{t.more} <a href={localePath(locale, '/kontakt')}>{t.contact}</a></p>
    </div>
  );
}
