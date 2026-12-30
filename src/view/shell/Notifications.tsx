/** What is new, from the top edge: the newest few, one tap to where each of them leads. The whole list is `guest.inbox`. */
import { useQuery, useMutation, data } from '../api';
import type { Notification } from '../api/contract';
import { feel } from '../feel/feel';
import { defineCopy, useFormat, useT } from '../i18n/core';
import { say } from '../kit/say';
import { worlds } from './app';
import { openTarget } from './deeplinks';
import type { SheetProps } from './sheets';
import './notifications.css';

const copy = defineCopy({
  pl: {
    title: 'Powiadomienia', read: 'Oznacz jako przeczytane', all: 'Zobacz wszystkie', empty: 'Na razie cisza. Tu przyjdą odpowiedzi lokali i wieści od znajomych.',
    failed: 'Powiadomienia się nie wczytały.', again: 'Spróbuj ponownie', loading: 'Wczytujemy', unread: 'Nowe', refused: 'Tego miejsca nie możesz otworzyć na tym koncie', foreign: 'To już nigdzie nie prowadzi',
  },
  en: {
    title: 'Notifications', read: 'Mark all as read', all: 'See all', empty: 'All quiet for now. Answers from venues and news from friends will land here.',
    failed: 'Your notifications did not load.', again: 'Try again', loading: 'Loading', unread: 'New', refused: 'This account cannot open that place', foreign: 'This no longer leads anywhere',
  },
  it: {
    title: 'Notifiche', read: 'Segna come letti', all: 'Vedi tutte', empty: 'Per ora tutto tace. Qui arriveranno le risposte dei locali e le novità degli amici.',
    failed: 'Le notifiche non si sono caricate.', again: 'Riprova', loading: 'Carichiamo', unread: 'Nuova', refused: 'Con questo account non puoi aprire quel posto', foreign: 'Non porta più da nessuna parte',
  },
});

const SHOWN = 5;

export default function Notifications({ close }: SheetProps<'notifications'>) {
  const t = useT(copy);
  const f = useFormat();
  const list = useQuery('inbox.list', {});
  const read = useMutation('inbox.markRead', {
    optimistic: (change, { ids }) => change('inbox.list', (page) => ({ ...page, items: page.items.map((one) => (ids === 'all' || ids.includes(one.id) ? { ...one, read: true } : one)) })),
  });
  const items = list.data?.items ?? [];
  const now = data.serverNow();

  const open = async (one: Notification) => {
    feel('dotyk');
    if (!one.read) void read.run({ ids: [one.id] });
    if (one.link.to === 'inbox') return;
    close();
    const result = await openTarget(worlds, { from: 'notification', link: one.link });
    if (result === 'refused' || result === 'foreign') say(t(result), { at: 'top' });
  };
  return (
    <div className="news">
      <header>
        <h2>{t('title')}</h2>
        {items.some((one) => !one.read) && <button type="button" disabled={read.busy} onClick={() => void read.run({ ids: 'all' }).then((done) => done.ok && feel('zgoda'))}>{t('read')}</button>}
      </header>
      {list.status === 'loading' && <div role="status" aria-label={t('loading')}>{[0, 1, 2].map((i) => <div key={i} className="news-wait" style={{ opacity: 1 - i * 0.28 }} />)}</div>}
      {list.status === 'error' && <p role="alert">{t('failed')} <button type="button" onClick={list.refetch}>{t('again')}</button></p>}
      {list.status === 'ready' && !items.length && <p>{t('empty')}</p>}
      {items.slice(0, SHOWN).map((one, i) => (
        <button key={one.id} type="button" className="news-one" style={{ animationDelay: `${i * 45}ms` }} onClick={() => void open(one)}>
          <i data-new={!one.read || undefined} role={one.read ? undefined : 'img'} aria-label={one.read ? undefined : t('unread')} />
          <span><b>{one.title}</b><small>{one.body}</small></span>
          <time>{f.relative(one.at, { now })}</time>
        </button>
      ))}
      {items.length > 0 && (
        <button type="button" className="news-all" onClick={() => {
          close();
          void worlds.open({ name: 'guest.inbox', params: {} }, { tab: 'guest.me' });
        }}
        >
          {t('all')}
        </button>
      )}
    </div>
  );
}
