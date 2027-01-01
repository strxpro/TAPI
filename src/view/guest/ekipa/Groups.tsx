/** My crews and the open groups of the town, under one search. */
import { useDeferredValue, useRef, useState, type CSSProperties } from 'react';
import { useMutation, usePages, useQuery, useTown } from '../../api';
import type { GroupAsk, GroupList, GroupTopic, OpenGroup } from '../../api/contract';
import { GROUP_TOPICS } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { counted } from '../../i18n/glossary';
import { Button, feel, Icon, IconButton, Person, pressOf, Screen, SearchField, useAct, Wait } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { Bar } from '../miasto/Bar';
import { useLook } from '../miasto/known';
import { THEME_HUE } from '../rozmowa/look';
import { Twarze, ZnakRozmowy } from '../rozmowa/parts';
import { dye, openCard } from './go';
import { firstName, Trouble, useWords } from './parts';
import { KIND } from './part';
import { words } from './words';
import '../miasto/miasto.css';
import '../rozmowa/talk.css';
import './ekipa.css';

const TOPICS = Object.keys(GROUP_TOPICS) as GroupTopic[];

export default function Groups({ entryKey }: ScreenProps<'guest.groups'>) {
  const t = useT(words);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  useLight(entryKey, KIND.crew);
  return (
    <div className="zn" {...barwa(KIND.crew)}>
      <Screen scroll scrollRef={box} ground={useLook() === 'dark' ? 'glow' : 'full'}><Bar title={t('groups')} /><All /></Screen>
    </div>
  );
}

function All() {
  const t = useT(words);
  const f = useFormat();
  const g = useWords();
  const { town } = useTown();
  const [typed, setTyped] = useState('');
  const [topic, setTopic] = useState<GroupTopic | null>(null);
  const text = useDeferredValue(typed.trim());
  const groups = usePages('groups.list', { town: town.id, ...(topic && { topic }), ...(text && { text }) }, { keepPrevious: true });
  const asks = useQuery('groups.asks').data ?? [];
  const found = async () => {
    const made = await sheets.ask('talk-new', {});
    if (made) router.push('guest.talk', { talkId: made.talkId });
  };
  const start = async () => {
    const made = await sheets.ask('talk-new', {});
    if (made) sheets.open('crew-open', { talkId: made.talkId });
  };
  if (groups.status === 'loading') return <Wait blocks={[0.6, 0.8, 1.2, 1.2]} />;
  if (groups.status === 'error') return <Trouble error={groups.error} onAgain={() => void groups.refetch()} />;
  const { mine, items } = groups.data;
  const others = items.filter(({ my }) => my === 'none' || my === 'asked');
  const looking = text !== '' || topic !== null;
  return (
    <>
      <div className="zn-find">
        <SearchField label={t('findGroup')} clearLabel={t('clear')} value={typed} onChange={setTyped} autoComplete="off" enterKeyHint="search" />
        <button type="button" className="zn-add" data-press="" onClick={() => { feel('dotyk'); void start(); }}><Icon name="plus" size={21} weight={2.8} />{t('found')}</button>
      </div>
      {asks.map((ask) => <GroupAskCard key={ask.id} ask={ask} />)}
      <section className="zn-floor">
        <h2>{t('mineCrews')}</h2>
        {mine.length ? <ul className="zn-mycrews">{mine.map((one, i) => <Crew key={one.id} one={one} turn={i} />)}</ul>
          : looking ? <p className="zn-none">{t('nobodyHere', { word: typed.trim() || (topic ? f.pick(GROUP_TOPICS[topic]) : '') })}</p>
            : <div className="zn-alone"><p>{t('noCrews')}</p><Button icon="people" onPress={() => void found()}>{t('newCrew')}</Button></div>}
      </section>
      <section className="zn-floor">
        <h2>{t('openGroups')}<small>{f.pick(town.name)}</small></h2>
        <div className="zn-topics" role="group" aria-label={t('topic')}>
          {TOPICS.map((id) => <button key={id} type="button" data-press="" aria-pressed={topic === id} onClick={() => { feel('wybor'); setTopic(topic === id ? null : id); }}>{f.pick(GROUP_TOPICS[id])}</button>)}
        </div>
        {others.length ? others.map((one, i) => <Open key={one.id} one={one} turn={Math.min(i, 6)} />)
          : <div className="zn-alone"><h2>{t(looking ? 'noneSuch' : 'noneOpen')}</h2><p>{t('noneOpenText')}</p>
            {looking ? <Button look="soft" onPress={() => { setTyped(''); setTopic(null); }}>{t('showAll')}</Button> : null}<Button icon="plus" onPress={() => void start()}>{t('foundOne')}</Button></div>}
        {groups.hasMore ? <Button look="soft" busy={groups.loadingMore} onPress={() => void groups.loadMore()}>{g.buttons.show}</Button> : null}
      </section>
    </>
  );
}

