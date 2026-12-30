'use client';

import { common } from '@/copy/common';
import { isLocale } from '@/lib/i18n';
import s from '@/styles/site.module.css';
import { useParams } from 'next/navigation';

export default function Failed() {
  const { locale } = useParams<{ locale: string }>();
  const t = common[isLocale(locale) ? locale : 'pl'].error;
  // Plain type here: measuring the letters would ride along in the script of every page.
  return (
    <div className={s.page}>
      <div className={s.front} data-tone="open">
        <h1 className={s.plainTitle}>{t.title}</h1>
        <div className={s.frontLow}>
          <p className={s.lead}>{t.body}</p>
          <p className={s.row}><button className={s.button} type="button" onClick={() => location.reload()}>{t.retry}</button></p>
        </div>
      </div>
    </div>
  );
}
