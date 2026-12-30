import type { ReactNode } from 'react';
import { makeLink, type AdminStandOrder, type BizVenue, type QueueItem, type ReportCase, type VenuePin } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Photo, Text, toneFor, Word } from '../../kit';
import { CityMap, formatDistance, distanceM, type MapPin } from '../../map';
import { open } from '../../feel/bridge';
import { Stand3D } from '../../stand';
import { look, pairOf } from '../../theme';
import { copy } from './copy';
import type { Similar } from './similar';
import './queue.css';

const pinOf = (id: string, name: string, at: { lat: number; lng: number }, state: MapPin['state']): MapPin => {
  const dark = look() === 'dark';
  const [a, b] = pairOf(toneFor(id), look());
  return { id, lat: at.lat, lng: at.lng, label: name, state, tone: dark ? { field: b, ink: a } : { field: a, ink: b } };
};

/** Where it is, not a map to travel on: the finger throws the card. */
export function Where({ at, pins, selectedId, zoom = 15.4 }: { at: { lat: number; lng: number }; pins: MapPin[]; selectedId?: string; zoom?: number }) {
  const locale = useLocale();
  return (
    <div className="aq-map">
      <CityMap key={`${at.lat},${at.lng}`} start={{ lat: at.lat, lng: at.lng, zoom }} pins={pins} selectedId={selectedId ?? null} theme={look()} locale={locale} reducedMotion quality="low" onLink={(url) => void open.url(url, true)} />
    </div>
  );
}

export function StandPicture({ order }: { order: AdminStandOrder }) {
  const lang = useLocale();
  return (
    <div className="aq-stand" aria-hidden="true">
      <Stand3D
        quality="still"
        venue={order.venue.name}
        caption={order.design.caption}
        color={order.design.color}
        payload={order.codes[0] ? makeLink('stand', order.codes[0]) : ''}
        lang={lang}
        style={{ height: '100%', width: '100%', pointerEvents: 'none' }}
      />
    </div>
  );
}

const Warn = ({ children }: { children: ReactNode }) => <div className="aq-warn k-text k-small" data-tone="open">{children}</div>;
const Ask = ({ children, grow }: { children: string; grow?: number }) => <div className="aq-ask" style={grow ? { flexGrow: grow } : undefined}><Word valign="middle" heading={1}>{children}</Word></div>;

/** „Restauracja, Miodowa 191”: the street without „ul.” and without the city, that is the same everywhere. */
export const street = (address: string): string => (address.split(',')[0] ?? address).replace(/^ul\.\s*/i, '');

function VenueFacts({ venue, similar, warn }: { venue: BizVenue; similar: readonly Similar[]; warn: string | null }) {
  const t = useT(copy);
  const locale = useLocale();
  const cover = venue.photos[0] ?? venue.cover;
  const twin = similar[0];
  return (
    <>
      {cover ? <Photo photo={cover} radius={34} grow={2.2} /> : (
        <Where at={venue} selectedId={venue.id} zoom={twin && twin.metres > 160 ? 14.4 : 15.6} pins={[pinOf(venue.id, venue.name, venue, 'visited'), ...similar.map(({ pin }: { pin: VenuePin }) => pinOf(pin.id, pin.name, pin, 'open'))]} />
      )}
      {twin ? <Warn>{t('similar', { name: twin.pin.name, far: formatDistance(twin.metres, locale) })}</Warn> : warn ? <Warn>{warn}</Warn> : null}
    </>
  );
}

const SHORT = 44;
function Reported({ report }: { report: ReportCase }) {
  const t = useT(copy);
  const { text, photo } = report;
  const locale = useLocale();
  if (!text && !photo) return <Block tone="tint" radius={34} grow={2}><Word align="middle" valign="middle" weight={430}>{t('contentGone')}</Word></Block>;
  return (
    <>
      {photo ? <Photo photo={photo} radius={34} grow={2.2} /> : null}
      {text ? (
        text.length <= SHORT ? (
          <div className="aq-ask" style={{ flexGrow: photo ? 0.7 : 1.7 }}><Word valign="middle" weight={430}>{`„${text}”`}</Word></div>
        ) : (
          <Text kind={photo ? 'small' : 'quote'} lines={photo ? 2 : window.innerHeight < 700 ? 2 : 6} style={{ margin: '8px 12px' }}>{`„${text}”`}</Text>
        )
      ) : null}
      <Text kind="small" className="aq-line" style={{ display: 'block' }}>
        {t('reported', { count: report.count, why: glossary[locale].reportReasons[report.reason] })}
      </Text>
    </>
  );
}