function Crew({ one, turn }: { one: GroupList['mine'][number]; turn: number }) {
  const t = useT(words);
  const locale = useLocale();
  return (
    <li className="zn-crew k-rise" style={{ '--turn': turn } as CSSProperties} {...barwa(dye(THEME_HUE[one.theme], KIND.crew))}>
      <button type="button" data-press="" data-morph={`talk-${one.id}`} onClick={(event) => { feel('rosnie'); openCard(one, pressOf(event, event.currentTarget, `talk-${one.id}`)); }}>
        <ZnakRozmowy talk={one} size={54} /><b>{one.name}</b><span className="zn-crew-who"><Twarze people={one.faces} size={30} max={3} /><small>{counted(locale, one.members, 'person')}{one.open ? `, ${t('isOpen')}` : ''}</small></span>
        {one.unread ? <i className="zn-count">{one.unread}</i> : null}
      </button>
      <IconButton icon="more" look="bare" label={t('crewMore', { name: one.name })} onPress={() => { feel('dotyk'); sheets.open('crew-open', { talkId: one.id }); }} />
    </li>
  );
}

/** Anybody may ask to come in. A refusal is never told: the question simply goes on waiting. */
function Open({ one, turn }: { one: OpenGroup; turn: number }) {
  const t = useT(words);
  const f = useFormat();
  const locale = useLocale();
  const ask = useMutation('groups.ask', { reason: 'crew' });
  const back = useMutation('groups.cancelAsk');
  const send = useAct(async () => {
    const done = await ask.run({ groupId: one.id });
    if (done.ok) feel('poszlo');
    return done;
  });
  const take = useAct(() => back.run({ groupId: one.id }));
  return (
    <article className="zn-group k-rise" style={{ '--turn': turn } as CSSProperties} {...barwa(dye(THEME_HUE[one.theme], KIND.crew))}>
      <header><ZnakRozmowy talk={{ ...one, kind: 'crew' }} size={56} /><span><b>{one.name}</b><small>{f.pick(GROUP_TOPICS[one.topic])}, {counted(locale, one.members, 'person')}</small></span></header>
      {one.about ? <p>{one.about}</p> : null}
      {one.my === 'asked' ? <div className="zn-asked"><span><Icon name="clock" size={18} weight={2.4} />{t('groupAsked')}</span><Button size="small" look="soft" act={take}>{t('takeBack')}</Button></div>
        : one.full ? <p className="zn-full">{t('full')}</p> : <Button size="small" act={send}>{t('askIn')}</Button>}
    </article>
  );
}

export function GroupAskCard({ ask }: { ask: GroupAsk }) {
  const t = useT(words);
  const answer = useMutation('groups.answer');
  const say = async (accept: boolean) => {
    const done = await answer.run({ askId: ask.id, accept });
    if (done.ok) feel(accept ? 'zgoda' : 'cofnij');
    return done;
  };
  const yes = useAct(() => say(true), { back: false });
  const name = firstName(ask.person.name);
  return (
    <section className="zn-ask k-rise" aria-label={t('wantsGroup', { name, group: ask.group.name })} {...barwa(293)}>
      <Person name={ask.person.name} id={ask.person.id} avatar={ask.person.avatar} size={52} silent />
      <p><b>{name}</b><small>{t('toGroup', { group: ask.group.name })}</small>{ask.text ? <q>{ask.text}</q> : null}</p>
      <Button size="small" act={yes}>{t('letIn')}</Button>
      <IconButton icon="close" look="soft" label={t('refuse', { name })} disabled={answer.busy} onPress={() => void say(false)} />
    </section>
  );
}
