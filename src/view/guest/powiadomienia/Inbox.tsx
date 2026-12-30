import { Fragment, useEffect, useRef } from 'react';
import { data, useMutation, usePages, useSession } from '../../api';
import type { Notification } from '../../api/contract';
import { dateKey, useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, Empty, feel, Item, List, Offline, Problem, say, Screen, Text, TextButton, toneFor, Wait, Word, type Tone } from '../../kit';
import { gate, router, useScroll, worlds } from '../../shell/app';
import { openTarget } from '../../shell/deeplinks';
import type { ScreenProps } from '../../shell/routes';
import { Room, sayWhy } from '../ustawienia/parts';
import { copy } from './copy';

/** The colour of the place it is about, or of the world it leads to. */
function toneOf({ link, kind }: Notification): Tone {
  if (link.to === 'admin_queue') return 'admin';
  if (link.to.startsWith('biz_')) return 'biz';
  if ('venueId' in link) return toneFor(link.venueId);
  if (kind === 'claim_refunded' || kind === 'points_adjusted') return 'amber';
  return 'active';
}

export default function Inbox({ entryKey }: ScreenProps<'guest.inbox'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const session = useSession();
  const list = usePages('inbox.list', {}, { enabled: Boolean(session?.me) });
  const read = useMutation('inbox.markRead', {
    optimistic: (change, { ids }) => change('inbox.list', (page) => ({ ...page, items: page.items.map((one) => (ids === 'all' || ids.includes(one.id) ? { ...one, read: true } : one)) })),
  });
  const box = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);

  const { hasMore, loadMore } = list;
  useEffect(() => {
    if (!hasMore || !end.current) return;
    const near = new IntersectionObserver(([entry]) => entry?.isIntersecting && void loadMore(), { rootMargin: '600px' });
    near.observe(end.current);
    return () => near.disconnect();
  }, [hasMore, loadMore, list.data?.items.length]);

  const frame = { left: t('inbox'), onClose: () => router.back() };
  if (session && !session.me) return <Room {...frame}><Empty title={t('inbox')} tone="lemon" next={{ name: t('signIn'), onPress: () => void gate.ask('account') }}>{t('stranger')}</Empty></Room>;
  if (list.status === 'loading') return <Room {...frame}><Wait blocks={[1.5, 1, 1]} /></Room>;
  if (list.status === 'error') return <Room {...frame}>{list.error.code === 'offline' ? <Offline onAgain={list.refetch} /> : <Problem onAgain={list.refetch}>{t('failed')}</Problem>}</Room>;

  const { items } = list.data;
  if (!items.length) {
    const { title, body } = words.empty.inbox;
    return <Room {...frame}><Empty title={title} next={{ name: t('topics'), onPress: () => router.push('guest.notifications') }}>{body}</Empty></Room>;
  }

  const open = async (one: Notification) => {
    if (!one.read) void read.run({ ids: [one.id] });
    if (one.link.to === 'inbox') return;
    const result = await openTarget(worlds, { from: 'notification', link: one.link });
    if (result === 'refused' || result === 'foreign') {
      feel('odmowa');
      say(t(result));
    }
  };
  const readAll = async () => {
    const done = await read.run({ ids: 'all' });
    if (done.ok) feel('zgoda');
    else sayWhy(done.error);
  };

  const days = new Map<string, Notification[]>();
  for (const one of items) {
    const day = dateKey(one.at);
    days.set(day, [...(days.get(day) ?? []), one]);
  }
  const now = data.serverNow();
  const first = items.find((one) => !one.read)?.id;
  return (
    <Screen {...frame} scroll scrollRef={box} left={<span style={{ whiteSpace: 'nowrap' }}>{t('inbox')}</span>} right={first ? <TextButton disabled={read.busy} onPress={() => void readAll()}>{t('readAll')}</TextButton> : undefined}>
      {[...days].map(([day, all]) => (
        <Fragment key={day}>
          <Text as="h2" kind="small" style={{ padding: '14px 18px 6px' }}>{f.day(day, { now })}</Text>
          {pieces(all).map((piece) =>
            Array.isArray(piece) ? (
              <List key={piece[0]?.id}>
                {piece.map((one) => (
                  <Item key={one.id} sub={one.body} end={f.time(one.at)} {...(one.link.to !== 'inbox' && { onPress: () => void open(one) })}>{one.title}</Item>
                ))}
              </List>
            ) : (
              <Block key={piece.id} tone={toneOf(piece)} grow={0} pad="18px 20px 18px" label={`${t('unread')}. ${piece.title}. ${piece.body}`} onPress={() => void open(piece)}>
                <Word height={piece.id === first ? 128 : piece.title.length > 18 ? 96 : 64} valign="top" lines={piece.id === first || piece.title.length > 18 ? 2 : 1}>{piece.title}</Word>
                <Text kind="small" style={{ marginTop: 12 }}>{piece.body}</Text>
                <Text kind="note" align="end" style={{ marginTop: 6 }}>{f.time(piece.at)}</Text>
              </Block>
            ),
          )}
        </Fragment>
      ))}
      <div ref={end} />
      {list.moreError ? (
        <Block height={110} tone="block" role="alert" onPress={() => void loadMore()}><Word valign="middle">{t('older')}</Word><Text kind="note">{t('noOlder')}</Text></Block>
      ) : (
        !hasMore && <Button tone="block" onPress={() => router.push('guest.notifications')}>{t('topics')}</Button>
      )}
    </Screen>
  );
}

/** Read ones in a row share one block, an unread one stands alone. */
function pieces(all: readonly Notification[]): (Notification | Notification[])[] {
  const out: (Notification | Notification[])[] = [];
  for (const one of all) {
    const last = out.at(-1);
    if (!one.read) out.push(one);
    else if (Array.isArray(last)) last.push(one);
    else out.push([one]);
  }
  return out;
}
