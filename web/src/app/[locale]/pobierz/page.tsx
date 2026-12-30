import type { Metadata } from 'next';
import { Discover, Phone } from '@/components/Phone';
import { pages } from '@/copy/pages';
import { data, orEmpty } from '@/lib/data';
import { appUrl, inStores, stores } from '@/lib/env';
import { fill, localePath } from '@/lib/i18n';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LocaleParams } from '@/lib/page';
import { Lead } from '@/components/Note';
import s from '@/styles/site.module.css';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  return pageMeta({ locale, path: '/pobierz', ...pages[locale].download.meta });
}

export default async function Download({ params }: LocaleParams) {
  const locale = await localeOf(params);
  const t = pages[locale].download;
  const [{ items }, { items: events }] = await Promise.all([
    orEmpty(data.read('venues.list', { limit: 12 }), { items: [], cursor: null }),
    orEmpty(data.read('events.list', { limit: 3 }), { items: [], cursor: null }),
  ]);
  const near = items.filter((place) => place.cover && place.open.open).slice(0, 3);
  const phone = near.length > 0 && <Phone className={s.beside}><Discover places={near} events={events} locale={locale} /></Phone>;
  const places = <a className={`${s.button} ${s.quiet}`} href={`${localePath(locale, '/')}#miejsca`}>{t.places}</a>;
  if (!inStores) {
    return (
      <div className={`${s.page} ${s.withPhone}`}>
        <Lead title={t.soonTitle}>
          <p className={s.lead}>{fill(t.soon, { preview: appUrl ? t.withPreview : t.withoutPreview })}</p>
          <p className={s.row}>{appUrl && <a className={s.button} href={appUrl}>{t.preview}</a>}{places}</p>
        </Lead>
        {phone}
      </div>
    );
  }
  return (
    <div className={`${s.page} ${s.withPhone}`}>
      <Lead title={t.title}>
      <p className={s.lead}>{t.lead}</p>
      <p className={s.row}>
        {stores.apple && <a className={s.button} href={stores.apple}>{t.apple}</a>}
        {stores.google && <a className={s.button} href={stores.google}>{t.google}</a>}
      </p>
      {!stores.apple && <p>{t.applePending}</p>}
      {!stores.google && <p>{t.googlePending}</p>}
      <p className={s.row}>{places}</p>
      </Lead>
      {phone}
    </div>
  );
}
