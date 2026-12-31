import type { Metadata } from 'next';
import { makeLink, pickText, type Locale, type ReportTarget } from '@tapi/api/contract';
import { QUEUE_DUE_HOURS, REPORT_REASONS, TEXT } from '@tapi/config/business';
import { Lead } from '@/components/Note';
import { ReportForm } from '@/components/ReportForm';
import { pages } from '@/copy/pages';
import { barwa } from '@/lib/barwa';
import { data, orEmpty, venueBy } from '@/lib/data';
import { contactEmail, operator, reportsEmail } from '@/lib/env';
import { fill } from '@/lib/i18n';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LocaleParams } from '@/lib/page';
import s from '@/styles/site.module.css';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  return pageMeta({ locale, path: '/kontakt', ...pages[locale].contact.meta });
}

type Query = Record<string, string | string[] | undefined>;

/** „Zgłoś” beside a venue, an offer or a review leads here with its id. An address nobody knows = ask for a link. */
async function reported(query: Query, locale: Locale): Promise<{ target: ReportTarget; id: string; name: string } | null> {
  const { co, id, lokal } = query;
  if (typeof id !== 'string' || !id || id.length > 80) return null;
  const { kinds } = pages[locale].contact.report;
  if (co === 'event') {
    const event = await orEmpty(data.read('events.get', { eventId: id }), null);
    return event && { target: 'event', id: event.id, name: `${kinds.event}, ${pickText(event.title, locale)}` };
  }
  const venue = typeof lokal === 'string' ? await orEmpty(venueBy(lokal), null) : null;
  if (!venue) return null;
  if (co === 'venue') return { target: 'venue', id: venue.id, name: `${kinds.venue}, ${venue.name}` };
  if (co === 'review') return { target: 'review', id, name: `${kinds.review}, ${venue.name}` };
  const offer = co === 'offer' ? venue.offers.find((one) => one.id === id) : null;
  return offer ? { target: 'offer', id: offer.id, name: `${kinds.offer}, ${pickText(offer.title, locale)}, ${venue.name}` } : null;
}

export default async function Contact({ params, searchParams }: LocaleParams & { searchParams: Promise<Query> }) {
  const locale = await localeOf(params);
  const t = pages[locale].contact;
  const about = await reported(await searchParams, locale);
  return (
    <div className={s.page} {...barwa(232)}>
      <Lead title={t.title}>
      <p className={s.lead}>{t.lead}</p>
      {contactEmail ? (
        <dl className={s.facts}>
          <div><dt>{t.email}</dt><dd><a href={`mailto:${contactEmail}`}>{contactEmail}</a></dd></div>
          {operator.phone && <div><dt>{t.phone}</dt><dd><a href={`tel:${operator.phone.replace(/[^+\d]/g, '')}`}>{operator.phone}</a></dd></div>}
          {operator.name && (
            <div>
              <dt>{t.company}</dt>
              <dd>{[operator.name, operator.address, operator.nip && `${t.nip} ${operator.nip}`, operator.register].filter(Boolean).join(', ')}</dd>
            </div>
          )}
        </dl>
      ) : <p><strong>{t.missing}</strong></p>}
      <p>{t.dsa}</p>
      {reportsEmail && reportsEmail !== contactEmail && <p>{fill(t.dsaEmail, { email: reportsEmail })}</p>}
      </Lead>
      <section className={s.block} aria-labelledby="zglos">
        <h2 id="zglos">{t.report.title}</h2>
        {data.mode === 'live' ? (
          <>
            <p>{fill(t.report.lead, { hours: QUEUE_DUE_HOURS.report ?? 24 })}</p>
            <ReportForm
              copy={t.report} about={about} example={makeLink('venue', 'nazwa-lokalu')} maxMessage={TEXT.report} onceKey={crypto.randomUUID()}
              reasons={Object.entries(REPORT_REASONS).map(([id, name]) => ({ id, name: name[locale] }))}
            />
          </>
        ) : (
          <p>{t.report.off}{reportsEmail && <> <a href={`mailto:${reportsEmail}?subject=${encodeURIComponent([t.report.title, about?.name].filter(Boolean).join(': '))}`}>{fill(t.report.offMail, { email: reportsEmail })}</a></>}</p>
        )}
        <p>{t.appeal}</p>
      </section>
    </div>
  );
}
