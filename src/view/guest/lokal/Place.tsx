/** The end of the page: the bell of the neighbourhood, the address and everything the venue has given, places close by, the report. */
import { useState } from 'react';
import { data, minutesOnFoot, useNearAlert, useQuery } from '../../api';
import { makeLink, type NearbyVenue, type VenueDetail } from '../../api/contract';
import { NEARBY } from '../../config/business';
import { copyText, location, open as phone, shareContact } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Okno, say, SwitchRow, TextButton, useAct, Wiersz, Icon, type IconName, ZnakLokalu } from '../../kit';
import { pressOf } from '../../kit/press';
import { router, sheets } from '../../shell/app';
import { barwa } from '../../theme';
import { rememberVenues } from '../miasto/known';
import { goThere } from './Card';
import { copy } from './copy';
import { useMetres } from './parts';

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

export function Place({ venue, active }: { venue: VenueDetail; active: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const bell = useBell(venue);
  const metres = useMetres(venue);
  const town = venue.town ? f.pick(venue.town.name) : '';
  /** Many venues write the town into the address themselves. */
  const full = town && !venue.address.includes(town) ? `${venue.address}, ${town}` : venue.address;
  /** The street is the headline; the town stands with the district below it. */
  const street = town ? venue.address.replace(new RegExp(`,?\\s*(\\d{2}-\\d{3}\\s+)?${town.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), '') || venue.address : venue.address;
  const around = [venue.district, town].filter((one, i, all) => one && all.indexOf(one) === i).join(', ');
  const copied = useAct(() => copyText(full), { done: t('copied'), net: false });
  const given = t('given', { date: f.date(venue.updatedAt ?? new Date(data.serverNow()).toISOString(), 'long', { now: data.serverNow() }) });
  const card = useAct(() => shareContact(venue, { page: makeLink('venue', venue.slug), ...(venue.updatedAt && { note: given }) }), { net: false });
  const { website, instagram, facebook, googleReview, googleProfile } = venue.links;
  const second = venue.listing?.phone2;
  const rows: { icon: IconName; name: string; sub?: string; go(): void }[] = [
    ...(venue.phone ? [{ icon: 'phone' as const, name: venue.phone, sub: t('phone'), go: () => void phone.phone(venue.phone ?? '') }] : []),
    ...(second ? [{ icon: 'phone' as const, name: second, sub: t('phone2'), go: () => void phone.phone(second) }] : []),
    ...(venue.email ? [{ icon: 'mail' as const, name: venue.email, sub: t('email'), go: () => void phone.url(`mailto:${venue.email}`) }] : []),
    ...(website ? [{ icon: 'globe' as const, name: new URL(website).hostname.replace('www.', ''), sub: t('site'), go: () => void phone.url(website) }] : []),
    ...(instagram ? [{ icon: 'camera' as const, name: 'Instagram', go: () => void phone.url(instagram) }] : []),
    ...(facebook ? [{ icon: 'people' as const, name: 'Facebook', go: () => void phone.url(facebook) }] : []),
    ...(googleProfile ? [{ icon: 'map' as const, name: t('googleProfile'), go: () => void phone.url(googleProfile) }] : []),
    ...(googleReview ? [{ icon: 'star' as const, name: t('googleReview'), go: () => void phone.url(googleReview) }] : []),
  ];
  return (
    <>
      <div className="l-bell" data-part="near-bell"><SwitchRow icon="bell" sub={t('nearSub', { max: NEARBY.max })} value={bell.on} disabled={bell.busy} onChange={bell.turn}>{t('nearBell')}</SwitchRow></div>
      <section className="l-part" data-part="address">
        <h2><button type="button" data-press="" onClick={() => { feel('dotyk'); goThere(venue, metres); }}>{street}</button></h2>
        {around ? <p className="l-where">{around}</p> : null}
        {venue.listing?.approx ? <p className="l-given">{t('approx')}</p> : null}
        <div className="l-do">
          <Button look="soft" act={copied}>{t('copyAddress')}</Button>
          <Button look="soft" icon="user" act={card}>{t('contact')}</Button>
        </div>
        {rows.length ? <div className="l-rows">{rows.map((row) => <Wiersz key={row.name} start={<span className="l-sign"><Icon name={row.icon} size={22} weight={2} /></span>} {...(row.sub && { sub: row.sub })} arrow onPress={row.go}>{row.name}</Wiersz>)}</div> : null}
        {venue.updatedAt ? <p className="l-given">{given}</p> : null}
      </section>
      <Nearby venue={venue} active={active} />
      {venue.listing ? null : <div className="l-end">
        <TextButton onPress={() => sheets.open('report', { target: 'venue', targetId: venue.id })}>{w.buttons.report}</TextButton>
      </div>}
    </>
  );
}

const SHOWN = 6;
/** Where to go from here: those this venue recommends first, then the closest. Only what the town really has. */
function Nearby({ venue, active }: { venue: VenueDetail; active: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const near = useQuery('venues.nearby', { venueId: venue.id }, { enabled: active }).data ?? [];
  if (!near.length) return null;
  const why = ({ why: reason, fromM }: NearbyVenue) => (reason === 'recommends' ? t('recommends', { name: venue.name }) : reason === 'mutual' ? t('mutual') : minutesOnFoot(fromM) <= 25 ? t('walk', { count: minutesOnFoot(fromM) }) : f.distance(fromM));
  return (
    <section className="l-part" data-part="nearby">
      <h2>{t(near.some((one) => one.why !== 'near') ? 'nearGood' : 'near')}</h2>
      <div className="l-near">
        {near.slice(0, SHOWN).map((one) => {
          const morph = `near-${one.venue.id}`;
          return (
            <button key={one.venue.id} type="button" data-press="" data-morph={morph} {...barwa(one.venue)} aria-label={`${one.venue.name}, ${why(one)}`} onClick={(event) => { feel('dotyk'); rememberVenues([one.venue]); router.push('guest.venue', { venueId: one.venue.id }, pressOf(event, event.currentTarget, morph)); }}>
              <span className="l-near-pic"><Okno photo={one.venue.cover} kind={one.venue.kind} size={104} /><ZnakLokalu venue={one.venue} size={34} rim /></span>
              <b data-share="name">{one.venue.name}</b>
              <small>{why(one)}</small>
            </button>
          );
        })}
      </div>
    </section>
  );
}
