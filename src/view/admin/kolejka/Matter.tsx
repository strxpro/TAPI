import { useMedia, useQuery } from '../../api';
import type { BizVenue, MediaRef, QueueItem, VenueApplication } from '../../api/contract';
import { copyText, open } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, Item, List, Photo, say, Stack, Text, Wait, Word } from '../../kit';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { Trouble } from '../ludzie/shared';
import { copy } from './copy';
import { TONES } from './words';

/** Everything known about one matter, and what can be done before deciding: call, look, read. */
export default function Matter({ params, close }: SheetProps<'admin-matter'>) {
  const t = useT(copy);
  const queue = useQuery('admin.queue.list', { limit: 30 });
  const item = queue.data?.items.find(({ id }) => id === params.itemId);
  if (queue.status === 'loading') return <Wait blocks={[1, 2]} height={320} />;
  if (!item && queue.error) return <Trouble error={queue.error} onAgain={queue.refetch} height={260} />;
  if (!item) {
    return (
      <Stack style={{ flex: 'none' }}>
        <Block height={150} pad="24px 80px 20px 22px"><Word heading={2}>{t('gone')}</Word></Block>
        <Button onPress={() => close()}>{t('back')}</Button>
      </Stack>
    );
  }
  return (
    <Stack style={{ flex: 'none' }}>
      <Facts item={item} />
      <Button tone="block" onPress={() => close('later')}>{t('decideLater')}</Button>
    </Stack>
  );
}

function Title({ item, children }: { item: QueueItem; children: string }) {
  return <Block tone={TONES[item.kind]} height={132} pad="22px 82px 20px 22px"><Word heading={2} maxSize={96}>{children}</Word></Block>;
}

function Facts({ item }: { item: QueueItem }) {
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
          <VenueRows venue={item.venue} phone={item.contact.phone || item.venue.phone} />
        </>
      );
    case 'venue_change': {
      const next = item.venue.pendingChange;
      return (
        <>
          <Title item={item}>{item.venue.name}</Title>
          <List>
            {next?.name ? <Item sub={t('willBe')} strong>{next.name}</Item> : null}
            {next?.address ? <Item sub={t('willBe')} strong>{next.address}</Item> : null}
            <Item sub={t('was')}>{next?.name && !next.address ? item.venue.name : item.venue.address}</Item>
          </List>
          <VenueRows venue={item.venue} phone={item.venue.phone} />
        </>
      );
    }
    case 'report': {
      const { report } = item;
      return (
        <>
          <Title item={item}>{words.reportReasons[report.reason]}</Title>
          {report.message ? <Block grow={0} tone="card"><Text kind="quote" read>{`„${report.message}”`}</Text></Block> : null}
          {report.text ? <Block grow={0}><Text kind="body" read>{report.text}</Text></Block> : null}
          {report.contacts.length ? (
            <List title={t('noAccount')}>
              {report.contacts.map((mail) => <Item key={mail} sub={t('writeBack')} end={t('write')} onPress={() => void open.url(`mailto:${mail}`)}>{mail}</Item>)}
            </List>
          ) : null}
          <List>
            <Item sub={t('who')}>{String(report.count)}</Item>
            {report.venue ? venueRow(report.venue.id, report.venue.name) : null}
          </List>
        </>
      );
    }
    case 'stand_order': {
      const { order } = item;
      const { address } = order;
      const lines = [address.name, address.street, `${address.postCode} ${address.city}`].join('\n');
      return (
        <>
          <Title item={item}>{order.venue.name}</Title>
          <List>
            <Item sub={t(order.delivery === 'courier' ? 'courier' : 'handover')} end={t('copy')} onPress={() => copyIt(lines)}>{`${address.street}, ${address.postCode} ${address.city}`}</Item>
            <Item sub={t('phone')} end={t('call')} onPress={() => void open.phone(address.phone)}>{address.phone}</Item>
            <Item sub={t('caption')}>{order.design.caption || order.venue.name}</Item>
            <Item sub={t('color')}>{t(order.design.color)}</Item>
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
            <Item sub={t('email')} end={t('write')} onPress={() => void open.url(`mailto:${request.invoice.email}`)}>{request.invoice.email}</Item>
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
  return (
    <>
      {contact.message ? <Block grow={0} tone="card"><Text kind="quote" read>{`„${contact.message}”`}</Text></Block> : null}
      {contact.document ? <Document media={contact.document} /> : null}
    </>
  );
}
function Document({ media }: { media: MediaRef }) {
  const t = useT(copy);
  const { url } = useMedia(media);
  return (
    <>
      <Photo photo={{ id: media, ref: media, width: 0, height: 0, color: '', focal: { x: 0.5, y: 0.5 } }} height={220} radius={38} alt={t('document')} />
      {url?.startsWith('https:') ? <Button size="small" tone="flip" onPress={() => void open.url(url, true)}>{t('openDocument')}</Button> : null}
    </>
  );
}
function VenueRows({ venue, phone }: { venue: BizVenue; phone: string | null }) {
  const t = useT(copy);
  const f = useFormat();
  const hours = f.week(venue.week);
  return (
    <List>
      {phone ? <Item sub={t('phone')} end={t('call')} onPress={() => void open.phone(phone)}>{phone}</Item> : <Item sub={t('phone')}>{t('noPhone')}</Item>}
      <Item sub={t('address')} end={t('show')} onPress={() => void open.maps(venue.lat, venue.lng)}>{venue.address}</Item>
      {hours.map(({ days, hours: open }) => <Item key={days} end={open}>{days}</Item>)}
      <Item sub={t('venue')} end={t('show')} onPress={() => router.push('admin.venue', { venueId: venue.id })}>{venue.name}</Item>
    </List>
  );
}
