import type { Metadata } from 'next';
import { CITY, LIMITS } from '@tapi/config/business';
import { DeleteForm } from '@/components/DeleteForm';
import { pages } from '@/copy/pages';
import { barwa } from '@/lib/barwa';
import { database } from '@/lib/env';
import { fill } from '@/lib/i18n';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LocaleParams } from '@/lib/page';
import { Lead } from '@/components/Note';
import s from '@/styles/site.module.css';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  return pageMeta({ locale, path: '/usun-konto', ...pages[locale].remove.meta });
}

export default async function RemoveAccount({ params }: LocaleParams) {
  const locale = await localeOf(params);
  const t = pages[locale].remove;
  return (
    <div className={s.page} {...barwa(303)}>
      <Lead title={t.title}><p className={s.lead}>{fill(t.lead, { days: LIMITS.deletionDays })}</p>
      {database ? <DeleteForm locale={locale} copy={t} timeZone={CITY.timezone} /> : <p>{t.unavailable}</p>}
      </Lead>
      <div className={s.grid}>
      {[t.gone, t.stays].map((part) => (
        <section key={part.title} className={s.block}>
          <h2>{part.title}</h2>
          <ul>{part.items.map((item) => <li key={item}>{item}</li>)}</ul>
        </section>
      ))}
      </div>
      <p className={s.foot}>{fill(t.owner, { days: LIMITS.deletionDays })}</p>
    </div>
  );
}
