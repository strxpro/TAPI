import type { ReactNode } from 'react';
import { pickText, type EventCard, type Locale, type MenuSection, type VenueCard, type VenueDetail } from '@tapi/api/contract';
import { CITY, COUPON, VENUE_KINDS } from '@tapi/config/business';
import { Icon, type IconName } from '@tapi/kit/icons';
import { common } from '@/copy/common';
import { screens as copy } from '@/copy/screens';
import { money, openShort } from '@/lib/format';
import p from '@/styles/phone.module.css';
import { Picture } from './Picture';

/**
 * The phone of the site. Its screens are the owner's layout as live HTML, 390 points wide like a real phone and
 * scaled as a whole (`--k`), so they are sharp at any size and can move. Pictures: the words stand beside them.
 */
export const Phone = ({ children, className = '', moves }: { children: ReactNode; className?: string; moves?: boolean }) => (
  <div className={`${p.phone} ${className}`} data-p={moves ? '' : undefined} aria-hidden="true"><div className={p.glass}><div className={p.screen}>{children}</div></div></div>
);

const Bar = ({ icons, words, on }: { icons: readonly IconName[]; words: readonly string[]; on: number }) => (
  <div className={p.bar}>
    {icons.map((icon, i) => <span key={icon} className={i === on ? p.on : undefined}><Icon name={icon} size={i === on ? 22 : 19} /><i>{words[i]}</i></span>)}
  </div>
);
const Avatar = ({ letter }: { letter: string }) => (
  <span className={p.avatar}>
    <svg viewBox="0 0 56 56" fill="none"><circle cx="28" cy="28" r="26" stroke="var(--soft)" strokeWidth="2.6" /><circle cx="28" cy="28" r="26" pathLength="100" stroke="var(--accl)" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="62 100" transform="rotate(-90 28 28)" /></svg>
    <b>{letter}</b>
  </span>
);
const GUEST = ['search', 'map', 'scan', 'people', 'user'] as const;

interface City { places: VenueCard[]; events: EventCard[]; locale: Locale }
export function Discover({ places, events, locale }: City) {
  const t = copy[locale];
  return (
    <div className={p.page}>
      <Avatar letter="G" />
      <p className={p.eyebrow}>{t.now}</p>
      <p className={p.title}>{t.hello}</p>
      <div className={p.search}><span><Icon name="search" size={17} />{t.search}</span><span><Icon name="filter" size={18} /></span></div>
      <div className={p.planner}><span><b>{t.plan}</b><i>{t.planBody}</i></span><span className={p.go}><Icon name="arrow" size={15} weight={2.4} /></span></div>
      <p className={p.heading}>{t.today}</p>
      <div className={p.cards}>
        {events.map((event) => (
          <div key={event.id} className={p.event}>
            <div className={p.eventPhoto}><Picture photo={event.cover} alt="" sizes="220px" /><span>{new Intl.DateTimeFormat('pl', { timeZone: CITY.timezone, hour: '2-digit', minute: '2-digit' }).format(new Date(event.startsAt))}</span></div>
            <b>{pickText(event.title, locale)}</b><i>{event.place.name}</i>
          </div>
        ))}
      </div>
      <p className={p.heading}>{t.near}</p>
      {places.map((place) => <PlaceRow key={place.id} place={place} locale={locale} />)}
      <Bar icons={GUEST} words={t.tabs} on={0} />
    </div>
  );
}
const PlaceRow = ({ place, locale }: { place: VenueCard; locale: Locale }) => (
  <div className={p.row}>
    <div className={p.rowPhoto}><Picture photo={place.cover} alt="" sizes="80px" /></div>
    <span><b>{place.name}</b><i>{VENUE_KINDS[place.kind][locale]}</i><em>{openShort(place.open, CITY.timezone, common[locale].open)}</em></span>
    <Icon name="bookmark" size={18} />
  </div>
);

