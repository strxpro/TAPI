import type { Metadata } from 'next';
import { pages } from '@/copy/pages';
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
  const places = <a className={`${s.button} ${s.quiet}`} href={`${localePath(locale, '/')}#miejsca`}>{t.places}</a>;
  if (!inStores) {
    return (
      <div className={s.page}>
        <Lead title={t.soonTitle} tone="pink">
          <p className={s.lead}>{fill(t.soon, { preview: appUrl ? t.withPreview : t.withoutPreview })}</p>
          <p className={s.row}>{appUrl && <a className={s.button} href={appUrl}>{t.preview}</a>}{places}</p>
        </Lead>
      </div>
    );
  }
  return (
    <div className={s.page}>
      <Lead title={t.title} tone="pink">
      <p className={s.lead}>{t.lead}</p>
      <p className={s.row}>
        {stores.apple && <a className={s.button} href={stores.apple}>{t.apple}</a>}
        {stores.google && <a className={s.button} href={stores.google}>{t.google}</a>}
      </p>
      {!stores.apple && <p>{t.applePending}</p>}
      {!stores.google && <p>{t.googlePending}</p>}
      <p className={s.row}>{places}</p>
      </Lead>
    </div>
  );
}
