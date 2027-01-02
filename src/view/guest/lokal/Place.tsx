/** The end of the page: the bell of the neighbourhood, the address and everything the venue has given, places close by, the report. */
import { useState } from 'react';
import { data, minutesOnFoot, useNearAlert, useQuery } from '../../api';
import { makeLink, type NearbyVenue, type VenueDetail } from '../../api/contract';
import { NEARBY } from '../../config/business';
import { copyText, location, open as phone, shareContact } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { kindText } from '../../i18n/kind';
import { Button, feel, Okno, say, SwitchRow, TextButton, useAct, Wiersz, Icon, type IconName, ZnakLokalu } from '../../kit';
import { pressOf } from '../../kit/press';
import { router, sheets } from '../../shell/app';
import { barwa } from '../../theme';
import { rememberVenues } from '../miasto/known';
import { goThere } from './Card';
import { Halo } from '../miasto/Halo';
import { copy } from './copy';
import { Floor } from './Floor';
import { useMetres } from './parts';
import { plakatCopy } from './plakat-copy';
import { Spot } from './Spot';

/** The phone says it when the guest is close, as long as the app is open. Our question comes before the one of the system. */
function useBell(venue: VenueDetail) {
  const t = useT(copy);
  const { on, set } = useNearAlert(venue.id);
  const [busy, setBusy] = useState(false);
  const turn = async (next: boolean) => {
    if (!next) return void set(false);
    const allowed = await location.permission().catch(() => null);
    if (allowed === 'blocked') return void ((await sheets.ask('where', { off: true })) && phone.settings());
    if (allowed !== 'granted' && !(await sheets.ask('where', { off: false }))) return;
    const now = await set(true);
    feel(now === 'on' ? 'zatrzask' : 'opor');
    if (now !== 'on') say(now === 'full' ? t('nearFull', { max: NEARBY.max }) : now === 'denied' ? t('nearDenied') : t('noSignal'), { urgent: true });
  };
  return { on, busy, turn: (next: boolean) => {
    if (busy) return;
    setBusy(true);
    void turn(next).finally(() => setBusy(false));
  } };
}

/** „30-702” stays in one piece at the end of a line. */
const whole = (address: string): string => address.replace(/(\d{2})-(\d{3})/g, '$1-\u2060$2');

export function Place({ venue, active }: { venue: VenueDetail; active: boolean }) {
  const t = useT(copy);
  const p = useT(plakatCopy);
  const f = useFormat();
  const bell = useBell(venue);
  const metres = useMetres(venue);
  const town = venue.town ? f.pick(venue.town.name) : '';
  /** Many venues write the town into the address themselves. */
  const full = town && !venue.address.includes(town) ? `${venue.address}, ${town}` : venue.address;
  /** The street is the headline; the town stands with the district below it. */
  const street = town ? venue.address.replace(new RegExp(`,?\\s*(\\d{2}-?\\d{3}\\s+)?${town.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s*\\([A-Z]{2}\\))?$`), '') || venue.address : venue.address;
  const around = [venue.district, town].filter((one, i, all) => one && all.indexOf(one) === i).join(', ');
  const copied = useAct(() => copyText(full), { done: t('copied'), net: false });
  const given = t('given', { date: f.date(venue.updatedAt ?? new Date(data.serverNow()).toISOString(), 'long', { now: data.serverNow() }) });
  const card = useAct(() => shareContact(venue, { page: makeLink('venue', venue.slug), ...(venue.updatedAt && { note: given }) }), { net: false });
  const { website, instagram, facebook, googleReview } = venue.links;
  const second = venue.listing?.phone2;
  const rows: { icon: IconName; name: string; sub?: string; go(): void }[] = [
    ...(venue.phone ? [{ icon: 'phone' as const, name: venue.phone, sub: t('phone'), go: () => void phone.phone(venue.phone ?? '') }] : []),
    ...(second ? [{ icon: 'phone' as const, name: second, sub: t('phone2'), go: () => void phone.phone(second) }] : []),
    ...(venue.email ? [{ icon: 'mail' as const, name: venue.email, sub: t('email'), go: () => void phone.url(`mailto:${venue.email}`) }] : []),
    ...(website ? [{ icon: 'globe' as const, name: new URL(website).hostname.replace('www.', ''), sub: t('site'), go: () => void phone.url(website) }] : []),
    ...(instagram ? [{ icon: 'camera' as const, name: 'Instagram', go: () => void phone.url(instagram) }] : []),
    ...(facebook ? [{ icon: 'people' as const, name: 'Facebook', go: () => void phone.url(facebook) }] : []),
    ...(googleReview ? [{ icon: 'star' as const, name: t('googleReview'), go: () => void phone.url(googleReview) }] : []),
  ];
  return (
    <>
      <Floor part="address" edge="roofs">
        <Spot venue={venue} label={p('way', { name: venue.name })} onPress={() => goThere(venue, metres)} />
        <h2><button type="button" data-press="" onClick={() => { feel('dotyk'); goThere(venue, metres); }}>{whole(street)}</button></h2>
        {around ? <p className="l-where">{around}</p> : null}
        {venue.listing?.approx ? <p className="l-given">{t('approx')}</p> : null}
        <div className="l-do">
          <Button look="soft" act={copied}>{t('copyAddress')}</Button>
          <Button look="soft" icon="user" act={card}>{t('contact')}</Button>
        </div>
        {rows.length ? <div className="l-rows">{rows.map((row) => <Wiersz key={row.name} start={<span className="l-sign"><Icon name={row.icon} size={22} weight={2} /></span>} {...(row.sub && { sub: row.sub })} arrow onPress={row.go}>{row.name}</Wiersz>)}</div> : null}
        {venue.updatedAt ? <p className="l-given">{given}</p> : null}
        <div className="l-bell" data-part="near-bell"><SwitchRow icon="bell" sub={t('nearSub', { max: NEARBY.max })} value={bell.on} disabled={bell.busy} onChange={bell.turn}>{t('nearBell')}</SwitchRow></div>
      </Floor>
      <Nearby venue={venue} active={active} />
    </>
  );
}

