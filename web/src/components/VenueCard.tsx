import { pickText, type Locale, type VenueCard as Card } from '@tapi/api/contract';
import { CITY, VENUE_KINDS } from '@tapi/config/business';
import { common } from '@/copy/common';
import { openLabel } from '@/lib/format';
import { localePath } from '@/lib/i18n';
import s from '@/styles/site.module.css';
import { Picture } from './Picture';

export function VenueCard({ venue, locale }: { venue: Card; locale: Locale }) {
  const t = common[locale];
  return (
    <article className={s.card}>
      <Picture photo={venue.cover} alt="" sizes="(min-width: 60rem) 20rem, (min-width: 40rem) 45vw, 90vw" />
      <h3><a href={localePath(locale, `/v/${venue.slug}`)}>{venue.name}</a></h3>
      <p className={s.muted}>
        {[venue.sponsored ? t.sponsored : null, VENUE_KINDS[venue.kind][locale], venue.district].filter(Boolean).join(' · ')}
      </p>
      <p>{openLabel(venue.open, CITY.timezone, locale, t.open)}</p>
      {venue.offer && <p>{pickText(venue.offer.title, locale)}</p>}
    </article>
  );
}
