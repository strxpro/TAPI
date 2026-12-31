import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { pickText } from '@tapi/api/contract';
import { CITY } from '@tapi/config/business';
import { JsonLd } from '@/components/JsonLd';
import { Czolo, Podpis } from '@/components/Czolo';
import { venue as copy } from '@/copy/venue';
import { openInApp } from '@/lib/appLink';
import { barwa } from '@/lib/barwa';
import { data, orNull } from '@/lib/data';
import { address, dateTime, hasText, money } from '@/lib/format';
import { localePath } from '@/lib/i18n';
import { mapLink } from '@/lib/media';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LinkParams } from '@/lib/page';
import { eventSchema } from '@/lib/schema';
import s from '@/styles/site.module.css';

const eventBy = cache(async (id: string) => (await orNull(data.read('events.get', { eventId: id }))) ?? notFound());

export async function generateMetadata({ params }: LinkParams<'id'>): Promise<Metadata> {
  const locale = await localeOf(params);
  const event = await eventBy((await params).id);
  return pageMeta({
    locale, path: `/w/${encodeURIComponent(event.id)}`, title: pickText(event.title, locale),
    description: `${dateTime(event.startsAt, locale, CITY.timezone)}, ${event.place.name}, ${event.place.address}`,
    hidden: data.mode === 'demo', og: `w/${encodeURIComponent(event.id)}`,
  });
}

export default async function EventPage({ params }: LinkParams<'id'>) {
  const locale = await localeOf(params);
  const event = await eventBy((await params).id);
  const t = copy[locale];
  return (
    <>
      <JsonLd data={eventSchema(event, locale)} />
      <article {...barwa(event.venue ?? event.cover?.hue ?? 303)}>
        <Czolo name={pickText(event.title, locale)} photo={event.cover ?? event.venue?.cover ?? null} kind={event.venue?.kind ?? 'culture'}>
        {event.cancelled && <p><strong>{t.events.cancelled}</strong></p>}
        <dl className={s.facts}>
          <div><dt>{t.events.when}</dt><dd><time dateTime={event.startsAt}>{dateTime(event.startsAt, locale, CITY.timezone)}</time></dd></div>
          <div>
            <dt>{t.events.at}</dt>
            <dd>{event.venue ? <a href={localePath(locale, `/v/${event.venue.slug}`)}>{event.place.name}</a> : event.place.name}, {address(event.place.address)}</dd>
          </div>
          {event.priceGrosze !== null && <div><dt>{t.events.price}</dt><dd>{event.priceGrosze === 0 ? t.events.free : money(event.priceGrosze, locale)}</dd></div>}
        </dl>
        <p className={s.row}>
          <a className={s.button} href={await openInApp('event', event.id, locale)}>{t.openInApp}</a>
          <a className={`${s.button} ${s.quiet}`} href={mapLink(event.place.lat, event.place.lng)} rel="noopener">{t.map}</a>
          {event.ticketUrl && !event.cancelled && <a className={`${s.button} ${s.quiet}`} href={event.ticketUrl} rel="noopener nofollow">{t.events.tickets}</a>}
        </p>
        <Podpis photo={event.cover} locale={locale} />
        </Czolo>
        <div className={s.page}>
        {hasText(event.about) && <p className={`${s.block} ${s.lead}`} style={{ whiteSpace: 'pre-line' }}>{pickText(event.about, locale)}</p>}
        <p className={s.foot}><a className={s.textLink} href={`${localePath(locale, '/kontakt')}?co=event&id=${encodeURIComponent(event.id)}#zglos`} rel="nofollow">{t.report}</a></p>
        </div>
      </article>
    </>
  );
}
