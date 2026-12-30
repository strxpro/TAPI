import type { Metadata } from 'next';
import { pages } from '@/copy/pages';
import { appUrl, inStores, stores } from '@/lib/env';
import { localePath } from '@/lib/i18n';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LocaleParams } from '@/lib/page';
import { Word } from '@/components/Word';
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
      <div className={`${s.stack} ${s.prose}`}>
        <h1><Word ratio={1.25} wide={1.7}>{t.soonTitle}</Word></h1>
        <p className={s.lead}>{t.soon}</p>
        <p className={s.row}>{appUrl && <a className={s.button} href={appUrl}>{t.preview}</a>}{places}</p>
      </div>
    );
  }
  return (
    <div className={`${s.stack} ${s.prose}`}>
      <h1><Word ratio={2.4} wide={2.8}>{t.title}</Word></h1>
      <p className={s.lead}>{t.lead}</p>
      <p className={s.row}>
        {stores.apple && <a className={s.button} href={stores.apple}>{t.apple}</a>}
        {stores.google && <a className={s.button} href={stores.google}>{t.google}</a>}
      </p>
      {!stores.apple && <p>{t.applePending}</p>}
      {!stores.google && <p>{t.googlePending}</p>}
      <p className={s.row}>{places}</p>
    </div>
  );
}
