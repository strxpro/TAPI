import type { Metadata } from 'next';
import { cleanCode, type ErrorCode, type Locale } from '@tapi/api/contract';
import { Note } from '@/components/Note';
import { Hours, Menu, Offers } from '@/components/VenueParts';
import { Word } from '@/components/Word';
import { common } from '@/copy/common';
import { venue as copy } from '@/copy/venue';
import { openInApp } from '@/lib/appLink';
import { attempt, data, menuOf, venueBy } from '@/lib/data';
import { webApp } from '@/lib/env';
import { openLabel, plural } from '@/lib/format';
import { fill, localePath } from '@/lib/i18n';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LinkParams } from '@/lib/page';
import s from '@/styles/site.module.css';
import v from '@/styles/venue.module.css';
import { toneFor } from '@tapi/theme/tokens';

export async function generateMetadata({ params }: LinkParams<'code'>): Promise<Metadata> {
  const locale = await localeOf(params);
  const { code } = await params;
  return pageMeta({ locale, path: `/s/${cleanCode(code)}`, title: copy[locale].stand.title, hidden: true });
}

function Refused({ code, locale }: { code: ErrorCode; locale: Locale }) {
  const t = copy[locale].stand;
  const words = code === 'not_found' ? t.unknown : code === 'not_allowed' ? t.off : code === 'limit' ? t.limit : t.failed;
  return <Note tone="sky" {...words}><a className={`${s.button} ${s.quiet}`} href={`${localePath(locale, '/')}#miejsca`}>{t.places}</a></Note>;
}

/**
 * Right after a phone without the app touched the stand: the menu and the offer first, the app afterwards.
 * Nothing here counts as a tap and no points are promised for what already happened.
 */
export default async function StandPage({ params }: LinkParams<'code'>) {
  const locale = await localeOf(params);
  const code = cleanCode((await params).code);
  const preview = await attempt(data.read('tap.preview', { code }));
  if (!preview.ok) return <Refused code={preview.code} locale={locale} />;
  const venue = await venueBy(preview.value.venue.slug);
  if (!venue) return <Refused code="not_allowed" locale={locale} />;
  const [menu, app] = await Promise.all([attempt(menuOf(venue)), openInApp('stand', code, locale)]);
  const t = copy[locale];
  const { points } = preview.value;
  const long = venue.name.length > 12;
  return (
    <div className={v.place}>
      <div className={v.front} data-tone={toneFor(venue.id)} style={{ viewTransitionName: `v-${venue.slug}` }}>
        <header className={v.head}>
          <p className={v.open}>{openLabel(venue.open, venue.timezone, locale, common[locale].open)}</p>
          <h1><Word ratio={long ? 2 : 2.8} wide={long ? 2.8 : 3.8}>{venue.name}</Word></h1>
        </header>
        <Offers venue={venue} locale={locale} slim />
        {menu.ok ? <Menu sections={menu.value} locale={locale} /> : <p role="alert">{t.stand.failed.title}. {t.stand.failed.body}</p>}
      </div>
      <div className={v.rest}><Hours venue={venue} locale={locale} /></div>
      <aside className={s.block} data-tone="active">
        {points > 0 && <h2>{fill(t.stand.invite, { points: plural(points, locale, common[locale].points) })}</h2>}
        <p>{t.stand.inviteBody}</p>
        <p className={s.row}>
          {webApp ? <a className={s.button} href={app}>{t.stand.browser}</a> : (
            <>
              <a className={s.button} href={localePath(locale, '/pobierz')}>{t.stand.get}</a>
              <a className={`${s.button} ${s.quiet}`} href={app}>{t.stand.has}</a>
            </>
          )}
        </p>
      </aside>
      <p className={v.foot}><a className={s.textLink} href={localePath(locale, `/v/${venue.slug}`)}>{t.stand.whole}</a></p>
    </div>
  );
}
