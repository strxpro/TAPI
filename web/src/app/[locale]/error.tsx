'use client';

import { common } from '@/copy/common';
import { isLocale } from '@/lib/i18n';
import { Note } from '@/components/Note';
import s from '@/styles/site.module.css';
import { useParams } from 'next/navigation';

export default function Failed() {
  const { locale } = useParams<{ locale: string }>();
  const t = common[isLocale(locale) ? locale : 'pl'].error;
  return <Note title={t.title} body={t.body}><button className={s.button} type="button" onClick={() => location.reload()}>{t.retry}</button></Note>;
}
