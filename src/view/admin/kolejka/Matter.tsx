import type { ReactNode } from 'react';
import { useMedia, useMutation, useQuery } from '../../api';
import type { BizVenue, MediaRef, QueueContact, QueueItem, VenueApplication } from '../../api/contract';
import { copyText, open } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Item, List, Photo, say, SheetHead, Text, Wait } from '../../kit';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { Refused, Trouble } from '../ludzie/shared';
import { Lead } from '../parts';
import { VoiceBubble } from '../../guest/rozmowa/voice';
import { copy } from './copy';
import { whatOf } from './words';

/** Everything known about one matter, and what can be done before deciding: call, look, read. */
export default function Matter({ params, close }: SheetProps<'admin-matter'>) {
  const t = useT(copy);
  const queue = useQuery('admin.queue.list', { limit: 50 });
  // The clear contact lives in this sheet and nowhere else: closing it masks it again.
  const reveal = useMutation('admin.queue.reveal');
  const item = queue.data?.items.find(({ id }) => id === params.itemId);
  if (queue.status === 'loading') return <Wait blocks={[1, 2]} height={320} />;
  if (!item && queue.error) return <Trouble error={queue.error} onAgain={queue.refetch} height={260} />;
  if (!item) return <><SheetHead title={t('gone')} /><Button look="quiet" onPress={() => close()}>{t('back')}</Button></>;
  return (
    <div className="aq-matter">
      <Facts item={item} contact={reveal.data ?? null} />
      {reachable(item) && !reveal.data ? <Lead look="paper" icon="eye" title={t('showContact')} sub={t('contactLogged')} onPress={() => !reveal.busy && void reveal.run({ itemId: item.id })} /> : null}
      <Refused error={reveal.error} />
      <Button look="quiet" onPress={() => close('later')}>{t('decideLater')}</Button>
    </div>
  );
}

/** Is there anybody to call or write to? */
function reachable(item: QueueItem): boolean {
  if (item.kind === 'venue' || item.kind === 'venue_claim') return item.contact.phone !== '';
  return item.kind === 'stand_order' || item.kind === 'billing' || (item.kind === 'report' && item.report.contacts.length > 0);
}

function Title({ item, children }: { item: QueueItem; children: string }) {
  const t = useT(copy);
  return <SheetHead eyebrow={whatOf(item, t)} title={children} />;
}
const Quote = ({ children }: { children: string }) => <blockquote className="aq-quote" data-whole="">{`„${children}”`}</blockquote>;

function Phone({ masked, clear }: { masked: string | null; clear: string | null }) {
  const t = useT(copy);
  if (!masked) return <Item sub={t('phone')}>{t('noPhone')}</Item>;
  return clear ? <Item sub={t('phone')} end={t('call')} onPress={() => void open.phone(clear)}>{clear}</Item> : <Item sub={t('phone')}>{masked}</Item>;
}
function Mail({ masked, clear, sub }: { masked: string; clear: string | undefined; sub: string }) {
  const t = useT(copy);
  return clear ? <Item sub={sub} end={t('write')} onPress={() => void open.url(`mailto:${clear}`)}>{clear}</Item> : <Item sub={sub}>{masked}</Item>;
}

