/** Everything we talk about in one list: two people, a crew, an evening. The nearest evening stands on top, the time capsules and the groups of the town under it. */
import { memo, useState, type CSSProperties } from 'react';
import { usePages, useQuery } from '../../api';
import { GROUP_TOPICS } from '../../config/business';
import type { CapsuleCard, Room, RoomCard, TalkCard } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { counted } from '../../i18n/glossary';
import { Button, feel, Icon, pressOf, SearchField, Wait, ZnakLokalu } from '../../kit';
import { router, sheets } from '../../shell/app';
import { barwa } from '../../theme';
import { useSaid } from '../kapsula/say';
import { Shell } from '../kapsula/Shell';
import { ZnakRozmowy } from '../rozmowa/parts';
import { THEME_HUE } from '../rozmowa/look';
import { bare, openCard } from './go';
import { GroupAskCard } from './Groups';
import { cap, firstName, serverNow, Trouble, useWords } from './parts';
import { KIND } from './part';
import { Start } from './Start';
import { words } from './words';
import '../kapsula/kapsula.css';

/** With fewer conversations than this everything is seen at once. */
const SEARCH_FROM = 8;

export function Talks({ active }: { active: boolean }) {
  const t = useT(words);
  const g = useWords();
  const talks = usePages('talks.list', {}, { pollMs: active ? 15_000 : false });
  const rooms = useQuery('rooms.mine', {}, { pollMs: active ? 30_000 : false }).data;
  const evening = rooms?.filter((room) => Date.parse(room.revealAt) > serverNow()).sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  const room = useQuery('rooms.get', { roomId: evening?.id ?? '' }, { enabled: evening !== undefined, pollMs: active ? 20_000 : false }).data;
  const asks = useQuery('groups.asks').data ?? [];
  const capsules = useQuery('capsules.list').data;
  const [typed, setTyped] = useState('');
  if (talks.status === 'loading') return <Wait blocks={[1.2, 0.8, 0.8, 0.8]} />;
  if (talks.status === 'error') return <Trouble error={talks.error} onAgain={() => void talks.refetch()} />;
  const all = talks.data.items;
  const word = bare(typed);
  // The evening on the card is not told twice.
  const list = word ? all.filter(({ name }) => bare(name).includes(word)) : all.filter(({ id }) => id !== evening?.id);
  const ready = capsules?.some(({ state }) => state === 'ready') ?? false;
  const shelf = capsules ? <Capsules all={capsules} /> : null;
  return (
    <>
      {word ? null : (
        <>
          {asks.map((ask) => <GroupAskCard key={ask.id} ask={ask} />)}
          {evening ? <Evening card={evening} room={room?.id === evening.id ? room : undefined} unread={all.find(({ id }) => id === evening.id)?.unread ?? 0} /> : null}
          {ready ? shelf : null}
        </>
      )}
      {all.length >= SEARCH_FROM || typed ? <SearchField label={t('findTalk')} clearLabel={t('clear')} value={typed} onChange={setTyped} autoComplete="off" enterKeyHint="search" /> : null}
      {list.length ? <ul className="zn-panel">{list.map((talk, i) => <Row key={talk.id} talk={talk} turn={Math.min(i, 8)} />)}</ul>
        : word ? <p className="zn-none">{t('nobodyHere', { word: typed.trim() })}</p>
          : evening ? null : <Start text={t('noTalksText')} table="evening"><Button icon="plus" onPress={() => sheets.open('crew-start', {})}>{t('startFirst')}</Button></Start>}
      {talks.hasMore && !word ? <Button look="soft" busy={talks.loadingMore} onPress={() => void talks.loadMore()}>{g.buttons.show}</Button> : null}
      {word ? null : (
        <div className="zn-end">
          {ready ? null : shelf}
          <Around />
        </div>
      )}
    </>
  );
}

const SORT = {
  // These carry their own name in `text`.
  venue: null, offer: null, event: null, booking: null, photo: 'sPhoto', voice: 'sVoice', sticker: 'sSticker', eta: 'sEta', here: 'sHere', draw: 'sDraw', poll: 'sPoll', plan: 'sPlan', moment: 'sMoment', removed: 'sRemoved',
} as const;
/** The words of the last line, so that a photo or a recording does not look like nothing. */
function useLast(): (talk: TalkCard) => string {
  const t = useT(words);
  return ({ last, kind }) => {
    if (!last) return t('quiet');
    const author = firstName(last.author.name);
    if (last.type === 'info' && last.info !== 'voted' && last.info !== 'photo') {
      if (last.info === 'created' && kind === 'crew') return last.me ? t('iFounded') : t('founded', { name: author });
      if (last.info === 'joined' && !last.me) return t('cameIn', { name: author });
      return kind === 'crew' ? t('lastChange') : t('quiet');
    }
    const who = last.me ? t('youSaid') : kind === 'pair' ? '' : author;
    const sort = last.type === 'text' ? null : last.type === 'info' ? (last.info === 'voted' ? 'sVoted' : 'sPhoto') : SORT[last.type];
    const what = [sort && t(sort), last.text].filter(Boolean).join(': ');
    return who ? `${who}: ${what}` : what;
  };
}

