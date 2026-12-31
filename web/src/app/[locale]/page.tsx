import type { CSSProperties } from 'react';
import type { Metadata } from 'next';
import type { VenueCard } from '@tapi/api/contract';
import { CITY, VENUE_KINDS } from '@tapi/config/business';
import { Icon } from '@tapi/kit/icons';
import { Miasto, type Slide } from '@/components/Miasto';
import { Okno } from '@/components/Okno';
import { PokazApki } from '@/components/PokazApki';
import { Rzecz } from '@/components/Rzecz';
import { Wizytowki } from '@/components/Wizytowki';
import { Znak } from '@/components/Znak';
import { common } from '@/copy/common';
import { home as copy } from '@/copy/home';
import { barwa } from '@/lib/barwa';
import { data, orEmpty } from '@/lib/data';
import { appUrl, inStores } from '@/lib/env';
import { openShort } from '@/lib/format';
import { localePath } from '@/lib/i18n';
import { pageMeta } from '@/lib/meta';
import { localeOf, type LocaleParams } from '@/lib/page';
import { DZIALY, longest, type RzeczId } from '@/lib/rzeczy';
import { chosen, inOrder } from '@/lib/wybrane';
import m from '@/styles/home.module.css';
import s from '@/styles/site.module.css';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  return pageMeta({ locale, path: '/', ...copy[locale].meta });
}

const Lines = ({ children }: { children: string }) => children.split('\n').map((line, i) => <span key={line}>{i > 0 && ' '}{line}</span>);

/** What stands on each of the four papers, and their hues. */
const PAPERS: { hue: number; thing: RzeczId }[] = [{ hue: 232, thing: 'rower' }, { hue: 92, thing: 'burger' }, { hue: 303, thing: 'kapelusz' }, { hue: 355, thing: 'tort' }];

export default async function Home({ params }: LocaleParams) {
  const locale = await localeOf(params);
  const t = copy[locale];
  const { items: all } = await orEmpty(data.read('venues.list', { limit: 24 }), { items: [], cursor: null });
  const places = inOrder(all);
  const stars = chosen(places, 5);
  const more = <Icon name="arrow" size={20} weight={2.4} />;
  const button = <a className={s.button} href={appUrl ?? '#pokaz-aplikacji'}>{appUrl ? t.start : t.show}{more}</a>;
  const kindOf = (place: VenueCard): string => `${VENUE_KINDS[place.kind][locale]}, ${openShort(place.open, CITY.timezone, common[locale].open)}`;
  const slides: Slide[] = stars.map((place, i) => ({
    id: place.id, name: place.name, note: openShort(place.open, CITY.timezone, common[locale].open), href: localePath(locale, `/v/${place.slug}`), paint: barwa(place).style,
    window: <Okno photo={place.cover} kind={place.kind} shape="okno" sizes="(min-width: 48rem) 36rem, 60vw" first={i === 0} />,
    sign: <Znak venue={place} size={40} />,
  }));
  const shelves = DZIALY.map((shelf) => ({ ...shelf, places: places.filter((place) => (shelf.kinds as readonly string[]).includes(place.kind)) }));
  const open = Math.max(0, shelves.findIndex((shelf) => shelf.places.length > 0));

  return (
    <>
      <Miasto slides={slides} em={Math.max(1, ...stars.map((place) => longest(place.name)))} title={<Lines>{t.title}</Lines>} words={{ pick: t.pick, enter: t.enter }}>
        <p>{t.lead}</p>
        {button}
        {appUrl && <span className={s.small}>{t.hint}</span>}
      </Miasto>

      <section id="miejsca" className={m.cats} aria-labelledby="ochota">
        <h2 id="ochota" className={s.wrap}><Lines>{t.see.title}</Lines></h2>
        {shelves.map(({ id }, i) => <input key={id} className={m.pick} type="radio" name="dzial" id={`d-${id}`} defaultChecked={i === open} aria-label={t.see.kinds[id]} />)}
        <div className={`${s.wrap} ${m.shelf}`}>
          <div className={m.tabs}>
            {shelves.map(({ id, hue, thing }) => (
              <label key={id} className={m.tab} htmlFor={`d-${id}`} {...barwa(hue)}>
                <span className={m.tabThing}><Rzecz id={thing} sizes="(min-width: 60rem) 180px, 18vw" /></span>
                <span className={m.tabName}>{t.see.kinds[id]}</span>
              </label>
            ))}
          </div>
        </div>
        <div className={m.panels}>
          {shelves.map(({ id, hue, places: here }) => (
            <div key={id} className={m.panel} {...barwa(hue)}>
              <div className={s.wrap}>
                {here.length === 0 ? <p className={m.nobody}>{t.see.nobody}</p> : (
                  <ul role="list" className={m.places} aria-label={t.see.kinds[id]}>
                    {here.map((place) => (
                      <li key={place.id}>
                        <a className={m.place} href={localePath(locale, `/v/${place.slug}`)} style={{ '--size': `min(2.625rem, ${(50 / longest(place.name)).toFixed(1)}vw)` } as CSSProperties}>
                          <Okno photo={place.cover} kind={place.kind} sizes="(min-width: 60rem) 144px, 84px" />
                          <span><b>{place.name}</b><span>{kindOf(place)}{place.sponsored && ` · ${common[locale].sponsored}`}</span></span>
                          {more}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="pokaz-aplikacji" className={m.play} aria-label={t.play.title.replace('\n', ' ')}>
        <div className={s.wrap}><PokazApki places={stars} locale={locale} title={<h2><Lines>{t.play.title}</Lines></h2>} /></div>
      </section>

      <section className={m.stack}>
        <ol role="list" className={s.wrap}>
          {t.papers.map(({ word, body }, i) => {
            const { hue, thing } = PAPERS[i] ?? { hue: 5, thing: 'rower' as const };
            const { style, ...dressed } = barwa(hue);
            return (
              <li key={word} className={m.paper} {...dressed} style={{ ...style, '--n': i, '--em': longest(word) } as CSSProperties}>
                <h2>{word}</h2>
                <Rzecz id={thing} sizes="(min-width: 60rem) 34rem, 56vw" />
                <p>{body}</p>
              </li>
            );
          })}
        </ol>
      </section>

      <section className={m.sun} {...barwa(92)}>
        <div className={`${s.wrap} ${m.sunIn}`}>
          <div className={m.sunWords}>
            <h2>{t.venue.title}</h2>
            <p>{t.venue.body}</p>
            <a className={s.button} href={localePath(locale, '/dla-lokali')}>{t.venue.link}{more}</a>
          </div>
          <Wizytowki places={stars.slice(0, 5)} locale={locale} />
        </div>
      </section>

      <section className={`${s.wrap} ${m.ask}`} aria-labelledby="pytania">
        <h2 id="pytania">{t.ask.title}</h2>
        <div>
          {t.ask.items.map((item) => <details key={item.q} className={s.faq}><summary>{item.q}</summary><p>{item.a}</p></details>)}
          <p className={s.after}><a className={s.textLink} href={localePath(locale, '/pomoc')}>{t.ask.more}</a></p>
        </div>
      </section>

      <section className={m.end}>
        <div className={`${s.wrap} ${m.endIn}`}>
          <h2><Lines>{t.end.title}</Lines></h2>
          {button}
          <p>{inStores ? t.end.stores : appUrl ? t.end.soon : t.end.plain}</p>
        </div>
      </section>
    </>
  );
}
