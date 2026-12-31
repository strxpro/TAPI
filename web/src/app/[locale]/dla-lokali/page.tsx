import type { Metadata, Viewport } from 'next';
import Image from 'next/image';
import type { ReactNode } from 'react';
import type { PlanId } from '@tapi/api/contract';
import { LeadForm } from '@/components/LeadForm';
import { Wizytowki } from '@/components/Wizytowki';
import { venues as copy } from '@/copy/venues';
import { barwa } from '@/lib/barwa';
import { data, orEmpty } from '@/lib/data';
import { getApp } from '@/lib/appLink';
import { appUrl, contactEmail, inStores } from '@/lib/env';
import { count, money } from '@/lib/format';
import { fill, localePath } from '@/lib/i18n';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LocaleParams } from '@/lib/page';
import s from '@/styles/site.module.css';
import b from '@/styles/biz.module.css';
import { PLANS, PRICES, TRIAL } from '@tapi/config/business';
import { Icon } from '@tapi/kit/icons';
import { groundOf } from '@tapi/theme/tokens';
import { FRAMES, front } from '@/lib/stand';

/** The bars of the browser take the colour of this world. */
export const viewport: Viewport = {
  themeColor: (['light', 'dark'] as const).map((look) => ({ media: `(prefers-color-scheme: ${look})`, color: groundOf('biz', look)[0] })),
};

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const { title, description } = copy[locale].meta;
  return pageMeta({ locale, path: '/dla-lokali', title, description: fill(description, { base: money(0, locale), pro: money(PRICES.pro.month, locale) }) });
}

/** The paints of the four things an owner gets. */
const GIVES = [5, 37, 293, 232] as const;
const PLAN_IDS: readonly PlanId[] = ['base', 'pro', 'vip'];
/** What one guest leaves after costs, in złoty: the reader picks, nothing is claimed. */
const LEFT = [10, 20, 30, 50] as const;