function Facts({ item, contact }: { item: QueueItem; contact: QueueContact | null }) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const copyIt = (text: string) => void copyText(text).then(() => say(t('copied')));
  const venueRow = (id: string, name: string) => <Item sub={t('venue')} end={t('show')} onPress={() => router.push('admin.venue', { venueId: id })}>{name}</Item>;
  switch (item.kind) {
    case 'venue':
    case 'venue_claim':
      return (
        <>
          <Title item={item}>{item.venue.name}</Title>
          <Application contact={item.contact} />
          <VenueRows venue={item.venue} phone={item.contact.phone ? <Phone masked={item.contact.phone} clear={contact?.phone ?? null} /> : <Phone masked={item.venue.phone} clear={item.venue.phone} />} />
        </>
      );
    case 'venue_change': {
      const next = item.venue.pendingChange;
      return (
        <>
          <Title item={item}>{item.venue.name}</Title>
          <List>
            {next?.name ? <Item sub={t('willBe')}>{next.name}</Item> : null}
            {next?.address ? <Item sub={t('willBe')}>{next.address}</Item> : null}
            <Item sub={t('was')}>{next?.name && !next.address ? item.venue.name : item.venue.address}</Item>
          </List>
          <VenueRows venue={item.venue} phone={<Phone masked={item.venue.phone} clear={item.venue.phone} />} />
        </>
      );
    }
    case 'report': {
      const { report } = item;
      return (
        <>
          <Title item={item}>{words.reportReasons[report.reason]}</Title>
          {report.message ? <Quote>{report.message}</Quote> : null}
          {report.voice ? <VoiceBubble id={`matter-${report.targetId}`} voice={report.voice} file={null} /> : null}
          {report.text ? <Text kind="body" read>{report.text}</Text> : null}
          {report.contacts.length ? (
            <List title={t('noAccount')}>
              {(contact?.emails ?? report.contacts).map((mail, i) => <Mail key={i} sub={t('writeBack')} masked={mail} clear={contact?.emails[i]} />)}
            </List>
          ) : null}
          <List>
            <Item sub={t('who')}>{String(report.count)}</Item>
            {report.claim ? <Item>{t('coupon', { title: f.pick(report.claim.title) })}</Item> : null}
            {report.venue ? venueRow(report.venue.id, report.venue.name) : null}
          </List>
        </>
      );
    }
    case 'stand_order': {
      const { order } = item;
      const { address } = order;
      const lines = [contact?.name, address.street, `${address.postCode} ${address.city}`].filter(Boolean).join('\n');
      return (
        <>
          <Title item={item}>{order.venue.name}</Title>
          <List>
            <Item sub={t(order.delivery === 'courier' ? 'courier' : 'handover')} end={t('copy')} onPress={() => copyIt(lines)}>{`${address.street}, ${address.postCode} ${address.city}`}</Item>
            <Item sub={t('recipient')}>{contact?.name ?? address.name}</Item>
            <Phone masked={address.phone} clear={contact?.phone ?? null} />
            <Item sub={t('caption')}>{order.design.caption || order.venue.name}</Item>
            <Item sub={t('color')}>{t(order.design.color)}</Item>
            <Item>{order.kind === 'stickers' ? t('stickers_n', { count: order.quantity }) : [t('stands_n', { count: order.quantity }), order.stickers ? t('withStickers', { count: order.stickers }) : null].filter(Boolean).join(', ')}</Item>
            {order.stickerCode ? <Item sub={t('stickerCode')} end={t('copy')} onPress={() => copyIt(order.stickerCode ?? '')}>{order.stickerCode}</Item> : null}
            <Item sub={t(order.paid ? 'paid' : 'unpaid')}>{f.money(order.itemsGrosze + order.shippingGrosze)}</Item>
            <Item onPress={() => router.push('admin.stands')} end={t('show')}>{t('stands')}</Item>
          </List>
        </>
      );
    }
    case 'billing': {
      const { request } = item;
      return (
        <>
          <Title item={item}>{`${request.plan.toUpperCase()}, ${f.money(request.priceGrosze)}`}</Title>
          <List>
            {venueRow(item.venue.id, item.venue.name)}
            <Item sub={t('company')} end={t('copy')} onPress={() => copyIt(request.invoice.company)}>{request.invoice.company}</Item>
            <Item sub={t('nip')} end={t('copy')} onPress={() => copyIt(request.invoice.nip)}>{request.invoice.nip}</Item>
            <Item sub={t('address')} end={t('copy')} onPress={() => copyIt(request.invoice.address)}>{request.invoice.address}</Item>
            <Mail sub={t('email')} masked={request.invoice.email} clear={contact?.emails[0]} />
          </List>
        </>
      );
    }
    case 'account_deletion':
      return (
        <>
          <Title item={item}>{item.person.name}</Title>
          <List>
            <Item sub={t('person')} end={t('show')} onPress={() => router.push('admin.person', { personId: item.person.id })}>{item.person.email}</Item>
            {item.dueAt ? <Item sub={t('due', { when: '' }).replace(/:\s*$/, '')}>{f.date(item.dueAt)}</Item> : null}
            {item.venues.map(({ id, name }) => <Item key={id} sub={t('venue')} end={t('show')} onPress={() => router.push('admin.venue', { venueId: id })}>{name}</Item>)}
          </List>
        </>
      );
  }
}

function Application({ contact }: { contact: VenueApplication }) {
  const t = useT(copy);
  const { nip, proofBy } = contact;
  return (
    <>
      {contact.message ? <Quote>{contact.message}</Quote> : null}
      {contact.document ? <Document media={contact.document} /> : null}
      {proofBy || nip ? (
        <List>
          {proofBy ? <Item sub={t('proof')}>{t(`proof_${proofBy}`)}</Item> : null}
          {nip ? <Item sub={t('nip')} end={t('copy')} onPress={() => void copyText(nip).then(() => say(t('copied')))}>{nip}</Item> : null}
        </List>
      ) : null}
    </>
  );
}
function Document({ media }: { media: MediaRef }) {
  const t = useT(copy);
  const { url } = useMedia(media);
  return (
    <>
      <Photo photo={{ id: media, ref: media, width: 0, height: 0, color: '', focal: { x: 0.5, y: 0.5 } }} height={220} radius={20} alt={t('document')} />
      {url?.startsWith('https:') ? <Button size="small" look="quiet" onPress={() => void open.url(url, true)}>{t('openDocument')}</Button> : null}
    </>
  );
}
function VenueRows({ venue, phone }: { venue: BizVenue; phone: ReactNode }) {
  const t = useT(copy);
  const f = useFormat();
  const hours = f.week(venue.week);
  return (
    <List>
      {phone}
      <Item sub={t('address')} end={t('show')} onPress={() => void open.maps(venue.lat, venue.lng)}>{venue.address}</Item>
      {hours.map(({ days, hours: open }) => <Item key={days} end={open}>{days}</Item>)}
      <Item sub={t('venue')} end={t('show')} onPress={() => router.push('admin.venue', { venueId: venue.id })}>{venue.name}</Item>
    </List>
  );
}
