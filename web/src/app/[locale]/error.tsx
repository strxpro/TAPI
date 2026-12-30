'use client';

import { common } from '@/copy/common';
import { isLocale } from '@/lib/i18n';
import s from '@/styles/site.module.css';
import { useParams } from 'next/navigation';

export default function Failed() {
  const { locale } = useParams<{ locale: string }>();
  const t = common[isLocale(locale) ? locale : 'pl'].error;
  return (
    <div className={s.page}>
      <div className={s.front}>
        <h1>{t.title}</h1>
        <div className={s.frontLow}>
          <p className={s.lead}>{t.body}</p>
          <p className={s.row}><button className={s.button} type="button" onClick={() => location.reload()}>{t.retry}</button></p>
        </div>
      </div>
    </div>
  );
}
