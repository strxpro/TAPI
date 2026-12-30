import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { pickText, type VenueDetail } from '@tapi/api/contract';
import { VENUE_KINDS } from '@tapi/config/business';
import { JsonLd } from '@/components/JsonLd';
import { Picture } from '@/components/Picture';
import { Word } from '@/components/Word';
import { About, Events, Hours, Menu, Offers, Reviews } from '@/components/VenueParts';
import { common } from '@/copy/common';
import { venue as copy } from '@/copy/venue';
import { openInApp } from '@/lib/appLink';
import { toneFor } from '@tapi/theme/tokens';
import { data, menuOf, orEmpty, venueBy } from '@/lib/data';
import { hasText, openLabel } from '@/lib/format';
import { fill, localePath } from '@/lib/i18n';
import { mapLink } from '@/lib/media';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LinkParams } from '@/lib/page';
import { venueSchema } from '@/lib/schema';
import s from '@/styles/site.module.css';
import v from '@/styles/venue.module.css';

const found = async (slug: string): Promise<VenueDetail> => (await venueBy(slug)) ?? notFound();

export async function generateMetadata({ params }: LinkParams<'slug'>): Promise<Metadata> {
  const locale = await localeOf(params);
  const venue = await found((await params).slug);
  const facts = fill(copy[locale].description, { kind: VENUE_KINDS[venue.kind][locale], address: venue.address });
  return pageMeta({
    locale, path: `/v/${venue.slug}`, title: venue.name,
    description: hasText(venue.tagline) ? `${pickText(venue.tagline, locale)}. ${facts}` : facts,
    hidden: data.mode === 'demo' || venue.preview, og: `v/${venue.slug}`,
  });
}

export default async function VenuePage({ params }: LinkParams<'slug'>) {
  const locale = await localeOf(params);
  const { slug } = await params;
  const venue = await found(slug);
  // An old link with the id, or capitals: one address per venue.
  if (slug !== venue.slug) permanentRedirect(localePath(locale, `/v/${venue.slug}`));
  const t = copy[locale];
  const [menu, reviews, app] = await Promise.all([
    orEmpty(menuOf(venue), []),
    orEmpty(data.read('reviews.list', { venueId: venue.id, limit: 10 }), { items: [], cursor: null }),
    openInApp('venue', venue.slug, locale),
  ]);
  return (
    <>
      <JsonLd data={venueSchema(venue, menu, locale)} />
      <article className={v.place}>
        <div className={v.front} data-tone={toneFor(venue.id)} style={{ viewTransitionName: `v-${venue.slug}` }}>
          <header className={v.head}>
            <p className={v.open} data-open={venue.open.why === 'no_hours' ? 'unknown' : venue.open.open}>{openLabel(venue.open, venue.timezone, locale, common[locale].open)}</p>
            <h1><Word ratio={venue.name.length > 12 ? 1.5 : 2.1} wide={venue.name.length > 12 ? 2.6 : 3.4}>{venue.name}</Word></h1>
            {hasText(venue.tagline) && <p className={s.lead}>{pickText(venue.tagline, locale)}</p>}
            <p>
              {[venue.sponsored ? common[locale].sponsored : null, VENUE_KINDS[venue.kind][locale], venue.address].filter(Boolean).join(' · ')}
              {venue.priceLevel && <>{' · '}<span aria-label={fill(t.price, { n: venue.priceLevel })} role="img">{'zł'.repeat(venue.priceLevel)}</span></>}
            </p>
          </header>
          {venue.photos.length > 0 && (
            <section aria-label={t.photos} className={v.photos} tabIndex={0}>
              {venue.photos.map((photo, i) => <Picture key={photo.id} photo={photo} alt={`${venue.name} (${i + 1}/${venue.photos.length})`} sizes="(min-width: 48rem) 45vw, 92vw" first={i === 0} />)}
            </section>
          )}
          <p className={v.actions}>
            <a className={s.button} href={app}>{venue.booking ? t.book : t.openInApp}</a>
            <a className={`${s.button} ${s.quiet}`} href={mapLink(venue.lat, venue.lng)} rel="noopener">{t.map}</a>
            {venue.phone && <a className={`${s.button} ${s.quiet}`} href={`tel:${venue.phone.replace(/[^+\d]/g, '')}`}>{t.call}</a>}
          </p>
          <Offers venue={venue} locale={locale} />
          <Menu sections={menu} locale={locale} />
        </div>
        <div className={v.rest}>
        <Events events={venue.events} timezone={venue.timezone} locale={locale} />
        <Hours venue={venue} locale={locale} />
        <About venue={venue} locale={locale} />
        <Reviews reviews={reviews.items} venue={venue} locale={locale} />
        </div>
        <footer className={v.foot}>
          {venue.links.website && <a className={s.textLink} href={venue.links.website} rel="noopener nofollow">{t.website}</a>}
          {venue.links.instagram && <a className={s.textLink} href={venue.links.instagram} rel="noopener nofollow">Instagram</a>}
          {venue.links.facebook && <a className={s.textLink} href={venue.links.facebook} rel="noopener nofollow">Facebook</a>}
          <a className={s.textLink} href={`${localePath(locale, '/kontakt')}?co=venue&id=${encodeURIComponent(venue.id)}&lokal=${venue.slug}#zglos`} rel="nofollow">{t.report}</a>
        </footer>
      </article>
    </>
  );
}