export default async function ForVenues({ params }: LocaleParams) {
  const locale = await localeOf(params);
  const t = copy[locale];
  const p = t.plans;
  const sample = data.mode === 'demo';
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
  const flat = (text: string) => text.replace(/\n/g, ' ');
  // „Zacznij” always ends with a button that does something: the app, or whoever answers, or where the app will be.
  const start = appUrl ? { href: `${appUrl.replace(/\/+$/, '')}/#/firma`, word: sample ? t.begin.demo : t.begin.app, how: sample ? t.begin.demoHow : t.begin.appHow }
    : contactEmail && !inStores ? { href: '#kontakt', word: t.begin.write, how: t.begin.writeHow }
      : { href: getApp(locale), word: inStores ? t.begin.get : t.begin.soon, how: inStores ? t.begin.getHow : t.begin.soonHow };
  const { items: places } = await orEmpty(data.read('venues.list', { limit: 24 }), { items: [], cursor: null });
  const cards = places.filter((place) => place.cover && !place.sponsored && place.name.length < 11).slice(0, 5);
  const more = <Icon name="arrow" size={20} weight={2.4} />;
  return (
    <>
      <section className={b.hero}>
        <div className={`${s.wrap} ${b.heroIn}`}>
          <div className={b.words}>
            <h1>{t.title.split('\n').map((line) => <span key={line} className={b.line}>{line} </span>)}</h1>
            <p className={`${s.row} ${b.act}`}><a className={s.button} href="#start">{fill(t.start, { base: money(0, locale) })}{more}</a><a className={`${s.button} ${s.quiet}`} href="#ceny">{p.title}</a></p>
          </div>
          <div className={b.turn} data-spin={JSON.stringify(FRAMES.map((frame) => frame.src))}>
            <Image src={front} alt={t.stand.title} loading="eager" fetchPriority="high" sizes="(min-width: 60rem) 44rem, 100vw" />
          </div>
          <div className={b.heroLow}>
            <p className={s.lead}>{t.lead}</p>
            <p className={s.small}>{fill(t.cost, { base: money(0, locale), pro: money(PRICES.pro.month, locale), days: TRIAL.days })}</p>
          </div>
        </div>
      </section>

      <section className={b.gives} aria-labelledby="dostajesz">
        <div className={s.wrap}>
          <h2 id="dostajesz">{t.scene.title}</h2>
          <ul role="list" className={b.list}>
            {t.scene.items.map((item, i) => (
              <li key={item.word} {...barwa(GIVES[i] ?? 92)}><h3>{fill(item.word, { fee: PRICES.bookingFeePercent })}</h3><p>{fill(item.body, { fee: PRICES.bookingFeePercent })}</p></li>
            ))}
          </ul>
        </div>
      </section>

      {cards.length > 2 && (
        <section className={b.cards} {...barwa(303)} aria-labelledby="wizytowka">
          <div className={`${s.wrap} ${b.cardsIn}`}>
            <div className={s.stack}><h2 id="wizytowka">{t.card.title}</h2><p className={s.lead}>{t.card.body}</p></div>
            <Wizytowki places={cards} locale={locale} />
          </div>
        </section>
      )}

      <section className={`${s.wrap} ${b.begin}`} aria-labelledby="start">
        <h2 id="start">{flat(t.begin.title)}</h2>
        <ol role="list" className={b.steps}>
          {t.begin.steps.map((step, i) => (
            <li key={step.word}><span aria-hidden="true">{i + 1}</span><div><h3>{step.word}</h3><p>{fill(step.body, { stand: money(PRICES.stand.one, locale) })}</p></div></li>
          ))}
        </ol>
        <div className={b.show}><a className={s.button} href={start.href}>{start.word}<Icon name="arrow" size={17} weight={2.2} /></a><p>{start.how}</p></div>
      </section>

      <section className={b.white} aria-labelledby="ceny">
        <div className={s.wrap}>
          <h2 id="ceny" className={b.big}>{p.title}</h2>
          <ul role="list" className={b.plans}>
            {PLAN_IDS.map((id) => {
              const year = id === 'base' ? null : PRICES[id].year;
              const lines = [fill(p.lines.offers, { n: count(PLANS[id].activeOffers, locale) }), fill(p.lines.days, { n: PLANS[id].resultsDays }), fill(p.lines.team, { n: PLANS[id].team }), ...(PLANS[id].bookings ? [p.rows.bookings] : []), ...(PLANS[id].sponsored ? [p.rows.sponsored] : [])];
              return (
                <li key={id} className={b.plan} data-main={id === 'pro' ? '' : undefined}>
                  <div className={b.planTop}><h3>{p[id].name}</h3><p className={b.price}>{money(month[id], locale)}</p></div>
                  <p className={`${s.small} ${s.muted} ${b.per}`}>{id === 'base' ? p.free : p.perMonth}{year !== null && <>, {fill(p.orYear, { price: money(year, locale) })}</>}</p>
                  <p>{fill(p[id].body, { offers: PLANS[id].activeOffers, days: PLANS[id].resultsDays })}</p>
                  <ul role="list">{lines.map((line) => <li key={line}><Icon name="check" size={15} weight={2.4} />{line}</li>)}</ul>
                  {id === 'pro' && <p className={b.trial}>{fill(p.trial, { days: TRIAL.days })}</p>}
                </li>
              );
            })}
          </ul>
          <div className={b.notes}>
            <p className={b.founder}>{fill(p.founder, { places: PRICES.founder.places, price: money(PRICES.founder.month, locale), months: PRICES.founder.months })}</p>
            <p className={s.muted}>{p.pay} {p.vat}</p>
          </div>
          <details className={s.faq}>
            <summary>{p.table}</summary>
            <div className={s.scroll} tabIndex={0} role="region" aria-label={p.table}>
              <table className={s.table}>
                <thead><tr><td />{PLAN_IDS.map((id) => <th key={id} scope="col">{p[id].name}</th>)}</tr></thead>
                <tbody>
                  {rows.map(([label, cell]) => (
                    <tr key={label}><th scope="row">{label}</th>{PLAN_IDS.map((id) => <td key={id}>{cell(id)}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      </section>

      <section className={`${s.wrap} ${b.calc}`} aria-labelledby="policz">
        <fieldset className={b.sums}>
          <div className={b.ask}>
            <h2 id="policz">{flat(t.calc.title)}</h2>
            <p className={s.lead} id="ile">{t.calc.ask}</p>
          </div>
          {LEFT.map((zl) => <input key={zl} className={b.radio} type="radio" name="zostaje" id={`zl${zl}`} value={zl} defaultChecked={zl === 20} aria-describedby="ile" />)}
          <div className={b.choice}>{LEFT.map((zl) => <label key={zl} htmlFor={`zl${zl}`}>{money(zl * 100, locale)}</label>)}</div>
          <div className={b.results} role="status">
            {LEFT.map((zl) => {
              const guests = Math.ceil(PRICES.pro.month / (zl * 100));
              const form = new Intl.PluralRules(locale).select(guests);
              return <p key={zl} className={b.result}>{guests} <span>{t.calc.guests[form === 'one' ? 0 : form === 'few' ? 1 : 2]}</span></p>;
            })}
          </div>
          <div className={b.sumsLow}>
            <p>{fill(t.calc.result, { price: money(PRICES.pro.month, locale) })}</p>
            <p className={s.muted}>{fill(t.calc.honest, { days: TRIAL.days })}</p>
          </div>
        </fieldset>
      </section>

      <section className={b.standOut} aria-labelledby="stojak">
        <div className={`${s.wrap} ${b.stand}`}>
          <Image src={FRAMES[2] ?? front} alt="" sizes="(min-width: 60rem) 34rem, 80vw" />
          <div>
            <h2 id="stojak">{t.stand.title}</h2>
            <p className={b.standPrice}>{money(PRICES.stand.one, locale)}</p>
            <p className={s.lead}>{fill(t.stand.body, { one: money(PRICES.stand.one, locale), three: money(PRICES.stand.three, locale), courier: money(PRICES.stand.courier, locale) })}</p>
          </div>
        </div>
      </section>

      <section className={`${s.wrap} ${b.rules}`} aria-labelledby="zasady">
        <h2 id="zasady">{t.rules.title}</h2>
        <div>
          <div>{t.rules.items.map((item) => <details key={item.q} className={s.faq}><summary>{item.q}</summary><p>{item.a}</p></details>)}</div>
          <p><a className={s.textLink} href={localePath(locale, '/umowa-dla-lokali')}>{t.terms}</a></p>
        </div>
      </section>

      {contactEmail && (
        <section className={`${s.wrap} ${b.contact}`} aria-labelledby="kontakt">
          <div className={s.block}>
            <div className={s.stack}><h2 id="kontakt">{t.form.title}</h2><p className={s.muted}>{t.form.lead}</p></div>
            <div><LeadForm locale={locale} copy={t.form} email={contactEmail} /></div>
          </div>
        </section>
      )}
    </>
  );
}
