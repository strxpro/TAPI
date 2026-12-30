/** Every notification, day by day, in the rows of the sheet that comes down from the top. */
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { data, useMutation, usePages, useSession } from '../../api';
import type { Notification } from '../../api/contract';
import { dateKey, useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Offline, PageHead, Problem, say, Screen, Wait } from '../../kit';
import { gate, router, useScroll, worlds } from '../../shell/app';
import { openTarget } from '../../shell/deeplinks';
import type { ScreenProps } from '../../shell/routes';
import { Calm } from '../nagrody/Calm';
import { sayWhy } from '../ustawienia/parts';
import { copy } from './copy';
import './powiadomienia.css';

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

  const room = (inside: ReactNode) => <Screen onClose={() => void router.back()} scroll scrollRef={box}><PageHead bar={false} title={t('inbox')} />{inside}</Screen>;
  if (session && !session.me) return room(<Calm icon="bell" title={t('askTitle')} next={{ name: t('signIn'), onPress: () => void gate.ask('account') }}>{t('stranger')}</Calm>);
  if (list.status === 'loading') return room(<Wait rows={6} />);
  if (list.status === 'error') return room(list.error.code === 'offline' ? <Offline onAgain={list.refetch} /> : <Problem onAgain={list.refetch}>{t('failed')}</Problem>);

  const { items } = list.data;
  if (!items.length) {
    const { title, body } = words.empty.inbox;
    return room(<Calm icon="bell" title={title} next={{ name: t('topics'), onPress: () => router.push('guest.notifications') }}>{body}</Calm>);
  }

  const open = async (one: Notification) => {
    feel('dotyk');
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
  const news = items.some((one) => !one.read);
  let turn = 0;
  return room(
    <>
      {news ? <button type="button" className="inbox-read" disabled={read.busy} onClick={() => void readAll()}>{t('readAll')}</button> : null}
      {[...days].map(([day, all]) => (
        <section key={day} className="inbox-day">
          <h2 className="k-eyebrow">{f.day(day, { now })}</h2>
          {all.map((one) => (
            <button key={one.id} type="button" className="inbox-one k-rise" data-press="" data-new={!one.read || undefined} disabled={one.read && one.link.to === 'inbox'} style={{ '--turn': Math.min(turn++, 9) } as CSSProperties} aria-label={`${one.read ? '' : `${t('unread')}. `}${one.title}. ${one.body}`} onClick={() => void open(one)}>
              <i />
              <span><b>{one.title}</b><small>{one.body}</small></span>
              <time>{f.time(one.at)}</time>
            </button>
          ))}
        </section>
      ))}
      <div ref={end} />
      {list.moreError ? <Problem title={t('noOlder')} onAgain={() => void loadMore()} /> : !hasMore && <Button look="quiet" icon="bell" onPress={() => router.push('guest.notifications')}>{t('topics')}</Button>}
    </>,
  );
}
