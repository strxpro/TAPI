import {
  pickText, type EventCard, type L10n, type Locale, type MenuItem, type MenuSection, type Offer, type Review, type VenueDetail, type VenueListing,
} from '@tapi/api/contract';
import { ALLERGENS } from '@tapi/config/business';
import { common } from '@/copy/common';
import { venue as copy } from '@/copy/venue';
import { calendarDay, dateTime, day, hasHours, hasText, money, nextExceptions, plural, ranges, todayAt, weekdayName, WEEKDAYS, windowLabel } from '@/lib/format';
import { fill, localePath } from '@/lib/i18n';
import s from '@/styles/site.module.css';
import v from '@/styles/venue.module.css';

export function Hours({ venue, locale }: { venue: VenueDetail; locale: Locale }) {
  const t = copy[locale].hours;
  const today = todayAt(venue.timezone);
  const other = nextExceptions(venue);
  return (
    <section className={s.block} aria-labelledby="godziny">
      <h2 id="godziny">{t.title}</h2>
      {hasHours(venue) ? (
        <dl className={v.hours}>
          {WEEKDAYS.map((weekday) => (
            <div key={weekday} style={{ display: 'contents' }} className={weekday === today ? v.today : undefined}>
              <dt>{weekdayName(weekday, locale)}{weekday === today && ` (${t.today})`}</dt>
              <dd>{ranges(venue.week[weekday], t.allDay, t.closed)}</dd>
            </div>
          ))}
        </dl>
      ) : <p>{t.unknown}</p>}
      {[venue.listing?.hoursNote, venue.listing?.seasonNote].map((note, i) => note && <p key={i} className={v.how}>{pickText(note, locale)}</p>)}
      {other.length > 0 && (
        <>
          <h3>{t.exceptions}</h3>
          <dl className={v.hours}>
            {other.map((exception) => (
              <div key={exception.date} style={{ display: 'contents' }}>
                <dt>{calendarDay(exception.date, locale)}</dt>
                <dd>{[ranges(exception.ranges, t.allDay, t.closed), exception.note && pickText(exception.note, locale)].filter(Boolean).join(', ')}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}

function Item({ item, locale }: { item: MenuItem; locale: Locale }) {
  const t = copy[locale];
  const note = pickText(item.note, locale);
  const extra = [
    ...item.diet.map((diet) => t.diet[diet]),
    item.allergens === null
      ? t.menu.askAllergens
      : item.allergens.length ? fill(t.menu.allergens, { list: item.allergens.map((a) => ALLERGENS[a][locale]).join(', ') }) : t.menu.noAllergens,
  ];
  return (
    <li className={`${v.menuItem} ${item.available ? '' : v.gone}`}>
      <h4 style={{ margin: 0 }}>{pickText(item.name, locale)}</h4>
      <p className={v.price}>{item.priceGrosze === null ? t.menu.askPrice : money(item.priceGrosze, locale)}</p>
      {item.discount && (
        <p className={`${v.wide} ${s.small}`}>
          {fill(t.menu.was, { price: money(item.discount.regularGrosze, locale) })}, {fill(t.menu.lowest, { price: money(item.discount.lowest30Grosze, locale) })}
        </p>
      )}
      {note && <p className={v.wide}>{note}</p>}
      <p className={`${v.wide} ${s.muted} ${s.small}`}>{extra.join(' · ')}{!item.available && ` · ${t.menu.unavailable}`}</p>
    </li>
  );
}

export function Menu({ sections, locale, note }: { sections: MenuSection[]; locale: Locale; note?: L10n | null }) {
  const t = copy[locale].menu;
  const filled = sections.filter((section) => section.items.length > 0);
  return (
    <section className={v.menu} aria-labelledby="menu">
      <h2 id="menu">{t.title}</h2>
      {filled.length === 0 && <p>{t.empty}</p>}
      {filled.map((section) => (
        <div key={section.id} className={v.menuPart}>
          <h3>{pickText(section.name, locale)}</h3>
          <ul role="list">{section.items.map((item) => <Item key={item.id} item={item} locale={locale} />)}</ul>
        </div>
      ))}
      {note && <p className={v.how}>{pickText(note, locale)}</p>}
    </section>
  );
}

/** `slim`: beside the table the menu matters most, so an offer is one line that opens. */
function OfferBox({ offer, venue, locale, slim }: { offer: Offer; venue: Pick<VenueDetail, 'slug' | 'timezone'>; locale: Locale; slim: boolean }) {
  const t = copy[locale];
  const { reward } = offer;
  const limits = [
    offer.validTo && fill(t.offers.until, { date: day(offer.validTo, locale, venue.timezone) }),
    offer.window && fill(t.offers.window, { window: windowLabel(offer.window.days, offer.window.from, offer.window.to, locale) }),
    offer.left !== null && fill(t.offers.left, { n: offer.left }),
  ].filter(Boolean);
  const terms = pickText(offer.terms, locale);
  const cost = (
      <>
        {reward.type === 'gift' && t.offers.gift}
        {reward.type === 'percent' && fill(t.offers.percent, { percent: reward.percent })}
        {reward.type === 'price' && <><strong>{money(reward.priceGrosze, locale)}</strong> ({fill(t.menu.was, { price: money(reward.regularGrosze, locale) })}, {fill(t.menu.lowest, { price: money(reward.lowest30Grosze, locale) })})</>}
        {', '}
        {offer.cost > 0 ? fill(t.offers.cost, { points: plural(offer.cost, locale, common[locale].points) }) : t.offers.afterTap}
      </>
  );
  const rest = (
    <>
      {terms && <p className={s.small}>{terms}</p>}
      {limits.length > 0 && <p className={`${s.muted} ${s.small}`}>{limits.join(' · ')}</p>}
      <p className={s.small}><a href={`${localePath(locale, '/kontakt')}?co=offer&id=${encodeURIComponent(offer.id)}&lokal=${venue.slug}#zglos`} rel="nofollow">{t.report}</a></p>
    </>
  );
  if (slim) {
    return (
      <li>
        <details className={`${v.offer} ${v.slim}`}>
          <summary><h3>{pickText(offer.title, locale)}</h3><span className={v.offerCost}>{cost}</span></summary>
          <p>{t.offers.how}</p>
          {rest}
        </details>
      </li>
    );
  }
  return (
    <li className={v.offer}>
      <h3>{pickText(offer.title, locale)}</h3>
      <p className={v.offerCost}>{cost}</p>
      {rest}
    </li>
  );
}

export function Offers({ venue, locale, slim = false }: { venue: VenueDetail; locale: Locale; slim?: boolean }) {
  if (!venue.offers.length) return null;
  const t = copy[locale].offers;
  return (
    <section className={v.offers} aria-labelledby="oferta">
      <h2 id="oferta" className={v.quietTitle}>{t.title}</h2>
      <ul role="list" className={v.offerList}>{venue.offers.map((offer) => <OfferBox key={offer.id} offer={offer} venue={venue} locale={locale} slim={slim} />)}</ul>
      {!slim && <p className={v.how}>{t.how}</p>}
    </section>
  );
}

export function Events({ events, timezone, locale }: { events: EventCard[]; timezone: string; locale: Locale }) {
  if (!events.length) return null;
  const t = copy[locale].events;
  return (
    <section className={s.block} aria-labelledby="wydarzenia">
      <h2 id="wydarzenia">{t.title}</h2>
      <ul role="list" className={s.stack}>
        {events.map((event) => (
          <li key={event.id} className={s.tight}>
            <h3><a href={localePath(locale, `/w/${encodeURIComponent(event.id)}`)}>{pickText(event.title, locale)}</a></h3>
            <p>
              {event.cancelled && <strong>{t.cancelled}. </strong>}
              <time dateTime={event.startsAt}>{dateTime(event.startsAt, locale, timezone)}</time>
              {event.priceGrosze !== null && ` · ${event.priceGrosze === 0 ? t.free : money(event.priceGrosze, locale)}`}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Reviews({ reviews, venue, locale }: { reviews: Review[]; venue: VenueDetail; locale: Locale }) {
  if (!reviews.length) return null;
  const t = copy[locale].reviews;
  return (
    <section className={s.block} aria-labelledby="opinie">
      <h2 id="opinie">{t.title}</h2>
      <p className={s.muted}>{t.how}</p>
      <ul role="list" className={s.stack}>
        {reviews.map((review) => (
          <li key={review.id} className={`${s.tight} ${s.prose}`}>
            <p><strong>{fill(t.stars, { n: review.stars })}</strong></p>
            {review.text && <blockquote className={v.quote}><p>{review.text}</p></blockquote>}
            <p className={`${s.muted} ${s.small}`}>
              {fill(t.visited, { name: review.author, date: calendarDay(review.visitedOn, locale, true) })}{' · '}
              <a href={`${localePath(locale, '/kontakt')}?co=review&id=${encodeURIComponent(review.id)}&lokal=${venue.slug}#zglos`} rel="nofollow">{copy[locale].report}</a>
            </p>
            {review.reply && <p className={s.small}><strong>{t.reply}:</strong> {review.reply.text}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A real place from our list: nobody of it is in TAPI yet, so the page says where every word comes from. */
export function Listed({ listing, locale }: { listing: VenueListing; locale: Locale }) {
  const t = copy[locale].listed;
  return (
    <section className={s.block} aria-labelledby="lista">
      <h2 id="lista">{t.title}</h2>
      <p>{fill(t.body, { date: calendarDay(listing.checkedOn, locale, true) })}{listing.approx && ` ${t.approx}`}</p>
      <ul role="list">{listing.sources.map((source) => <li key={source.url}><a className={s.textLink} href={source.url} rel="noopener nofollow">{source.name}</a></li>)}</ul>
      <p><a className={`${s.button} ${s.quiet}`} href={localePath(locale, '/dla-lokali')}>{t.owner}</a></p>
    </section>
  );
}

export const About = ({ venue, locale }: { venue: VenueDetail; locale: Locale }) =>
  hasText(venue.about) ? (
    <section className={s.block} aria-labelledby="o-miejscu">
      <h2 id="o-miejscu">{copy[locale].about}</h2>
      {pickText(venue.about, locale).split(/\n{2,}/).map((paragraph, i) => <p key={i} style={{ whiteSpace: 'pre-line' }}>{paragraph}</p>)}
    </section>
  ) : null;
