import type { Metadata } from 'next';
import { pickText } from '@tapi/api/contract';
import { FogMap } from '@/components/FogMap';
import { Phone } from '@/components/Phone';
import { placeTile } from '@/components/PlaceTile';
import { Squeeze } from '@/components/Squeeze';
import { Word } from '@/components/Word';
import { common } from '@/copy/common';
import { home as copy } from '@/copy/home';
import { data, menuOf, orEmpty, standOf, venueBy } from '@/lib/data';
import { appUrl, inStores } from '@/lib/env';
import { plural } from '@/lib/format';
import { fill, localePath } from '@/lib/i18n';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LocaleParams } from '@/lib/page';
import { wallPlans } from '@/lib/walls';
import m from '@/styles/home.module.css';
import s from '@/styles/site.module.css';
import { POINTS } from '@tapi/config/business';
import { toneFor } from '@tapi/theme/tokens';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  return pageMeta({ locale, path: '/', ...copy[locale].meta });
}

export default async function Home({ params }: LocaleParams) {
  const locale = await localeOf(params);
  const t = copy[locale];
  const { items } = await orEmpty(data.read('venues.list', { limit: 12 }), { items: [], cursor: null });
  // The first block a visitor sees is a place that is open now.
  const places = [...items].sort((a, b) => Number(b.open.open) - Number(a.open.open));
  // The scenes below are played by a real place: its menu, its offer, its colours.
  const star = places.find((place) => place.offer && !place.sponsored && place.name.length <= 6) ?? places.find((place) => place.offer) ?? places[0] ?? null;
  const venue = star && (await orEmpty(venueBy(star.slug), null));
  const menu = venue ? await orEmpty(menuOf(venue), []) : [];
  const tone = star ? toneFor(star.id) : 'pink';
  const sample = star && localePath(locale, standOf(star.slug) ?? `/v/${star.slug}`);
  const go = appUrl
    ? { href: appUrl, word: t.end.open, body: t.end.openBody }
    : sample ? { href: sample, word: t.end.show, body: t.end.showBody } : null;
  const pts = common[locale].points;
  return (
    <>
      <section className={m.hero} data-scene="">
        <h1><Word ratio={1.02} wide={2.3} dot="i">{t.title}</Word></h1>
        <div className={m.start}>
          <p className={s.lead}>{t.lead}</p>
          {go && <a className={s.button} href={go.href}>{t.start}</a>}
        </div>
      </section>

      <section id="miejsca" aria-label={t.places.label} data-scene="" className={m.city}>
        {places.length === 0 ? <p className={`${s.lead} ${m.pad}`}>{t.places.empty}</p> : (
          <Squeeze tiles={places.map((place, i) => placeTile(place, locale, i < 2))} {...wallPlans(places.length)} label={t.places.label}>
            <button type="button" className={m.ball} data-draw="" aria-label={`${t.places.draw}. ${t.places.drawHelp}`}>
              <span data-seat="" /><span className={m.ballWord}>{t.places.draw}</span>
            </button>
          </Squeeze>
        )}
      </section>

      <section className={`${m.scene} ${m.tap}`} data-scene="steps">
        <div className={m.pin}>
          <div className={m.say}>
            <h2><Word ratio={2.1} wide={1.9}>{t.tap.word}</Word></h2>
            <p className={s.lead}>{t.tap.body}</p>
          </div>
          <div className={m.play} aria-hidden="true">
            <div className={m.stand} data-tone="block"><Word ratio={1.5} dot="i">tapi</Word></div>
            <div className={m.phone}><Phone venue={venue} menu={menu} tone={tone} locale={locale} /></div>
          </div>
        </div>
      </section>

      <section className={`${m.scene} ${m.get}`} data-scene="steps">
        <div className={`${m.pin} ${m.full}`} data-tone={tone}>
          <div className={m.plus} aria-hidden="true"><Word ratio={1.15} wide={2.3}>{`+${POINTS.visit}`}</Word></div>
          <div className={m.stamp} aria-hidden="true">
            <span data-seat="" />
            <span className={m.stampWord}>{star && <Word ratio={2.4}>{star.name}</Word>}<span>{t.get.stamp}</span></span>
          </div>
          <div className={m.sayLow}>
            <h2><Word ratio={3.3} wide={3.3}>{t.get.word}</Word></h2>
            <p className={s.lead}>{fill(t.get.body, { visit: POINTS.visit, both: POINTS.visit + POINTS.firstVisit })}</p>
          </div>
          {star?.offer && (
            <div className={m.coupon}>
              <span className={m.couponName}><Word ratio={3.4} wide={3}>{pickText(star.offer.title, locale)}</Word></span>
              <span>{plural(star.offer.cost, locale, pts)}</span>
            </div>
          )}
        </div>
      </section>

      <section className={`${m.scene} ${m.see}`} data-scene="steps">
        <div className={`${m.pin} ${m.full}`} data-tone="block">
          <FogMap venues={places} />
          <div className={m.sayFog}>
            <h2><Word ratio={2.7} wide={2.7}>{t.see.word}</Word></h2>
            <p className={s.lead}>{t.see.body}</p>
          </div>
        </div>
      </section>

      <section className={m.end} data-scene="">
        {go && (
          <a className={m.go} href={go.href}>
            <span data-seat="" />
            <span className={m.goWord}><Word ratio={2.6}>{go.word}</Word></span>
          </a>
        )}
        <div className={s.tight}>
          {go && <p className={s.lead}>{go.body}</p>}
          <p>{inStores ? t.end.stores : t.end.soon}</p>
        </div>
      </section>

      <a className={m.door} data-tone="biz" href={localePath(locale, '/dla-lokali')} style={{ viewTransitionName: 'biz' }}>
        <span className={m.doorWord}><Word ratio={1.6} wide={3.4}>{t.venue.title}</Word></span>
        <span className={m.doorLow}><span>{t.venue.body}</span><span>{t.venue.link}</span></span>
      </a>
    </>
  );
}
