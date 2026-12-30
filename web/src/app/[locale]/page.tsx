import type { Metadata } from 'next';
import { VenueCard } from '@/components/VenueCard';
import { home as copy } from '@/copy/home';
import { data, orEmpty } from '@/lib/data';
import { fill, localePath } from '@/lib/i18n';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LocaleParams } from '@/lib/page';
import s from '@/styles/site.module.css';
import { COUPON, POINTS } from '@tapi/config/business';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  return pageMeta({ locale, path: '/', ...copy[locale].meta });
}

export default async function Home({ params }: LocaleParams) {
  const locale = await localeOf(params);
  const t = copy[locale];
  const { items: places } = await orEmpty(data.read('venues.list', { limit: 12 }), { items: [], cursor: null });
  const numbers = { visit: POINTS.visit, first: POINTS.firstVisit, minutes: COUPON.minutes };
  return (
    <>
      <section className={s.stack}>
        <h1 className={s.hero}>{t.title}</h1>
        <p className={s.lead}>{t.lead}</p>
        <p className={s.row}><a className={s.button} href={localePath(locale, '/pobierz')}>{t.get}</a></p>
      </section>
      <section className={s.section} aria-labelledby="jak">
        <h2 id="jak">{t.steps.title}</h2>
        <ol role="list" className={s.grid}>
          {t.steps.items.map((step) => (
            <li key={step.title} className={s.card}><h3>{step.title}</h3><p>{fill(step.body, numbers)}</p></li>
          ))}
        </ol>
      </section>
      <section className={s.section} aria-labelledby="miejsca">
        <h2 id="miejsca">{t.places.title}</h2>
        {places.length === 0 && <p>{t.places.empty}</p>}
        <ul role="list" className={s.grid}>{places.map((venue) => <li key={venue.id}><VenueCard venue={venue} locale={locale} /></li>)}</ul>
      </section>
      <section className={s.section} aria-labelledby="miasto">
        <h2 id="miasto">{t.more.title}</h2>
        <ul role="list" className={s.grid}>
          {t.more.items.map((item) => <li key={item.title} className={s.card}><h3>{item.title}</h3><p>{item.body}</p></li>)}
        </ul>
      </section>
      <section className={s.stack} aria-labelledby="lokal">
        <h2 id="lokal">{t.venue.title}</h2>
        <p className={s.prose}>{t.venue.body}</p>
        <p><a className={`${s.button} ${s.quiet}`} href={localePath(locale, '/dla-lokali')}>{t.venue.link}</a></p>
      </section>
    </>
  );
}
