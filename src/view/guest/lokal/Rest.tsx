/** What is under the first screen of a venue. */
import { data, useQuery } from '../../api';
import { makeLink, type EventCard, type VenueDetail, type Weekday } from '../../api/contract';
import { open as phone, share } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Item, Line, List, Pair, Photo, Stack, Text, TextButton, Word } from '../../kit';
import { router, sheets } from '../../shell/app';
import { copy } from './copy';
import { todayAt, useMetres } from './parts';
import { WriteReview } from './Stars';

export function Rest({ venue, shownOffer }: { venue: VenueDetail; shownOffer: string | undefined; active: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const metres = useMetres(venue);
  const { website, instagram, facebook, googleReview } = venue.links;
  const [event, ...later] = venue.events;
  const more = venue.offers.filter((offer) => offer.id !== shownOffer);
  const doors = [
    venue.phone && (venue.booking || venue.hasMenu) && { name: t('call'), go: () => void phone.phone(venue.phone ?? '') },
    website && { name: t('site'), go: () => void phone.url(website) },
    { name: t('share'), go: () => void share({ text: venue.name, url: makeLink('venue', venue.slug) }) },
  ].filter((door) => Boolean(door)) as { name: string; go(): void }[];
  return (
    <>
      <div className="v-quiet">
        <Text kind="sub">{venue.address}</Text>
        {metres === null ? null : <Text kind="small" style={{ marginTop: 4 }}>{f.distance(metres)} {w.beside.straightLine}</Text>}
      </div>
      <Story venue={venue} />
      {event ? <Happening event={event} /> : null}
      {later.length ? (
        <List tone="tint">
          {later.map((one) => <Item key={one.id} sub={one.cancelled ? t('eventOff') : f.moment(one.startsAt, { timeZone: venue.timezone, now: data.serverNow() })} morph={`event-${one.id}`} onPress={(press) => router.push('guest.event', { eventId: one.id }, press)}>{f.pick(one.title)}</Item>)}
        </List>
      ) : null}
      <Hours venue={venue} />
      <Line height={84}>
        {doors.map(({ name, go }) => <Block key={name} tone="tint" pad="14px 12px" onPress={go}><Word align="middle" valign="middle" lines={1} max={110}>{name}</Word></Block>)}
      </Line>
      {more.length ? (
        <List tone="tint" title={t('moreOffers')}>
          {more.map((offer) => <Item key={offer.id} end={offer.cost ? f.points(offer.cost) : w.beside.free} morph={`more-${offer.id}`} onPress={() => sheets.open('offer', { offerId: offer.id, venueId: venue.id })}>{f.pick(offer.title)}</Item>)}
        </List>
      ) : null}
      <Reviews venue={venue} />
      <WriteReview venue={venue} />
      {f.pick(venue.tagline) || f.pick(venue.about) ? (
        <div className="v-quiet" style={{ paddingTop: 22 }}>
          {f.pick(venue.tagline) ? <Text kind="row" as="h2" style={{ marginBottom: 12 }}>{f.pick(venue.tagline)}</Text> : null}
          {f.pick(venue.about) ? <Text read>{f.pick(venue.about)}</Text> : null}
        </div>
      ) : null}
      <div className="v-foot k-text k-small">
        <span style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
          {instagram ? <TextButton onPress={() => void phone.url(instagram)}>Instagram</TextButton> : null}
          {facebook ? <TextButton onPress={() => void phone.url(facebook)}>Facebook</TextButton> : null}
          {googleReview ? <TextButton onPress={() => void phone.url(googleReview)}>{t('googleReview')}</TextButton> : null}
        </span>
        <TextButton onPress={() => sheets.open('report', { target: 'venue', targetId: venue.id })}>{w.buttons.report}</TextButton>
      </div>
    </>
  );
}

function Story({ venue }: { venue: VenueDetail }) {
  const f = useFormat();
  const w = glossary[useLocale()];
  const rings = useQuery('stories.list', { venueId: venue.id }, { enabled: venue.stories !== 'none' });
  const stories = rings.data?.find((ring) => ring.venue.id === venue.id)?.stories ?? [];
  const story = stories.find((one) => !one.seen) ?? stories.at(-1);
  if (!story) return null;
  const text = f.pick(story.text);
  return (
    <Block tone={story.seen ? 'tint' : 'flip'} pad={0} height={196} morph={`stories-${venue.id}`} label={`${w.terms.story}: ${text}`} onPress={(press) => router.push('guest.stories', { venueId: venue.id }, press)}>
      <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
        <Photo photo={story.photo} grow={0.8} />
        <div style={{ flex: '1 1 0', minWidth: 0, padding: '20px 18px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <Text kind="body" lines={5}>{text}</Text>
          <Text kind="note">{f.relative(story.publishedAt, { now: data.serverNow() })}</Text>
        </div>
      </div>
    </Block>
  );
}

function Happening({ event }: { event: EventCard }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const now = data.serverNow();
  const free = event.priceGrosze === 0 ? w.beside.freeEntry : event.priceGrosze === null ? '' : f.money(event.priceGrosze);
  return (
    <Block tone="flip" height={238} morph={`event-${event.id}`} label={`${f.pick(event.title)}, ${f.moment(event.startsAt, { now })}`} onPress={(press) => router.push('guest.event', { eventId: event.id }, press)}>
      <Pair kind="small"><span>{event.cancelled ? t('eventOff') : f.time(event.startsAt)}</span><span>{free}</span></Pair>
      <Word valign="middle">{f.day(event.startsAt, { now })}</Word>
      <Text kind="sub">{f.pick(event.title)}</Text>
    </Block>
  );
}

const weekdayOf = (date: string): Weekday => ((new Date(`${date}T12:00:00Z`).getUTCDay() || 7) as Weekday);

/** Today in the size of the block, the week under it. */
function Hours({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  const f = useFormat();
  if (venue.open.why === 'no_hours') return null;
  const today = todayAt(venue);
  const day = weekdayOf(today);
  const special = venue.exceptions.find((one) => one.date === today);
  const ranges = special?.ranges ?? venue.week[day];
  const coming = venue.exceptions.filter((one) => one.date !== today).slice(0, 4);
  const now = data.serverNow();
  return (
    <Block tone="tint" grow={0} pad="18px 20px 20px">
      <Text kind="small">{t('today')}</Text>
      <Word height={ranges.length > 1 ? 104 : 86} heading={2} style={{ margin: '6px 0 14px' }}>{ranges.length ? ranges.map(f.hours).join('\n') : f.dayHours([])}</Word>
      <div className="v-rows">
        {f.week(venue.week).map((line) => (
          <Pair key={line.from} kind="small"><span style={{ opacity: day >= line.from && day <= line.to ? 1 : 0.82, fontWeight: day >= line.from && day <= line.to ? 850 : undefined }}>{line.days}</span><span style={{ maxWidth: '70%' }}>{line.hours}</span></Pair>
        ))}
        {coming.map((one) => (
          <Pair key={one.date} kind="small"><span>{f.date(one.date, 'long', { now })}{one.note ? `, ${f.pick(one.note)}` : ''}</span><span>{f.dayHours(one.ranges)}</span></Pair>
        ))}
      </div>
    </Block>
  );
}

function Reviews({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  const f = useFormat();
  const first = useQuery('reviews.list', { venueId: venue.id, limit: 3 }, { enabled: venue.rating !== null });
  const { rating } = venue;
  if (!rating) return null;
  const quote = first.data?.items.find((one) => one.text) ?? null;
  return (
    <Block tone="tint" height={quote ? 268 : 150} morph={`reviews-${venue.id}`} label={`${f.number(rating.average)}, ${t('reviewsCount', { count: rating.count })}`} onPress={(press) => router.push('guest.reviews', { venueId: venue.id }, press)}>
      <Line grow={1}>
        <Word grow={1.1}>{f.number(rating.average)}</Word>
        <Stack><Text kind="sub" align="end" style={{ marginTop: 'auto' }}>{t('reviewsCount', { count: rating.count })}</Text></Stack>
      </Line>
      {quote ? <Text kind="quote" lines={3} style={{ marginTop: 16, flex: 'none' }}>{quote.text}</Text> : null}
    </Block>
  );
}