const Row = memo(function Row({ talk, turn }: { talk: TalkCard; turn: number }) {
  const t = useT(words);
  const f = useFormat();
  const last = useLast()(talk);
  const now = serverNow();
  const age = now - Date.parse(talk.at);
  const when = age < 86_400_000 && f.day(talk.at, { now }) === f.day(new Date(now).toISOString(), { now }) ? f.time(talk.at) : f.day(talk.at, { now });
  return (
    <li className="zn-talk k-rise" data-new={talk.unread > 0 || undefined} style={{ '--turn': turn } as CSSProperties} {...barwa(THEME_HUE[talk.theme])}>
      <button type="button" data-press="" data-morph={`talk-${talk.id}`} aria-label={[talk.name, talk.unread ? t('unread', { count: talk.unread }) : '', last].filter(Boolean).join(', ')}
        onClick={(event) => { feel('rosnie'); openCard(talk, pressOf(event, event.currentTarget, `talk-${talk.id}`)); }}>
        <ZnakRozmowy talk={talk} size={50} />
        <span className="zn-row-main"><b>{talk.name}</b><small>{last}</small></span>
        <span className="zn-talk-end">
          <time>{talk.pinned ? <Icon name="pin" size={13} weight={2.6} label={t('pinned')} /> : null}{talk.muted ? <Icon name="bell" size={13} weight={2.4} label={t('muted')} /> : null}{when}</time>
          {talk.unread ? <i>{Math.min(talk.unread, 99)}</i> : null}
        </span>
      </button>
    </li>
  );
});

/** The nearest evening: when, who, and what is still to be decided. The vote itself is inside. */
function Evening({ card, room, unread }: { card: RoomCard; room: Room | undefined; unread: number }) {
  const t = useT(words);
  const f = useFormat();
  const locale = useLocale();
  const voted = room?.votes.some(({ mine }) => mine) ?? true;
  const { leading } = card;
  const say = !voted ? t('voteNow') : leading ? t('leadsNow', { venue: leading.name }) : t('noPlaceYet');
  return (
    <button type="button" className="zn-big" data-press="" data-morph={`talk-${card.id}`} {...barwa(KIND.evening)}
      onClick={(event) => { feel('rosnie'); openCard({ id: card.id, kind: 'evening' }, pressOf(event, event.currentTarget, `talk-${card.id}`)); }}>
      {leading ? <ZnakLokalu venue={leading} size={64} rim /> : <ZnakRozmowy talk={{ kind: 'evening', name: card.name, theme: 'sky' }} size={64} />}
      <span><b>{card.name}</b><small>{cap(f.moment(card.startsAt, { now: serverNow() }))}, {counted(locale, card.members, 'person')}</small><small data-strong="">{say}</small></span>
      {unread ? <i className="zn-count" aria-label={t('unread', { count: unread })}>{unread}</i> : null}
      <Icon name="next" size={20} weight={2.8} />
    </button>
  );
}

/** One card for all of them: the one that can be opened now, otherwise the one that opens first. */
function Capsules({ all }: { all: readonly CapsuleCard[] }) {
  const t = useT(words);
  const said = useSaid();
  const waits = all.filter(({ state }) => state === 'filling' || state === 'sealed').sort((a, b) => (a.closesAt ?? a.opensAt).localeCompare(b.closesAt ?? b.opensAt));
  const ready = all.filter(({ state }) => state === 'ready');
  const next = ready[0] ?? waits[0];
  return (
    <button type="button" className="zn-big" data-press="" data-ready={ready.length > 0 || undefined} {...barwa(KIND.capsule)} onClick={(event) => { feel('rosnie'); router.push('guest.capsules', {}, pressOf(event, event.currentTarget)); }}>
      <Shell size={58} part={ready.length ? 0.24 : 0} />
      <span><b>{t('capsules')}</b><small>{next ? `${next.name}: ${said(next).line}` : t('noCapsules')}</small></span>
      <Icon name="next" size={20} weight={2.8} />
    </button>
  );
}

/** The way to people I do not know yet: a run, a board game, a coffee. */
function Around() {
  const t = useT(words);
  const f = useFormat();
  return (
    <button type="button" className="zn-line" data-press="" onClick={(event) => { feel('rosnie'); router.push('guest.groups', {}, pressOf(event, event.currentTarget)); }}>
      <Icon name="people" size={22} /><span>{t('groupsAround')}<small>{[GROUP_TOPICS.games, GROUP_TOPICS.sport, GROUP_TOPICS.coffee].map((one) => f.pick(one)).join(', ')}</small></span><Icon name="next" size={18} weight={2.6} />
    </button>
  );
}
