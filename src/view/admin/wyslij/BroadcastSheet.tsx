import { data, usePages, useMutation, useQuery } from '../../api';
import type { Broadcast } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, Item, List, say, Text, Wait, Word } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { Refused, Trouble } from '../ludzie/shared';
import { copy } from './copy';

export default function BroadcastSheet({ params, close }: SheetProps<'send-one'>) {
  const t = useT(copy);
  const pages = usePages('admin.broadcast.list', { limit: 30 });
  const one = pages.data?.items.find(({ id }) => id === params.broadcastId);
  if (pages.status === 'loading') return <Wait blocks={[1, 1]} height={260} />;
  if (pages.status === 'error') return <Trouble error={pages.error} onAgain={pages.refetch} height={260} />;
  if (!one) return <Block tone="block" height={150} pad="24px 82px 20px 22px"><Word heading={2}>{t('gone')}</Word></Block>;
  return <One of={one} close={close} />;
}

function One({ of, close }: { of: Broadcast; close(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const cancel = useMutation('admin.broadcast.cancel');
  const { link } = of;
  const pins = useQuery('venues.pins', undefined, { enabled: link.to === 'venue' });
  const event = useQuery('events.get', { eventId: link.to === 'event' ? link.eventId : '' }, { enabled: link.to === 'event' });
  const target = link.to === 'venue' ? pins.data?.find(({ id }) => id === link.venueId)?.name : link.to === 'event' && event.data ? f.pick(event.data.title) : undefined;
  const now = data.serverNow();
  const stop = async () => {
    const done = await cancel.run({ broadcastId: of.id });
    if (!done.ok) return;
    say(t('cancelled'));
    close();
  };
  return (
    <>
      <Block tone={of.status === 'scheduled' ? 'action' : 'number'} height={168} pad="22px 82px 18px 24px"><Word heading={2} valign="middle">{f.pick(of.title)}</Word></Block>
      <Block tone="card" grow={0} pad="18px 22px"><Text kind="body" read>{f.pick(of.body)}</Text></Block>
      <List>
        <Item sub={words.broadcast[of.status]}>{f.moment(of.sendAt, { now })}</Item>
        {of.status === 'sent' ? <Item sub={t('phones', { count: of.pushes })}>{t('openedOf', { count: of.people, opened: of.opened })}</Item> : null}
        <Item sub={t('leads')}>{target ?? t(link.to)}</Item>
      </List>
      <Refused error={cancel.error} />
      {of.status === 'scheduled' ? <Button tone="no" busy={cancel.busy} onPress={() => void stop()}>{t('cancel')}</Button> : null}
    </>
  );
}
