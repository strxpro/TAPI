import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { pickText, type VenueDetail } from '@tapi/api/contract';
import { VENUE_KINDS } from '@tapi/config/business';
import { JsonLd } from '@/components/JsonLd';
import { Czolo, Podpis } from '@/components/Czolo';
import { Picture } from '@/components/Picture';
import { Znak } from '@/components/Znak';
import { About, Events, Hours, Listed, Menu, Offers, Reviews } from '@/components/VenueParts';
import { common } from '@/copy/common';
import { venue as copy } from '@/copy/venue';
import { openInApp } from '@/lib/appLink';
import { barwa } from '@/lib/barwa';
import { data, menuOf, orEmpty, venueBy } from '@/lib/data';
import { address, hasText, openLabel } from '@/lib/format';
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
  const more = venue.photos.filter((photo) => photo.ref !== venue.cover?.ref);
  return (
    <>
      <JsonLd data={venueSchema(venue, menu, locale)} />
      <article {...barwa(venue)}>
        <Czolo
          name={venue.name} photo={venue.cover ?? venue.photos[0] ?? null} kind={venue.kind}
          side={<><Znak venue={venue} size={52} /><p className={v.open} data-open={venue.open.why === 'no_hours' ? 'unknown' : venue.open.open}>{openLabel(venue.open, venue.timezone, locale, common[locale].open)}</p></>}
        >
          {hasText(venue.tagline) && <p className={s.lead}>{pickText(venue.tagline, locale)}</p>}
          <p className={v.what}>
            {[venue.sponsored ? common[locale].sponsored : null, (venue.kindName && pickText(venue.kindName, locale)) || VENUE_KINDS[venue.kind][locale], address(venue.address)].filter(Boolean).join(' · ')}
            {venue.priceLevel && <>{' · '}<span aria-label={fill(t.price, { n: venue.priceLevel })} role="img">{'zł'.repeat(venue.priceLevel)}</span></>}
          </p>
          <Podpis photo={venue.cover} locale={locale} />
          <p className={v.actions}>
            <a className={s.button} href={app}>{venue.booking && !venue.listed ? t.book : t.openInApp}</a>
            <a className={`${s.button} ${s.quiet}`} href={mapLink(venue.lat, venue.lng)} rel="noopener">{t.map}</a>
            {venue.phone && <a className={`${s.button} ${s.quiet}`} href={`tel:${venue.phone.replace(/[^+\d]/g, '')}`}>{t.call}</a>}
          </p>
        </Czolo>
        <div className={v.place}>
        <div className={v.front}>
          <Offers venue={venue} locale={locale} />
          <Menu sections={menu} locale={locale} note={venue.listing?.menuNote} />
          {more.length > 0 && (
            <section aria-label={t.photos} className={v.photos} tabIndex={0}>
              {more.map((photo, i) => <figure key={photo.id}><Picture photo={photo} alt={`${venue.name} (${i + 1}/${more.length})`} sizes="(min-width: 48rem) 45vw, 82vw" /><Podpis photo={photo} locale={locale} /></figure>)}
            </section>
          )}
        </div>
        <div className={v.rest}>
        <Events events={venue.events} timezone={venue.timezone} locale={locale} />
        <Hours venue={venue} locale={locale} />
        <About venue={venue} locale={locale} />
        {venue.listing && <Listed listing={venue.listing} locale={locale} />}
        <Reviews reviews={reviews.items} venue={venue} locale={locale} />
        </div>
        <footer className={v.foot}>
          {venue.links.website && <a className={s.textLink} href={venue.links.website} rel="noopener nofollow">{t.website}</a>}
          {venue.links.instagram && <a className={s.textLink} href={venue.links.instagram} rel="noopener nofollow">Instagram</a>}
          {venue.links.facebook && <a className={s.textLink} href={venue.links.facebook} rel="noopener nofollow">Facebook</a>}
          <a className={s.textLink} href={`${localePath(locale, '/kontakt')}?co=venue&id=${encodeURIComponent(venue.id)}&lokal=${venue.slug}#zglos`} rel="nofollow">{t.report}</a>
        </footer>
        </div>
      </article>
    </>
  );
}
