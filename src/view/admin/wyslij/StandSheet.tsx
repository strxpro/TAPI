import { useState } from 'react';
import { useMutation, usePages } from '../../api';
import type { AdminStandOrder, StandOrderStatus } from '../../api/contract';
import { TEXT } from '../../config/business';
import { copyText, open } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Area, Block, Button, Field, Item, List, say, Text, TextButton, Toggle, Wait, Word } from '../../kit';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { StandPicture } from '../kolejka/Card';
import { Refused, Trouble } from '../ludzie/shared';
import { copy } from './copy';

const NEXT: Partial<Record<StandOrderStatus, { status: StandOrderStatus; word: 'accept' | 'ship' | 'deliver'; done: 'didAccept' | 'didShip' | 'didDeliver' }>> = {
  requested: { status: 'accepted', word: 'accept', done: 'didAccept' },
  accepted: { status: 'shipped', word: 'ship', done: 'didShip' },
  shipped: { status: 'delivered', word: 'deliver', done: 'didDeliver' },
};

export default function StandSheet({ params, close }: SheetProps<'stand-one'>) {
  const t = useT(copy);
  const pages = usePages('admin.stands.list', { limit: 30 });
  const order = pages.data?.items.find(({ id }) => id === params.orderId);
  if (pages.status === 'loading') return <Wait blocks={[1, 1]} height={260} />;
  if (pages.status === 'error') return <Trouble error={pages.error} onAgain={pages.refetch} height={260} />;
  if (!order) return <Block tone="block" height={150} pad="24px 82px 20px 22px"><Word heading={2}>{t('noOrder')}</Word></Block>;
  return <One of={order} close={close} />;
}

function One({ of, close }: { of: AdminStandOrder; close(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const update = useMutation('admin.stands.update');
  const [tracking, setTracking] = useState(of.tracking ?? '');
  const [dropping, setDropping] = useState(false);
  const [reason, setReason] = useState('');
  const { address, codes } = of;
  const lines = [address.name, address.street, `${address.postCode} ${address.city}`, address.phone].join('\n');
  const next = NEXT[of.status];
  const open1 = of.status === 'requested' || of.status === 'accepted';
  const copyIt = (text: string) => void copyText(text).then(() => say(t('copied')));
  const change = async (args: { status?: StandOrderStatus; paid?: boolean; tracking?: string | null; reason?: string }, said: string, leave = false) => {
    const done = await update.run({ orderId: of.id, ...args });
    if (!done.ok) return;
    say(said);
    if (leave) close();
  };
  const typed = tracking.trim() || null;
  return (
    <>
      <Block tone="amber" height={264} pad="18px 22px 16px">
        <div style={{ flex: '2.2 1 0', minHeight: 0, display: 'flex', margin: '-8px 60px 4px 0' }}><StandPicture order={of} /></div>
        <Word heading={2} valign="middle" style={{ marginBottom: 8 }}>{of.venue.name}</Word>
        <Text kind="small">{`${t('pieces', { count: of.quantity })}, ${t(of.design.color)}, ${words.standOrder[of.status].toLowerCase()}`}</Text>
      </Block>
      {of.reason ? <Block tone="no" grow={0} pad="16px 22px"><Text kind="note">{t('reason')}</Text><Text kind="body" read>{of.reason}</Text></Block> : null}
      {of.status !== 'cancelled' ? (
        <Toggle label={t('paid')} value={of.paid} disabled={update.busy} onTone="yes" onChange={(paid) => void change({ paid }, t(paid ? 'paid' : 'unpaid'))}
          on={[`${t('paid')}, ${f.money(of.itemsGrosze + of.shippingGrosze)}`, t('markUnpaid')]} off={[`${t('unpaid')}, ${f.money(of.itemsGrosze + of.shippingGrosze)}`, t('markPaid')]} />
      ) : null}
      <List>
        <Item sub={t(of.delivery)} end={t('copy')} onPress={() => copyIt(lines)}>{`${address.name}, ${address.street}, ${address.postCode} ${address.city}`}</Item>
        <Item sub={t('phone')} end={t('call')} onPress={() => void open.phone(address.phone)}>{address.phone}</Item>
        {of.design.caption ? <Item sub={t('caption')}>{of.design.caption}</Item> : null}
        {codes.length ? <Item sub={t('codes')} end={t('copy')} onPress={() => copyIt(codes.join('\n'))}>{codes.join(', ')}</Item> : null}
        <Item sub={t('venue')} end={t('openVenue')} onPress={() => router.push('admin.venue', { venueId: of.venue.id })}>{of.venue.name}</Item>
      </List>
      {of.delivery === 'courier' && (of.status === 'accepted' || of.status === 'shipped') ? (
        <Field label={t('tracking')} value={tracking} onChange={setTracking} maxLength={60} autoComplete="off" autoCapitalize="characters"
          {...(of.status === 'shipped' && typed !== of.tracking && { end: <TextButton onPress={() => void change({ tracking: typed }, t('saved'))}>{t('saveIt')}</TextButton> })} />
      ) : null}
      <Refused error={update.error} />
      {dropping ? (
        <>
          <Area label={t('why')} hint={t('whyHint')} value={reason} onChange={setReason} max={TEXT.reason} rows={3} autoFocus />
          <Button tone="no" busy={update.busy} disabled={!reason.trim()} onPress={() => void change({ status: 'cancelled', reason: reason.trim() }, t('didCancel'), true)}>{t('cancelOrder')}</Button>
        </>
      ) : (
        <>
          {next ? <Button busy={update.busy} onPress={() => void change({ status: next.status, ...(next.status === 'shipped' && typed && { tracking: typed }) }, t(next.done), true)}>{t(next.word)}</Button> : null}
          {open1 ? <Button size="small" tone="block" onPress={() => setDropping(true)}>{t('cancelOrder')}</Button> : null}
        </>
      )}
    </>
  );
}
