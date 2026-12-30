import type { ReactNode } from 'react';
import { makeLink, type AdminStandOrder, type BizVenue, type QueueItem, type ReportCase, type VenuePin } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Icon, Photo, Text, TextButton, toneFor, Word } from '../../kit';
import { Warn as Notice } from '../parts';
import { CityMap, formatDistance, distanceM, type MapPin } from '../../map';
import { open } from '../../feel/bridge';
import { Stand3D } from '../../stand';
import { look, pairOf } from '../../theme';
import { copy } from './copy';
import type { Similar } from './similar';
import { ICONS } from './words';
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

const Warn = ({ children }: { children: ReactNode }) => <Notice className="aq-warn">{children}</Notice>;

/** „Restauracja, Miodowa 191”: the street without „ul.” and without the city, that is the same everywhere. */
export const street = (address: string): string => (address.split(',')[0] ?? address).replace(/^ul\.\s*/i, '');

function VenueFacts({ venue, similar, warn }: { venue: BizVenue; similar: readonly Similar[]; warn: string | null }) {
  const t = useT(copy);
  const locale = useLocale();
  const cover = venue.photos[0] ?? venue.cover;
  const twin = similar[0];
  return (
    <>
      {cover ? <Photo photo={cover} className="aq-photo" radius={12} /> : (
        <Where at={venue} selectedId={venue.id} zoom={twin && twin.metres > 160 ? 14.4 : 15.6} pins={[pinOf(venue.id, venue.name, venue, 'visited'), ...similar.map(({ pin }: { pin: VenuePin }) => pinOf(pin.id, pin.name, pin, 'open'))]} />
      )}
      {twin ? <Warn>{t('similar', { name: twin.pin.name, far: formatDistance(twin.metres, locale) })}</Warn> : warn ? <Warn>{warn}</Warn> : null}
    </>
  );
}

function Reported({ report }: { report: ReportCase }) {
  const t = useT(copy);
  const { text, photo } = report;
  const locale = useLocale();
  return (
    <>
      {photo ? <Photo photo={photo} className="aq-photo" radius={12} /> : null}
      {text ? <blockquote className="aq-quote" data-short={photo ? '' : undefined}>{`„${text}”`}</blockquote> : photo ? null : <Warn>{t('contentGone')}</Warn>}
      <Text kind="small" className="aq-sub">{t('reported', { count: report.count, why: glossary[locale].reportReasons[report.reason] })}</Text>
    </>
  );
}

const Big = ({ children, sub }: { children: string; sub?: string }) => <div className="aq-big"><Word heading={3}>{children}</Word>{sub ? <Text kind="small">{sub}</Text> : null}</div>;

export function Card({ item, ask, when, similar, onMore }: { item: QueueItem; ask: string; when: string; similar: readonly Similar[]; onMore(): void }) {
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
      body = <VenueFacts venue={venue} similar={similar} warn={warn} />;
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
          <div className="aq-change">
            <p><small>{t('was')}</small><s>{was}</s></p>
            <Icon name="down" size={18} />
            <p><small>{t('willBe')}</small><b>{will}</b></p>
          </div>
        </>
      );
      line = moved ? t('pinMoved', { far: formatDistance(distanceM(venue, moved), locale) }) : venue.name;
      break;
    }
    case 'report':
      body = <Reported report={item.report} />;
      line = item.report.venue?.name ?? '';
      break;
    case 'stand_order': {
      const { order } = item;
      body = <><StandPicture order={order} />{order.paid ? null : <Warn>{t('unpaid')}</Warn>}</>;
      line = `${order.venue.name}, ${order.delivery === 'courier' ? t('courier').toLowerCase() : t('handover').toLowerCase()}`;
      break;
    }
    case 'billing': {
      const { request, venue } = item;
      body = <><Big sub={t(request.period === 'year' ? 'perYear' : 'perMonth')}>{f.money(request.priceGrosze)}</Big><Warn>{t('transfer')}</Warn></>;
      line = venue.name;
      break;
    }
    case 'account_deletion':
      body = <><Big>{item.person.name}</Big>{item.venues.length ? <Warn>{t('goesToo', { count: item.venues.length, names: item.venues.map(({ name }) => name).join(', ') })}</Warn> : null}</>;
      line = item.person.email;
      break;
  }
  return (
    // The button inside says the same for a keyboard and a screen reader.
    <div className="aq-card" onClick={onMore}>
      <div className="aq-top"><p className="k-eyebrow" data-acc=""><Icon name={ICONS[item.kind]} size={14} weight={2} />{t(`kind_${item.kind}`)}</p><span className="aq-when">{when}</span></div>
      {body}
      <div className="aq-ask"><Word heading={2}>{ask.replace('\n', ' ')}</Word></div>
      <div className="aq-line" onClick={(event) => event.stopPropagation()}>
        <Text kind="small">{line}</Text>
        <TextButton label={t('moreLabel')} onPress={onMore}>{t('more')}</TextButton>
      </div>
    </div>
  );
}