const SHOWN = 6;
/** Sizes of the windows: the closest one is the biggest, and no two rows are the same. */
const SIZES = [148, 112, 96, 118, 92, 108] as const;
/** Where to go from here: those this venue recommends, then places like this one, then the closest. Only what the town really has. */
function Nearby({ venue, active }: { venue: VenueDetail; active: boolean }) {
  const t = useT(copy);
  const p = useT(plakatCopy);
  const f = useFormat();
  const locale = useLocale();
  const w = glossary[locale];
  const near = useQuery('venues.nearby', { venueId: venue.id }, { enabled: active }).data ?? [];
  if (!near.length && venue.listing) return null;
  const why = ({ why: reason, fromM }: NearbyVenue) => (reason === 'recommends' ? t('recommends', { name: venue.name }) : reason === 'mutual' ? t('mutual') : minutesOnFoot(fromM) <= 25 ? t('walk', { count: minutesOnFoot(fromM) }) : f.distance(fromM));
  const rank = (one: NearbyVenue) => (one.why !== 'near' ? 0 : one.venue.kind === venue.kind ? 1 : 2);
  const row = [...near].sort((a, b) => rank(a) - rank(b)).slice(0, SHOWN);
  const alike = row.filter((one) => one.venue.kind === venue.kind).length;
  return (
    <Floor part="nearby" edge="wave" paint="full" className="l-around">
      {row.length ? <h2>{row[0]?.why !== 'near' ? t('nearGood') : alike > 1 ? p('alike') : t('near')}</h2> : null}
      <div className="l-near">
        {row.map((one, i) => {
          const morph = `near-${one.venue.id}`;
          const size = SIZES[i] ?? 100;
          return (
            <button key={one.venue.id} type="button" data-press="" data-morph={morph} {...barwa(one.venue)} aria-label={`${one.venue.name}, ${kindText(one.venue, locale)}, ${why(one)}`} onClick={(event) => { feel('dotyk'); rememberVenues([one.venue]); router.push('guest.venue', { venueId: one.venue.id }, pressOf(event, event.currentTarget, morph)); }}>
              <span className="l-near-pic"><Okno photo={one.venue.cover} kind={one.venue.kind} size={size} /><Halo venue={one.venue} size={size} ground={venue} /><ZnakLokalu venue={one.venue} size={Math.round(size * 0.34)} rim /></span>
              <b data-share="name">{one.venue.name}</b>
              <small>{why(one)}</small>
            </button>
          );
        })}
      </div>
      {venue.listing ? null : <div className="l-end">
        <TextButton onPress={() => sheets.open('report', { target: 'venue', targetId: venue.id })}>{w.buttons.report}</TextButton>
      </div>}
    </Floor>
  );
}