export function Card({ item, ask, similar, onMore }: { item: QueueItem; ask: string; similar: readonly Similar[]; onMore(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const words = glossary[locale];
  let body: ReactNode;
  let line: ReactNode;
  switch (item.kind) {
    case 'venue':
    case 'venue_claim': {
      const { venue, contact } = item;
      const warn = venue.status === 'suspended' ? t('appeal') : !contact.phone ? t('noPhone') : item.kind === 'venue_claim' && !contact.document ? t('noProof') : null;
      body = <><VenueFacts venue={venue} similar={similar} warn={warn} /><Ask>{ask}</Ask></>;
      line = `${words.venueKinds[venue.kind]}, ${street(venue.address)}`;
      break;
    }
    case 'venue_change': {
      const { venue } = item;
      const next = venue.pendingChange;
      const moved = next?.lat != null && next.lng != null ? { lat: next.lat, lng: next.lng } : null;
      const [was, will] = next?.name ? [venue.name, next.name] : [street(venue.address), street(next?.address ?? venue.address)];
      body = (
        <>
          {moved ? <Where at={moved} selectedId="new" pins={[pinOf(venue.id, venue.name, venue, 'closed'), pinOf('new', will, moved, 'visited')]} /> : null}
          <Block tone="tint" radius={34} grow={0.8} pad="14px 20px" label={`${t('was')}: ${was}`}><Word valign="middle" weight={430}>{was}</Word></Block>
          <Block tone="flip" radius={34} grow={1.4} pad="14px 20px" label={`${t('willBe')}: ${will}`}><Word valign="middle">{will}</Word></Block>
          <Ask grow={1.6}>{ask}</Ask>
        </>
      );
      line = moved ? t('pinMoved', { far: formatDistance(distanceM(venue, moved), locale) }) : venue.name;
      break;
    }
    case 'report':
      body = <><Reported report={item.report} /><Ask grow={item.report.photo ? 1.6 : 2}>{ask}</Ask></>;
      line = item.report.venue?.name ?? '';
      break;
    case 'stand_order': {
      const { order } = item;
      body = (
        <>
          <StandPicture order={order} />
          {order.paid ? null : <Warn>{t('unpaid')}</Warn>}
          <Ask>{ask}</Ask>
        </>
      );
      line = `${order.venue.name}, ${order.delivery === 'courier' ? t('courier').toLowerCase() : t('handover').toLowerCase()}`;
      break;
    }
    case 'billing': {
      const { request, venue } = item;
      body = (
        <>
          <Block tone="flip" radius={34} grow={1.8} pad="18px 22px 14px">
            <Word valign="middle" style={{ marginBottom: 8 }}>{f.money(request.priceGrosze)}</Word>
            <Text kind="small">{t(request.period === 'year' ? 'perYear' : 'perMonth')}</Text>
          </Block>
          <Warn>{t('transfer')}</Warn>
          <Ask>{ask}</Ask>
        </>
      );
      line = venue.name;
      break;
    }
    case 'account_deletion':
      body = (
        <>
          <Block tone="tint" radius={34} grow={1}><Word align="middle" valign="middle" weight={430}>{item.person.name}</Word></Block>
          {item.venues.length ? <Warn>{t('goesToo', { count: item.venues.length, names: item.venues.map(({ name }) => name).join(', ') })}</Warn> : null}
          <Ask grow={2.4}>{ask}</Ask>
        </>
      );
      line = item.person.email;
      break;
  }
  return (
    // The button below says the same for a keyboard and a screen reader.
    <div className="aq-card" onClick={onMore}>
      {body}
      <div className="aq-line">
        <Text kind="small">{line}</Text>
        <button type="button" className="k-textbutton k-text k-small" data-press="" aria-label={t('moreLabel')} onClick={(event) => { event.stopPropagation(); onMore(); }}>{t('more')}</button>
      </div>
    </div>
  );
}

