import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import type { PlanId } from '@tapi/api/contract';
import { LeadForm } from '@/components/LeadForm';
import { venues as copy } from '@/copy/venues';
import { contactEmail } from '@/lib/env';
import { count, money } from '@/lib/format';
import { fill, localePath } from '@/lib/i18n';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LocaleParams } from '@/lib/page';
import s from '@/styles/site.module.css';
import { PLANS, PRICES, TRIAL } from '@tapi/config/business';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  return pageMeta({ locale, path: '/dla-lokali', ...copy[locale].meta });
}

const PLAN_IDS: readonly PlanId[] = ['base', 'pro', 'vip'];

export default async function ForVenues({ params }: LocaleParams) {
  const locale = await localeOf(params);
  const t = copy[locale];
  const p = t.plans;
  const yes = (value: boolean): string => (value ? p.yes : p.no);
  const month: Record<PlanId, number> = { base: 0, pro: PRICES.pro.month, vip: PRICES.vip.month };
  const rows: [label: string, cell: (plan: PlanId) => ReactNode][] = [
    [p.rows.price, (id) => money(month[id], locale)],
    [p.rows.card, () => p.yes],
    [p.rows.offers, (id) => count(PLANS[id].activeOffers, locale)],
    [p.rows.stories, (id) => count(PLANS[id].liveStories, locale)],
    [p.rows.events, (id) => count(PLANS[id].upcomingEvents, locale)],
    [p.rows.bookings, (id) => yes(PLANS[id].bookings)],
    [p.rows.photos, (id) => count(PLANS[id].photos, locale)],
    [p.rows.team, (id) => count(PLANS[id].team, locale)],
    [p.rows.results, (id) => fill(p.days, { n: PLANS[id].resultsDays })],
    [p.rows.sponsored, (id) => yes(PLANS[id].sponsored)],
  ];
  return (
    <>
      <section className={s.stack}>
        <h1 className={s.hero}>{t.title}</h1>
        <p className={s.lead}>{t.lead}</p>
        <p><a className={s.button} href="#kontakt">{t.start}</a></p>
      </section>
      <section className={s.section} aria-labelledby="co">
        <h2 id="co">{t.what.title}</h2>
        <ul role="list" className={s.grid}>
          {t.what.items.map((item) => (
            <li key={item.title} className={s.card}><h3>{item.title}</h3><p>{fill(item.body, { fee: PRICES.bookingFeePercent })}</p></li>
          ))}
        </ul>
      </section>
      <section className={s.section} aria-labelledby="ceny">
        <h2 id="ceny">{p.title}</h2>
        <ul role="list" className={s.grid}>
          {PLAN_IDS.map((id) => {
            const year = id === 'base' ? null : PRICES[id].year;
            return (
              <li key={id} className={s.card}>
                <h3>{p[id].name}</h3>
                <p><strong>{money(month[id], locale)}</strong> {id === 'base' ? p.free : p.perMonth}{year !== null && <>, {fill(p.orYear, { price: money(year, locale) })}</>}</p>
                <p>{p[id].body}</p>
              </li>
            );
          })}
        </ul>
        <ul className={s.prose}>
          <li>{fill(p.trial, { days: TRIAL.days })}</li>
          <li>{fill(p.founder, { places: PRICES.founder.places, price: money(PRICES.founder.month, locale), months: PRICES.founder.months })}</li>
          <li>{p.vat}</li>
          <li>{p.pay}</li>
        </ul>
        <div className={s.scroll} tabIndex={0} role="region" aria-label={p.table}>
          <table className={s.table}>
            <caption className={s.small}>{p.table}</caption>
            <thead><tr><td />{PLAN_IDS.map((id) => <th key={id} scope="col">{p[id].name}</th>)}</tr></thead>
            <tbody>
              {rows.map(([label, cell]) => (
                <tr key={label}><th scope="row">{label}</th>{PLAN_IDS.map((id) => <td key={id}>{cell(id)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className={`${s.stack} ${s.prose}`} aria-labelledby="stojak">
        <h2 id="stojak">{t.stand.title}</h2>
        <p>{fill(t.stand.body, { one: money(PRICES.stand.one, locale), three: money(PRICES.stand.three, locale), courier: money(PRICES.stand.courier, locale) })}</p>
      </section>
      <section className={`${s.section} ${s.prose}`} aria-labelledby="zasady">
        <h2 id="zasady">{t.rules.title}</h2>
        <div>
          {t.rules.items.map((item) => (
            <details key={item.q} className={s.faq}><summary>{item.q}</summary><p>{item.a}</p></details>
          ))}
        </div>
        <p><a className={s.textLink} href={localePath(locale, '/umowa-dla-lokali')}>{t.terms}</a></p>
      </section>
      <section className={s.section} aria-labelledby="kontakt">
        <h2 id="kontakt">{t.form.title}</h2>
        {contactEmail ? (
          <>
            <p className={s.prose}>{t.form.lead}</p>
            <LeadForm locale={locale} copy={t.form} email={contactEmail} />
          </>
        ) : <p className={s.prose}>{t.form.noAddress}</p>}
      </section>
    </>
  );
}
