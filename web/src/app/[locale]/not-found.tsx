import { headers } from 'next/headers';
import { Note } from '@/components/Note';
import { common } from '@/copy/common';
import { isLocale, localePath } from '@/lib/i18n';
import s from '@/styles/site.module.css';

export default async function NotFound() {
  const wanted = (await headers()).get('x-tapi-locale') ?? '';
  const locale = isLocale(wanted) ? wanted : 'pl';
  const t = common[locale].notFound;
  return <Note title={t.title} body={t.body} thing="rower" hue={232}><a className={s.button} href={localePath(locale, '/')}>{t.back}</a></Note>;
}
