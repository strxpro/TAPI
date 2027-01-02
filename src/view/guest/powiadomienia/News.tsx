/**
 * „Nowości”: everything that came, day by day. What came to a venue of mine is folded away under one row, so the results
 * of a firm do not stand among the news from friends. A card of the panel; `Inbox` shows the same on a screen of its own.
 */
import { useEffect, useRef, useState } from 'react';
import { data, useMutation, usePages, useQuery, useTown } from '../../api';
import type { Notification, NotificationKind } from '../../api/contract';
import { dateKey, useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Empty, feel, Offline, Problem, say, TextButton, Wait, ZnakLokalu, type IconName } from '../../kit';
import { router, useAccess, worlds } from '../../shell/app';
import type { CardProps } from '../../shell/cards';
import { openTarget, targetOf } from '../../shell/deeplinks';
import { isTab, worldOf } from '../../shell/routes';
import { barwa } from '../../theme';
import { Fold, Going, Outside } from '../ja/parts';
import { DANGER, Group, Pinned, Row, sayWhy } from '../ustawienia/parts';
import { copy } from './copy';
import './powiadomienia.css';

/** The first match wins. */
const SIGNS: readonly (readonly [start: string, icon: IconName, hue: number])[] = [
  ['claim', 'ticket', 78], ['points', 'coin', 78], ['booking', 'calendar', 37], ['event', 'calendar', 318], ['follow', 'bell', 172], ['discover', 'spark', 318], ['town', 'pin', 37], ['capsule', 'box', 250],
  ['friend', 'people', 293], ['group', 'people', 293], ['room', 'chat', 293], ['pair', 'chat', 293], ['crew', 'chat', 293], ['talk', 'chat', 293], ['review', 'star', 78], ['report', 'flag', DANGER], ['content', 'flag', DANGER],
  ['email', 'mail', DANGER], ['quarter', 'map', 195], ['biz_booking', 'calendar', 37], ['biz_review', 'star', 78], ['biz', 'shop', 78], ['admin', 'flag', DANGER],
];
/** `targetOf` pairs each name with its own parameters; the pair is lost only for the compiler. */
const push = router.push.bind(router) as (name: string, params: object) => void;
const ofFirm = ({ kind }: Notification) => kind.startsWith('biz') || kind.startsWith('admin');
const signOf = (kind: NotificationKind) => SIGNS.find(([start]) => kind.startsWith(start)) ?? ['', 'bell' as const, 172];

export default function Card({ session, close }: CardProps) {
  const { me } = session;
  const t = useT(copy);
  if (!me?.termsAccepted || me.blocked) return <Outside session={session} title={t('askTitle')} text={t('stranger')} />;
  return <div className="me-card">{me.deletion ? <Going deletion={me.deletion} /> : null}<List onLeave={close} /></div>;
}

export function List({ onLeave }: { onLeave?(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const list = usePages('inbox.list', {});
  const { town } = useTown();
  const pins = useQuery('venues.pins', { town: town.id }).data;
  const read = useMutation('inbox.markRead', {
    optimistic: (change, { ids }) => change('inbox.list', (page) => ({ ...page, items: page.items.map((one) => (ids === 'all' || ids.includes(one.id) ? { ...one, read: true } : one)) })),
  });
  const business = useAccess('biz') === 'open';
  const end = useRef<HTMLDivElement>(null);
  // What was new when the list was opened keeps its mark until it is left.
  const [going, setGoing] = useState<string | null>(null);
  const { hasMore, loadMore } = list;
  const count = list.data?.items.length;
  useEffect(() => {
    if (!hasMore || !end.current) return;
    const near = new IntersectionObserver(([entry]) => entry?.isIntersecting && void loadMore(), { rootMargin: '600px' });
    near.observe(end.current);
    return () => near.disconnect();
  }, [hasMore, loadMore, count]);

  const topics = <Row icon="bell" onPress={(press) => router.push('guest.notifications', {}, press)}>{t('topics')}</Row>;
  if (list.status === 'loading') return <Wait rows={6} />;
  if (list.status === 'error') return list.error.code === 'offline' ? <Offline onAgain={list.refetch} /> : <Problem onAgain={list.refetch}>{t('failed')}</Problem>;
  const { items } = list.data;
  if (!items.length) return <><Empty icon="bell" title={words.empty.inbox.title}>{words.empty.inbox.body}</Empty>{topics}</>;

  const open = async (one: Notification) => {
    if (going) return;
    feel('dotyk');
    if (!one.read) void read.run({ ids: [one.id] });
    if (one.link.to === 'inbox') return;
    // A screen of the city opens over the panel, so the way back leads here.
    const place = targetOf({ from: 'notification', link: one.link }, business)?.place;
    if (place && worldOf(place.name) === 'guest' && !isTab(place.name)) return push(place.name, place.params);
    setGoing(one.id);
    const result = await openTarget(worlds, { from: 'notification', link: one.link });
    setGoing(null);
    if (result === 'refused' || result === 'foreign') {
      feel('odmowa');
      say(t(result));
    } else if (result === 'opened') onLeave?.();
  };
  const readAll = async () => {
    const done = await read.run({ ids: 'all' });
    if (done.ok) feel('zgoda');
    else sayWhy(done.error);
  };

  const now = data.serverNow();
  const mine = items.filter((one) => !ofFirm(one));
  const firm = items.filter(ofFirm);
  const unread = firm.filter((one) => !one.read).length;
  const byDay = (all: Notification[]) => {
    const days = new Map<string, Notification[]>();
    for (const one of all) days.set(dateKey(one.at), [...(days.get(dateKey(one.at)) ?? []), one]);
    return [...days].map(([day, some]) => ({ day, name: f.day(day, { now }).replace(/^./, (first) => first.toUpperCase()), some }));
  };
  const line = (one: Notification) => {
    const [, icon, hue] = signOf(one.kind);
    const venueId = 'venueId' in one.link && !ofFirm(one) ? one.link.venueId : null;
    const venue = venueId ? pins?.find(({ id }) => id === venueId) : undefined;
    return (
      <button key={one.id} type="button" className="news-row" data-press="" data-new={!one.read || undefined} data-busy={going === one.id || undefined} disabled={one.read && one.link.to === 'inbox'} aria-label={`${one.read ? '' : `${t('unread')}. `}${one.title}. ${one.body}`} onClick={() => void open(one)}>
        {venue ? <ZnakLokalu venue={venue} size={42} /> : <Pinned icon={icon} hue={hue} />}
        <span><b>{one.title}</b><small>{one.body}</small></span>
        <span className="news-when"><time>{f.time(one.at)}</time>{one.read ? null : <i className="u-dot k-pop" {...barwa(37)} />}</span>
      </button>
    );
  };
  return (
    <>
      {items.some((one) => !one.read) ? <TextButton disabled={read.busy} onPress={() => void readAll()}>{t('readAll')}</TextButton> : null}
      {firm.length ? <Fold title={t('fromFirm')} icon="shop" hue={37} {...(unread && { value: t('newOnes', { count: unread }) })}>{byDay(firm).map(({ day, name, some }) => <section key={day} className="news-firm"><h3>{name}</h3>{some.map(line)}</section>)}</Fold> : null}
      {byDay(mine).map(({ day, name, some }) => <Group key={day} title={name}>{some.map(line)}</Group>)}
      {mine.length ? null : <Empty icon="bell" title={words.empty.inbox.title}>{words.empty.inbox.body}</Empty>}
      <div ref={end} />
      {list.moreError ? <Problem title={t('noOlder')} onAgain={() => void loadMore()} /> : !hasMore && topics}
    </>
  );
}
