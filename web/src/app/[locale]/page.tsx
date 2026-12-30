import type { CSSProperties } from 'react';
import type { Metadata } from 'next';
import Image from 'next/image';
import { pickText, type VenueCard } from '@tapi/api/contract';
import { CITY, POINTS, VENUE_KINDS } from '@tapi/config/business';
import { Icon, type IconName } from '@tapi/kit/icons';
import city from '@/assets/miasto.svg';
import dark from '@/assets/stojak/jasny.webp';
import stand from '@/assets/stojak/las.webp';
import firm from '@/assets/stojak/kobalt-22.webp';
import { Skyline } from '@/components/Drawings';
import { CouponScreen, Discover, Phone, PlaceScreen, Scanner } from '@/components/Phone';
import { Picture } from '@/components/Picture';
import { common } from '@/copy/common';
import { home as copy } from '@/copy/home';
import { spotsOf } from '@/lib/city';
import { data, menuOf, orEmpty, standOf, venueBy } from '@/lib/data';
import { appUrl, inStores } from '@/lib/env';
import { openShort, plural } from '@/lib/format';
import { fill, localePath } from '@/lib/i18n';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LocaleParams } from '@/lib/page';
import m from '@/styles/home.module.css';
import s from '@/styles/site.module.css';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  return pageMeta({ locale, path: '/', ...copy[locale].meta });
}

const Lines = ({ children }: { children: string }) => children.split('\n').map((line, i) => <span key={line} className={m.line}>{i > 0 && ' '}{line}</span>);
const nth = (i: number, more: Record<string, string | number> = {}) => ({ '--n': i, ...more }) as CSSProperties;

/** The name on the photographs of the stand (scripts/stand.mjs): the phone beside it opens the same place. */
const ON_STAND = 'zorzyk';
/** The places of a sample day, in the order of its hours. Whatever the city does not have is left out. */
const DAY: { kinds: VenueCard['kind'][]; time: string; icon: IconName }[] = [
  { kinds: ['cafe'], time: '10:00', icon: 'cup' }, { kinds: ['sweets'], time: '13:30', icon: 'cake' },
  { kinds: ['restaurant'], time: '18:00', icon: 'fork' }, { kinds: ['club', 'bar', 'shop'], time: '20:30', icon: 'music' },
];
/** Who voted for what on the drawing of an evening: first letters, no real people. */
const VOTES: { letter: string; tone: string }[][] = [[{ letter: 'K', tone: 'sky' }], [{ letter: 'O', tone: 'amber' }, { letter: 'M', tone: 'pink' }, { letter: 'T', tone: 'action' }], [{ letter: 'J', tone: 'lime' }]];

