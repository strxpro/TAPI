import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import type { PlanId } from '@tapi/api/contract';
import { LeadForm } from '@/components/LeadForm';
import { Squeeze, type Tile } from '@/components/Squeeze';
import { Word } from '@/components/Word';
import { venues as copy } from '@/copy/venues';
import { data } from '@/lib/data';
import { appUrl, contactEmail } from '@/lib/env';
import { count, money } from '@/lib/format';
import { fill, localePath } from '@/lib/i18n';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LocaleParams } from '@/lib/page';
import s from '@/styles/site.module.css';
import b from '@/styles/biz.module.css';
import { PLANS, PRICES, TRIAL } from '@tapi/config/business';
import { groundOf } from '@tapi/theme/tokens';

/** The bars of the browser take the colour of this world. */
export const viewport: Viewport = {
  themeColor: (['light', 'dark'] as const).map((look) => ({ media: `(prefers-color-scheme: ${look})`, color: groundOf('biz', look)[0] })),
};

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const { title, description } = copy[locale].meta;
  return pageMeta({ locale, path: '/dla-lokali', title, description: fill(description, { base: money(0, locale), pro: money(PRICES.pro.month, locale) }) });
}

const PLAN_IDS: readonly PlanId[] = ['base', 'pro', 'vip'];
const SCENE_TONES = ['number', 'card', 'yes', 'open'];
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
  const scene: Tile[] = t.scene.items.map((item, i) => {
    const word = fill(item.word, { fee: PRICES.bookingFeePercent });
    return {
      key: item.word, tone: SCENE_TONES[i] ?? 'block',
      body: (
        <span className={b.does}>
          <span className={b.doesWord}><Word ratio={word.length > 3 ? 1.05 : 1.15} wide={0.72}>{word}</Word></span>
          <span className={b.doesBody}>{fill(item.body, { fee: PRICES.bookingFeePercent })}</span>
        </span>
      ),
    };
  });
  return (
    <>
      <section className={b.hero} data-scene="" style={{ viewTransitionName: 'biz' }}>
        <h1><Word ratio={0.98} wide={2.5} dot=".">{t.title}</Word></h1>
        <p className={s.lead}>{t.lead}</p>
        <p className={s.row}><a className={s.button} href="#start">{fill(t.start, { base: money(0, locale) })}</a><a className={`${s.button} ${s.quiet}`} href="#ceny">{p.title}</a></p>
        <p className={b.cost}>{fill(t.cost, { base: money(0, locale), pro: money(PRICES.pro.month, locale), days: TRIAL.days })}</p>
      </section>

      <section aria-label={t.scene.title}>
        <Squeeze tiles={scene} small={{ rows: [1, 1, 1, 1], along: 'rows', open: 1.25 }} wide={{ rows: [4], along: 'items', open: 1.7 }} label={t.scene.title} />
      </section>

      <section className={b.calc} data-tone="card" aria-labelledby="policz">
        <h2 id="policz"><Word ratio={1.9} wide={1.75}>{t.calc.title}</Word></h2>
        <fieldset className={b.sums}>
          <legend className={s.lead}>{t.calc.ask}</legend>
          {LEFT.map((zl) => <input key={zl} className={b.radio} type="radio" name="zostaje" id={`zl${zl}`} value={zl} defaultChecked={zl === 20} />)}
          <div className={b.choice}>{LEFT.map((zl) => <label key={zl} htmlFor={`zl${zl}`}>{money(zl * 100, locale)}</label>)}</div>
          <div className={b.results} role="status">
            {LEFT.map((zl) => {
              const guests = Math.ceil(PRICES.pro.month / (zl * 100));
              const form = new Intl.PluralRules(locale).select(guests);
              return (
                <p key={zl} className={b.result}>
                  <Word ratio={2.1} wide={2.7}>{`${guests} ${t.calc.guests[form === 'one' ? 0 : form === 'few' ? 1 : 2]}`}</Word>
                </p>
              );
            })}
          </div>
          <p className={s.lead}>{fill(t.calc.result, { price: money(PRICES.pro.month, locale) })}</p>
          <p>{fill(t.calc.honest, { days: TRIAL.days })}</p>
        </fieldset>
      </section>

      <section className={b.prices} aria-labelledby="ceny">
        <h2 id="ceny" className={b.title}><Word ratio={2.4} wide={5}>{p.title}</Word></h2>
        <ul role="list" className={b.plans}>
          {PLAN_IDS.map((id) => {
            const year = id === 'base' ? null : PRICES[id].year;
            return (
              <li key={id} className={b.plan} data-tone={id === 'pro' ? 'number' : id === 'vip' ? 'yes' : 'card'}>
                <h3>{p[id].name}</h3>
                <p className={b.price}><Word ratio={1.75} wide={id === 'pro' ? 1.5 : 1.2}>{money(month[id], locale).replace('\u00a0', ' ')}</Word></p>
                <div className={s.tight}>
                  <p><strong>{id === 'base' ? p.free : p.perMonth}{year !== null && <>, {fill(p.orYear, { price: money(year, locale) })}</>}</strong></p>
                  <p>{fill(p[id].body, { offers: PLANS[id].activeOffers, days: PLANS[id].resultsDays })}</p>
                  {id === 'pro' && <p>{fill(p.trial, { days: TRIAL.days })}</p>}
                </div>
              </li>
            );
          })}
        </ul>
        <div className={b.notes}>
          <p className={s.lead}>{fill(p.founder, { places: PRICES.founder.places, price: money(PRICES.founder.month, locale), months: PRICES.founder.months })}</p>
          <p>{p.pay} {p.vat}</p>
        </div>
        <details className={s.faq} data-tone="block">
          <summary>{p.table}</summary>
          <div className={`${s.scroll} ${b.table}`} tabIndex={0} role="region" aria-label={p.table}>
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
      </section>

      <section className={b.stand} data-tone="number" data-scene="" aria-labelledby="stojak">
        <div className={b.arch} aria-hidden="true"><Word ratio={1.5} dot="i">tapi</Word></div>
        <div className={s.section}>
          <h2 id="stojak"><Word ratio={2.7} wide={2.7}>{t.stand.title}</Word></h2>
          <p className={b.standPrice}><Word ratio={2.7} wide={2.7}>{money(PRICES.stand.one, locale).replace('\u00a0', ' ')}</Word></p>
          <p className={s.lead}>{fill(t.stand.body, { one: money(PRICES.stand.one, locale), three: money(PRICES.stand.three, locale), courier: money(PRICES.stand.courier, locale) })}</p>
        </div>
      </section>

      <section className={b.rules} aria-labelledby="zasady">
        <h2 id="zasady" className={b.title}><Word ratio={2.7} wide={5}>{t.rules.title}</Word></h2>
        <div>
          {t.rules.items.map((item) => (
            <details key={item.q} className={s.faq} data-tone="card"><summary>{item.q}</summary><p>{item.a}</p></details>
          ))}
        </div>
        <p className={b.title}><a className={s.textLink} href={localePath(locale, '/umowa-dla-lokali')}>{t.terms}</a></p>
      </section>

      <section className={b.begin} data-tone="number" aria-labelledby="start">
        <h2 id="start"><Word ratio={1.75} wide={3.2}>{t.begin.title}</Word></h2>
        <ol role="list" className={b.steps}>
          {t.begin.steps.map((step, i) => (
            <li key={step.word} className={b.step}>
              <span className={b.stepNumber} aria-hidden="true">{i + 1}</span>
              <div className={s.tight}><h3>{step.word}</h3><p>{fill(step.body, { stand: money(PRICES.stand.one, locale) })}</p></div>
            </li>
          ))}
        </ol>
        {appUrl && (
          <div className={b.beginLow}>
            <a className={`${s.button} ${b.beginButton}`} href={`${appUrl.replace(/\/+$/, '')}/#/firma`}>{sample ? t.begin.demo : t.begin.app}</a>
            <p>{sample ? t.begin.demoHow : t.begin.appHow}</p>
          </div>
        )}
      </section>

      {contactEmail && (
        <section className={`${s.block} ${b.contact}`} data-tone="card" aria-labelledby="kontakt">
          <h2 id="kontakt">{t.form.title}</h2>
          <div className={s.section}>
            <p>{t.form.lead}</p>
            <LeadForm locale={locale} copy={t.form} email={contactEmail} />
          </div>
        </section>
      )}
    </>
  );
}
