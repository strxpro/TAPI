import type { Metadata } from 'next';
import { BOOKING, COUPON, POINTS, TAP } from '@tapi/config/business';
import { pages } from '@/copy/pages';
import { barwa } from '@/lib/barwa';
import { fill, localePath } from '@/lib/i18n';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LocaleParams } from '@/lib/page';
import { Lead } from '@/components/Note';
import s from '@/styles/site.module.css';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  return pageMeta({ locale, path: '/pomoc', ...pages[locale].help.meta });
}

export default async function Help({ params }: LocaleParams) {
  const locale = await localeOf(params);
  const t = pages[locale].help;
  const numbers = { first: POINTS.visit + POINTS.firstVisit, visit: POINTS.visit, again: TAP.againAfterHours, coupon: COUPON.minutes, answer: BOOKING.answerHours };
  return (
    <div className={s.page} {...barwa(92)}>
      <Lead title={t.title} thing="kapelusz" />
      <div>
        {t.items.map((item) => (
          <details key={item.q} className={s.faq}><summary>{item.q}</summary><p>{fill(item.a, numbers)}</p></details>
        ))}
      </div>
      <p className={s.foot}>{t.more} <a href={localePath(locale, '/kontakt')}>{t.contact}</a></p>
    </div>
  );
}