export default async function Home({ params }: LocaleParams) {
  const locale = await localeOf(params);
  const t = copy[locale];
  const [{ items: all }, { items: events }] = await Promise.all([
    orEmpty(data.read('venues.list', { limit: 12 }), { items: [], cursor: null }),
    orEmpty(data.read('events.list', { limit: 3 }), { items: [], cursor: null }),
  ]);
  const places = [...all].sort((a, b) => Number(b.open.open) - Number(a.open.open));
  const pictured = places.filter((place) => place.cover && place.name.length < 13);
  // The scene is played by a real place: its picture, its menu, its offer.
  const star = places.find((place) => place.slug === ON_STAND) ?? pictured.find((place) => place.offer && !place.sponsored) ?? places[0] ?? null;
  const venue = star && (await orEmpty(venueBy(star.slug), null));
  const menu = venue ? await orEmpty(menuOf(venue), []) : [];
  const deal = star?.offer?.title ?? venue?.offers[0]?.title;
  const offer = deal ? pickText(deal, locale) : '';
  const sample = star && localePath(locale, standOf(star.slug) ?? `/v/${star.slug}`);
  const go = appUrl ? { href: appUrl, word: t.start } : sample ? { href: sample, word: t.show } : null;
  const button = go && <a className={s.button} href={go.href}>{go.word}<Icon name="arrow" size={17} weight={2.2} /></a>;
  const spots = spotsOf([...pictured, ...places], 7);
  const taken = new Set<string>();
  const day = DAY.flatMap(({ kinds, time, icon }, i) => {
    const place = pictured.find((one) => kinds.includes(one.kind) && !taken.has(one.id));
    if (!place) return [];
    taken.add(place.id);
    return [{ place, time, icon, what: t.plan.stops[i] ?? '' }];
  });
  const evening = pictured.filter((place) => ['restaurant', 'club', 'bar'].includes(place.kind)).slice(0, 3);

  return (
    <>
      <section className={m.hero}>
        <div className={`${s.wrap} ${m.heroIn}`}>
          <div className={m.words}>
            <h1><Lines>{t.title}</Lines></h1>
            <p className={s.lead}>{t.lead}</p>
            <div className={m.start}>{button}{appUrl && <span className={s.small}>{t.hint}</span>}</div>
          </div>
          <div className={m.figure}>
            <Phone className={m.heroPhone}><Discover places={pictured.slice(0, 3)} events={events} locale={locale} /></Phone>
            <Image className={m.heroStand} src={stand} alt="" sizes="(min-width: 60rem) 26rem, 60vw" loading="eager" />
          </div>
        </div>
        <div className={m.sky}><Skyline /></div>
      </section>

      <section className={m.night} data-night="" aria-label={t.tap.title}>
        <div className={m.scene} data-scene="steps">
          <div className={m.pin}>
            <div className={`${s.wrap} ${m.sceneIn}`}>
              <h2 className={m.three}>{t.tap.lines.map((line, i) => <span key={line} data-p="" style={nth(i)}>{line} </span>)}</h2>
              <div className={m.stage} aria-hidden="true">
                <div className={m.sceneStand} data-p="">
                  <Image src={dark} alt="" sizes="(min-width: 60rem) 32rem, 70vw" />
                  {[0, 1, 2].map((i) => <i key={i} data-p="" style={nth(i)} />)}
                </div>
                <Phone className={m.scenePhone} moves>
                  <div className={m.under} data-day=""><PlaceScreen venue={venue} menu={menu} offer={offer} locale={locale} /></div>
                  <div className={m.scan} data-p=""><Scanner locale={locale} /></div>
                  <div className={m.done} data-day="" data-p=""><CouponScreen venue={venue} offer={offer} locale={locale} /></div>
                </Phone>
              </div>
            </div>
          </div>
        </div>
        <p className={`${s.wrap} ${m.after}`}>{fill(t.tap.body, { visit: POINTS.visit, both: POINTS.visit + POINTS.firstVisit })}</p>
      </section>

      <section id="miejsca" className={`${s.wrap} ${m.city}`} aria-labelledby="mapa">
        <div className={m.head}><h2 id="mapa"><Lines>{t.see.title}</Lines></h2><p className={s.lead}>{t.see.body}</p></div>
        {spots.length > 0 && (
          <div className={m.map} data-in="" aria-hidden="true">
            <div className={m.land}>
              <Image className={m.fog} src={city} alt="" unoptimized />
              {spots.map(({ place, x, y, wide }, i) => (
                <span key={place.id} className={m.clear} data-wide={wide ? '' : undefined} style={nth(i, { '--x': x.toFixed(4), '--y': y.toFixed(4) })}><Image src={city} alt="" unoptimized /></span>
              ))}
              {spots.map(({ place, x, y, wide, left }, i) => (
                <span key={place.id} className={m.spot} data-left={left ? '' : undefined} data-wide={wide ? '' : undefined} style={nth(i, { '--x': x.toFixed(4), '--y': y.toFixed(4) })}><span><Picture photo={place.cover} alt="" sizes="72px" /><b>{place.name}</b></span></span>
              ))}
            </div>
          </div>
        )}
        {places.length === 0 ? <p className={s.lead}>{t.see.empty}</p> : (
          <ul role="list" className={m.places} data-row="" aria-label={t.see.label} tabIndex={0}>
            {places.map((place) => (
              <li key={place.id}>
                <a href={localePath(locale, `/v/${place.slug}`)} style={{ viewTransitionName: `v-${place.slug}` }}>
                  <span className={m.thumb}><Picture photo={place.cover} alt="" sizes="96px" /></span>
                  <span className={m.placeWords}>
                    <b>{place.name}</b>
                    <span>{VENUE_KINDS[place.kind][locale]}{place.sponsored && ` · ${common[locale].sponsored}`}</span>
                    <span data-open={place.open.open}>{openShort(place.open, CITY.timezone, common[locale].open)}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={m.day} aria-labelledby="dzien">
        <div className={s.wrap}>
          <div className={m.head}>
            <h2 id="dzien"><Lines>{t.plan.title}</Lines></h2>
            <div className={s.stack}>
              <p className={s.lead}>{t.plan.body}</p>
              <dl className={m.asks}>{t.plan.asks.map(([ask, answer]) => <div key={ask}><dt>{ask}</dt><dd>{answer}</dd></div>)}</dl>
            </div>
          </div>
          {day.length > 2 && (
            <figure className={m.trip} data-in="">
              <svg className={m.way} viewBox="0 0 1200 460" fill="none" aria-hidden="true" preserveAspectRatio="none">
                <mask id="droga" maskUnits="userSpaceOnUse" x="-20" y="-20" width="1240" height="500"><path d="M96 366C300 366 262 96 440 96s170 236 360 236 190-256 330-256" pathLength="100" stroke="#fff" strokeWidth="40" data-line="" style={{ '--long': '2.2s', '--wait': '0.2s' } as CSSProperties} /></mask>
                <path mask="url(#droga)" d="M96 366C300 366 262 96 440 96s170 236 360 236 190-256 330-256" stroke="var(--acct)" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="7 10" vectorEffect="non-scaling-stroke" />
              </svg>
              <ol role="list" className={m.stops}>
                {day.map(({ place, time, icon, what }, i) => (
                  <li key={place.id} style={nth(i)}>
                    <span className={m.node} data-pop="" style={{ '--wait': `${0.3 + i * 0.55}s` } as CSSProperties}><Icon name={icon} size={24} weight={1.7} /></span>
                    <div className={m.stop} data-rise="" style={{ '--wait': `${0.45 + i * 0.55}s` } as CSSProperties}>
                      <Picture photo={place.cover} alt="" sizes="(min-width: 60rem) 260px, 120px" />
                      <p><time>{time}</time><b>{what}</b><span>{place.name}</span></p>
                    </div>
                  </li>
                ))}
              </ol>
              <figcaption className={s.small}>{t.plan.sample}</figcaption>
            </figure>
          )}
        </div>
      </section>

      <section className={`${s.wrap} ${m.friends}`} aria-labelledby="znajomi">
        <div className={m.friendsWords}><h2 id="znajomi"><Lines>{t.friends.title}</Lines></h2><p className={s.lead}>{t.friends.body}</p></div>
        {evening.length === 3 && (
          <div className={m.vote} data-in="" aria-hidden="true">
            {evening.map((place, i) => (
              <div key={place.id} className={m.choice} data-won={i === 1 ? '' : undefined}>
                <Picture photo={place.cover} alt="" sizes="(min-width: 60rem) 20rem, 34vw" />
                {i === 1 && <span className={m.won}><Icon name="check" size={16} weight={2.6} />{t.friends.won}</span>}
                <div className={m.choiceLow}>
                  <b>{place.name}</b>
                  <span>{plural(VOTES[i]?.length ?? 0, locale, t.friends.votes)}</span>
                  <div className={m.faces}>{VOTES[i]?.map(({ letter, tone }, j) => <i key={letter} data-tone={tone} data-pop="" style={{ '--wait': `${0.3 + (i === 1 ? j * 0.3 : 0.45 + i * 0.12)}s` } as CSSProperties}>{letter}</i>)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={s.wrap}>
        <a className={m.door} data-world="biz" href={localePath(locale, '/dla-lokali')}>
          <span className={m.doorWords}>
            <h2>{t.venue.title}</h2>
            <span className={m.doorBody}>{t.venue.body}</span>
            <span className={m.doorLink}>{t.venue.link}<Icon name="arrow" size={18} weight={2.2} /></span>
          </span>
          <Image className={m.doorStand} src={firm} alt="" sizes="(min-width: 60rem) 34rem, 80vw" />
        </a>
      </section>

      <section className={`${s.wrap} ${m.ask}`} aria-labelledby="pytania">
        <h2 id="pytania">{t.ask.title}</h2>
        <div>
          <div>{t.ask.items.map((item) => <details key={item.q} className={s.faq}><summary>{item.q}</summary><p>{item.a}</p></details>)}</div>
          <p><a className={s.textLink} href={localePath(locale, '/pomoc')}>{t.ask.more}</a></p>
        </div>
      </section>

      <section className={`${s.wrap} ${m.end}`}>
        <h2><Lines>{t.end.title}</Lines></h2>
        {button}
        <p className={s.muted}>{inStores ? t.end.stores : appUrl ? t.end.soon : t.end.plain}</p>
      </section>
      <div className={m.horizon} data-in=""><Skyline /></div>
    </>
  );
}
