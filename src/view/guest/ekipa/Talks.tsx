/** Every conversation in one list: two people, a crew, an evening. The nearest evening stands on top with its vote. */
import { memo, useState, type CSSProperties } from 'react';
import { useMutation, usePages, useQuery, useSession } from '../../api';
import type { Room, RoomCard, TalkCard } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { counted } from '../../i18n/glossary';
import { Button, feel, Icon, IconWord, pressOf, SearchField, Wait, ZnakLokalu } from '../../kit';
import { router, sheets } from '../../shell/app';
import { barwa } from '../../theme';
import { useVote } from '../pokoj/Where';
import { Twarze, ZnakRozmowy } from '../rozmowa/parts';
import { THEME_HUE } from '../rozmowa/look';
import { newEvening } from './evening';
import { bare, openCard } from './go';
import { cap, firstName, Refusal, serverNow, Trouble, useWords } from './parts';
import { words } from './words';

/** With fewer conversations than this everything is seen at once. */
const SEARCH_FROM = 7;

export function Talks({ active }: { active: boolean }) {
  const t = useT(words);
  const g = useWords();
  const talks = usePages('talks.list', {}, { pollMs: active ? 15_000 : false });
  const rooms = useQuery('rooms.mine', {}, { pollMs: active ? 30_000 : false }).data;
  const evening = rooms?.filter((room) => Date.parse(room.revealAt) > serverNow()).sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  const room = useQuery('rooms.get', { roomId: evening?.id ?? '' }, { enabled: evening !== undefined, pollMs: active ? 20_000 : false }).data;
  const [typed, setTyped] = useState('');
  if (talks.status === 'loading') return <Wait blocks={[0.6, 1.4, 0.8, 0.8]} />;
  if (talks.status === 'error') return <Trouble error={talks.error} onAgain={() => void talks.refetch()} />;
  const all = talks.data.items;
  const word = bare(typed);
  const list = word ? all.filter(({ name }) => bare(name).includes(word)) : all;
  const newCrew = async () => {
    const made = await sheets.ask('talk-new', {});
    if (made) router.push('guest.talk', { talkId: made.talkId });
  };
  return (
    <>
      <div className="zn-three">
        <IconWord icon="people" onPress={() => void newCrew()}>{t('newCrew')}</IconWord>
        <IconWord icon="calendar" onPress={() => void newEvening()}>{t('newEvening')}</IconWord>
        <IconWord icon="qr" onPress={() => sheets.open('crew-code', {})}>{t('haveCode')}</IconWord>
      </div>
      {evening && !word ? <Evening card={evening} room={room?.id === evening.id ? room : undefined} /> : null}
      {all.length >= SEARCH_FROM || typed ? <SearchField label={t('findTalk')} clearLabel={t('clear')} value={typed} onChange={setTyped} autoComplete="off" enterKeyHint="search" /> : null}
      {list.length ? <ul className="zn-panel">{list.map((talk, i) => <Row key={talk.id} talk={talk} turn={Math.min(i, 8)} />)}</ul>
        : word ? <p className="zn-none">{t('nobodyHere', { word: typed.trim() })}</p>
          : <section className="zn-alone"><h2>{t('noTalks')}</h2><p>{t('noTalksText')}</p><Button icon="people" onPress={() => void newCrew()}>{t('newCrew')}</Button></section>}
      {talks.hasMore && !word ? <Button look="soft" busy={talks.loadingMore} onPress={() => void talks.loadMore()}>{g.buttons.show}</Button> : null}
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
    if (last.type === 'info' && last.info !== 'voted' && last.info !== 'photo') return t('lastChange');
    const who = last.me ? t('youSaid') : kind === 'pair' ? '' : firstName(last.author.name);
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
          {talk.unread ? <i data-called={talk.called || undefined}>{talk.called ? '@' : ''}{Math.min(talk.unread, 99)}</i> : null}
        </span>
      </button>
    </li>
  );
});

/** „Gdzie idziemy”: one field split between the places. A touch votes, the wider one leads. */
function Evening({ card, room }: { card: RoomCard; room: Room | undefined }) {
  const t = useT(words);
  const f = useFormat();
  const locale = useLocale();
  const me = useSession()?.me?.id;
  const vote = useMutation('rooms.vote', useVote());
  const votes = [...(room?.votes ?? [])].sort((a, b) => b.count - a.count).slice(0, 3);
  const most = votes[0]?.count ?? 0;
  const open = (press: Parameters<typeof openCard>[1]) => openCard({ id: card.id, kind: 'evening' }, press);
  return (
    <section className="zn-evening">
      <button type="button" className="zn-evening-head" data-press="" onClick={(event) => { feel('rosnie'); open(pressOf(event, event.currentTarget)); }}>
        <span><b>{card.name}</b><small>{cap(f.moment(card.startsAt, { now: serverNow() }))}, {counted(locale, card.members, 'person')}</small></span>
        {room ? <Twarze people={room.people} size={36} max={3} /> : null}
        <Icon name="next" size={20} weight={2.8} />
      </button>
      {votes.length ? (
        <div className="zn-split" role="group" aria-label={t('whereTo')}>
          {votes.map(({ venue, count, voters, mine }) => (
            <button key={venue.id} type="button" data-press="" aria-pressed={mine} aria-label={`${venue.name}, ${t('votes', { count })}`} style={{ flexGrow: 1 + count * 0.55 }} {...barwa(venue)}
              onClick={() => { feel('wybor'); void vote.run({ roomId: card.id, venueId: mine ? null : venue.id }); }}>
              <ZnakLokalu venue={venue} size={34} rim />
              <b>{venue.name}</b>
              <span>{count ? <Twarze people={(room?.people ?? []).filter(({ id }) => voters.includes(id)).sort((a, b) => Number(b.id === me) - Number(a.id === me))} size={24} max={3} /> : null}<i>{count === most && count > (votes[1]?.count ?? 0) ? t('leads') : t('votes', { count })}</i></span>
            </button>
          ))}
        </div>
      ) : <Button icon="plus" onPress={open}>{t('propose')}</Button>}
      <Refusal error={vote.error} />
    </section>
  );
}
