import type { CSSProperties, ReactNode } from 'react';
import { makeLink, type AdminStandOrder, type BizVenue, type QueueItem, type ReportCase, type VenuePin } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { feel, Icon, Photo, PinShape, Text, TextButton, toneFor, Word } from '../../kit';
import { Warn as Notice } from '../parts';
import { CityMap, formatDistance, distanceM, type MapPin } from '../../map';
import { open } from '../../feel/bridge';
import { VoiceBubble } from '../../guest/rozmowa/voice';
import '../../guest/rozmowa/talk.css';
import { sheets } from '../../shell/app';
import { Stand3D } from '../../stand';
import { look, pairOf } from '../../theme';
import { copy } from './copy';
import type { Similar } from './similar';
import { ICONS, whatOf } from './words';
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

/** A sheet of round stickers with the name of the place, as many as fit. */
function Stickers({ order }: { order: AdminStandOrder }) {
  return <div className="aq-stickers" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <span key={i} data-color={order.design.color} style={{ '--i': i } as CSSProperties}><PinShape size={26} /><small>{order.design.caption || order.venue.name}</small></span>)}</div>;
}

export function StandPicture({ order }: { order: AdminStandOrder }) {
  const lang = useLocale();
  if (order.kind === 'stickers') return <Stickers order={order} />;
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
  const { text, photo, voice, video, claim } = report;
  /** It speaks about somebody, not about something they wrote: then what the reporter says is all there is to read. */
  const bare = !text && !photo && !voice && (report.target === 'venue' || report.target === 'person');
  const locale = useLocale();
  return (
    <>
      {voice ? <div className="aq-voice" onClick={(event) => event.stopPropagation()}><VoiceBubble id={`report-${report.targetId}`} voice={voice} file={null} /></div> : null}
      {photo && video ? (
        <div className="aq-has-film">
          <Photo photo={photo} className="aq-photo" radius={12} />
          <button type="button" data-press="" onPointerDown={(event) => (event.stopPropagation(), feel('dotyk'))} onClick={(event) => (event.stopPropagation(), sheets.open('admin-film', { film: video, photo }))}><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M6 3.6v10.8L14.4 9z" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>{t('playFilm')}</button>
        </div>
      ) : photo ? <Photo photo={photo} className="aq-photo" radius={12} /> : null}
      {text && !voice ? <blockquote className="aq-quote" data-short={photo ? '' : undefined}>{`„${text}”`}</blockquote> : photo || voice || bare ? null : <Warn>{t('contentGone')}</Warn>}
      {bare && report.message ? <blockquote className="aq-quote">{`„${report.message}”`}</blockquote> : null}
      {claim ? <Text kind="small" className="aq-sub">{t('coupon', { title: claim.title[locale] })}</Text> : null}
      <Text kind="small" className="aq-sub">{t('reported', { count: report.count, why: glossary[locale].reportReasons[report.reason] })}{!bare && report.message ? <><br />{`„${report.message}”`}</> : null}</Text>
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
      const warn = venue.status === 'suspended' ? t('appeal') : !contact.phone ? t('noPhone') : contact.proofBy ? t(`proof_${contact.proofBy}`) : item.kind === 'venue_claim' && !contact.document ? t('noProof') : null;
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
      line = [item.report.venue?.name, item.report.venue?.listed ? t('ours') : null].filter(Boolean).join(', ');
      break;
    case 'stand_order': {
      const { order } = item;
      body = <><StandPicture order={order} />{order.paid ? null : <Warn>{t('unpaid')}</Warn>}</>;
      line = `${order.venue.name}, ${order.kind !== 'stickers' && order.stickers ? `${t('withStickers', { count: order.stickers })}, ` : ''}${order.delivery === 'courier' ? t('courier').toLowerCase() : t('handover').toLowerCase()}`;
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
      <div className="aq-top"><p className="k-eyebrow" data-acc=""><Icon name={ICONS[item.kind]} size={14} weight={2} />{whatOf(item, t)}</p><span className="aq-when">{when}</span></div>
      {body}
      <div className="aq-ask"><Word heading={2}>{ask.replace('\n', ' ')}</Word></div>
      <div className="aq-line" onClick={(event) => event.stopPropagation()}>
        <Text kind="small">{line}</Text>
        <TextButton label={t('moreLabel')} onPress={onMore}>{t('more')}</TextButton>
      </div>
    </div>
  );
}
