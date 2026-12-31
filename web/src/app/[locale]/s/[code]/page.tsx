import type { Metadata } from 'next';
import { cleanCode, type ErrorCode, type Locale } from '@tapi/api/contract';
import { Czolo } from '@/components/Czolo';
import { Note } from '@/components/Note';
import { Hours, Menu, Offers } from '@/components/VenueParts';
import { common } from '@/copy/common';
import { venue as copy } from '@/copy/venue';
import { getApp, openInApp } from '@/lib/appLink';
import { barwa } from '@/lib/barwa';
import { attempt, data, menuOf, venueBy } from '@/lib/data';
import { webApp } from '@/lib/env';
import { openLabel, plural } from '@/lib/format';
import { fill, localePath } from '@/lib/i18n';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LinkParams } from '@/lib/page';
import s from '@/styles/site.module.css';
import v from '@/styles/venue.module.css';

export async function generateMetadata({ params }: LinkParams<'code'>): Promise<Metadata> {
  const locale = await localeOf(params);
  const { code } = await params;
  return pageMeta({ locale, path: `/s/${cleanCode(code)}`, title: copy[locale].stand.title, hidden: true });
}

function Refused({ code, locale }: { code: ErrorCode; locale: Locale }) {
  const t = copy[locale].stand;
  const words = code === 'not_found' ? t.unknown : code === 'not_allowed' ? t.off : code === 'limit' ? t.limit : t.failed;
  return <Note {...words}><a className={`${s.button} ${s.quiet}`} href={`${localePath(locale, '/')}#miejsca`}>{t.places}</a></Note>;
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
  return (
    <div {...barwa(venue)}>
      <Czolo name={venue.name} photo={venue.cover} kind={venue.kind} slim side={<p className={v.open} data-open={venue.open.why === 'no_hours' ? 'unknown' : venue.open.open}>{openLabel(venue.open, venue.timezone, locale, common[locale].open)}</p>} />
      <div className={`${v.place} ${v.near}`}>
      <div className={v.front}>
        <Offers venue={venue} locale={locale} slim />
        {menu.ok ? <Menu sections={menu.value} locale={locale} /> : <p role="alert">{t.stand.failed.title}. {t.stand.failed.body}</p>}
      </div>
      <div className={v.rest}><Hours venue={venue} locale={locale} /></div>
      <aside className={`${s.block} ${v.invite}`}>
        {points > 0 && <h2>{fill(t.stand.invite, { points: plural(points, locale, common[locale].points) })}</h2>}
        <p>{t.stand.inviteBody}</p>
        <p className={s.row}>
          {webApp ? <a className={s.button} href={app}>{t.stand.browser}</a> : (
            <>
              <a className={s.button} href={getApp(locale)}>{t.stand.get}</a>
              {app !== getApp(locale) && <a className={`${s.button} ${s.quiet}`} href={app}>{t.stand.has}</a>}
            </>
          )}
        </p>
      </aside>
      <p className={v.foot}><a className={s.textLink} href={localePath(locale, `/v/${venue.slug}`)}>{t.stand.whole}</a></p>
      </div>
    </div>
  );
}