export function Scanner({ locale }: { locale: Locale }) {
  const t = copy[locale];
  return (
    <div className={p.scanner} data-night="">
      <p className={p.eyebrow}>{t.scan}</p>
      <div className={p.finder}>
        <svg viewBox="0 0 240 240" fill="none" stroke="var(--accl)" strokeWidth="2.4" strokeLinecap="round"><path d="M2 40V26A24 24 0 0126 2h14M200 2h14a24 24 0 0124 24v14M238 200v14a24 24 0 01-24 24h-14M40 238H26a24 24 0 01-24-24v-14" /></svg>
        <span className={p.beam} />
      </div>
      <p className={p.scanTitle}>{t.scanTitle}</p><p className={p.scanBody}>{t.scanBody}</p>
    </div>
  );
}

interface AtPlace { venue: VenueDetail | null; menu: MenuSection[]; offer: string; locale: Locale }
export function PlaceScreen({ venue, menu, offer, locale }: AtPlace) {
  const t = copy[locale];
  const dishes = menu.flatMap((section) => section.items).filter((item) => item.available && item.priceGrosze !== null).slice(0, 4);
  return (
    <div className={p.place}>
      <div className={p.cover}><Picture photo={venue?.cover ?? null} alt="" sizes="(min-width: 60rem) 340px, 260px" /></div>
      <div className={p.sheet}>
        <p className={p.title}>{venue?.name ?? 'TAPI'}</p>
        <p className={p.state}>{t.open}{venue && <span> · {VENUE_KINDS[venue.kind][locale]}</span>}</p>
        <div className={p.coupon}>
          <span><i className={p.eyebrow}>{t.coupon}</i><b>{offer}</b></span><span className={p.timer}>{COUPON.minutes}:00<i>{t.minutes}</i></span>
          <div className={p.slider}><span className={p.knob} data-p=""><Icon name="arrow" size={18} weight={2.2} /></span><span className={p.slideWord} data-p="">{t.slide}</span></div>
        </div>
        <p className={p.heading}>{t.menu}</p>
        <div className={p.menu}>{dishes.map((dish) => <p key={dish.id}><span>{pickText(dish.name, locale)}</span><b>{money(dish.priceGrosze ?? 0, locale)}</b></p>)}</div>
      </div>
    </div>
  );
}
/** The coupon a guest shows at the counter. */
export function CouponScreen({ venue, offer, locale }: Omit<AtPlace, 'menu'>) {
  const t = copy[locale];
  return (
    <div className={p.taken}>
      <span className={p.tick}><svg viewBox="0 0 72 72" fill="none"><circle cx="36" cy="36" r="34" stroke="var(--accl)" strokeWidth="2" opacity="0.45" /><path className={p.tickLine} data-p="" pathLength="100" d="M22 37l10 10 19-21" stroke="var(--accl)" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
      <p className={p.takenName}>{venue?.name}</p>
      <p className={p.takenOffer}>{offer}</p>
      <p className={p.takenLeft}>{t.left}</p>
      <p className={p.takenTime}>{COUPON.minutes - 1}:58</p>
      <p className={p.takenShow}>{t.ready}</p>
    </div>
  );
}

const WEEK = [38, 52, 44, 61, 83, 100, 71];
const FIRM = ['chart', 'tag', 'qr', 'shop'] as const;
/** The first screen of a venue. The numbers are samples and the page says so beside it. */
export function FirmScreen({ name, locale }: { name: string; locale: Locale }) {
  const t = copy[locale];
  return (
    <div className={p.page}>
      <Avatar letter={name.slice(0, 1)} />
      <p className={p.eyebrow}>{name}</p>
      <p className={p.title}>{t.firm}</p>
      <div className={p.redeem}><span><Icon name="qr" size={20} /></span><span><b>{t.redeem}</b><i>{t.redeemBody}</i></span><Icon name="next" size={16} /></div>
      <div className={p.tiles}>
        {[34, 12, 9, 21].map((value, i) => <div key={value}><i className={p.eyebrow}>{t.tiles[i]}</i><b>{value}</b><em>{t.tileNotes[i]}</em></div>)}
      </div>
      <div className={p.chart}><i className={p.eyebrow}>{t.chart}</i><div>{WEEK.map((height, i) => <span key={i} style={{ height: `${height}%` }} />)}</div></div>
      <Bar icons={FIRM} words={t.firmTabs} on={0} />
    </div>
  );
}
