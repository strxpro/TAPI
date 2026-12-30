import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { data, isApiError, useMutation, useProblem, useQuery } from '../../api';
import type { DecisionReason, Id, Iso, QueueItem } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { errorWords } from '../../i18n/glossary';
import { Decide, feel, Icon, Item, Line, List, Offline, PageHead, Problem, say, Screen, SectionHead, Stat, Wait, type DecideHandle, type Side, type Tone } from '../../kit';
import { router, sheets, useBlock, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Lead } from '../parts';
import { Card } from './Card';
import { copy } from './copy';
import { asksWhy, reasonsFor } from './reasons';
import { similarTo } from './similar';
import { Undo } from './Undo';
import { Why, type Said } from './Why';
import { ICONS, nameOf, wordsOf } from './words';
import './queue.css';

interface Done {
  decisionId: Id;
  undoUntil: Iso;
  item: QueueItem;
  side: Side;
  text: string;
}
/** The card has left, its reason has not been given yet. `end(false)` brings it back. */
interface Asking {
  item: QueueItem;
  side: Side;
  end(decided: boolean): void;
}
const NONE: readonly QueueItem[] = [];
/** This many edges of cards show under the one on top. */
const EDGES: readonly Tone[] = ['card', 'card'];

export default function Queue({ active, entryKey }: ScreenProps<'admin.queue'>) {
  const t = useT(copy);
  const locale = useLocale();
  const f = useFormat();
  const queue = useQuery('admin.queue.list', { limit: 30 });
  const pins = useQuery('venues.pins');
  const decide = useMutation('admin.queue.decide');
  const undo = useMutation('admin.queue.undo');
  const card = useRef<DecideHandle>(null);
  /** Decided here, still in the answer from before. */
  const [gone, setGone] = useState<readonly Id[]>([]);
  /** Put off: they wait at the bottom of the pile until the app is opened again. */
  const [later, setLater] = useState<readonly Id[]>([]);
  /** The one that came back stays on top, whatever its deadline. */
  const [pinned, setPinned] = useState<QueueItem | null>(null);
  const [last, setLast] = useState<Done | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [worked, setWorked] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const problem = useProblem(queue.error);
  // Back in the middle of a decision takes back the decision, not the screen.
  const unask = useCallback(() => {
    asking?.end(false);
    return true;
  }, [asking]);
  useBlock(entryKey, asking !== null && !decide.busy, unask);

  const all = queue.data?.items ?? NONE;
  const items = useMemo(() => {
    const open = all.filter(({ id }) => !gone.includes(id) && id !== pinned?.id);
    return [...(pinned ? [pinned] : []), ...open.filter(({ id }) => !later.includes(id)), ...later.flatMap((id) => open.filter((item) => item.id === id))];
  }, [all, gone, later, pinned]);
  // A fresh answer without it means that somebody else has decided it meanwhile.
  useEffect(() => setPinned((now) => (now && all.some(({ id }) => id === now.id) ? now : null)), [all]);
  const item = items[0];
  const total = Object.values(queue.data?.counts ?? {}).reduce((sum, count) => sum + count, 0) - all.filter(({ id }) => gone.includes(id)).length;
  const similar = useMemo(() => (item?.kind === 'venue' || item?.kind === 'venue_claim' ? similarTo(item.venue, pins.data ?? []).slice(0, 3) : []), [item, pins.data]);

  const leave = (one: QueueItem) => {
    setGone((ids) => [...ids, one.id]);
    setPinned((now) => (now?.id === one.id ? null : now));
  };
  const post = async (one: QueueItem, side: Side, said?: { reason: DecisionReason; text: string }): Promise<boolean> => {
    const done = await decide.run({ itemId: one.id, approve: side === 'yes', ...said });
    if (done.ok) {
      const words = wordsOf(one, t);
      setLast({ ...done.value, item: one, side, text: side === 'yes' ? words.didYes : words.didNo });
      setWorked(true);
      leave(one);
      return true;
    }
    if (!done.error) return false;
    // Somebody else was faster: the matter is closed, so the next one comes.
    if (isApiError(done.error, 'conflict') || isApiError(done.error, 'not_found')) {
      say(t('gone'), { at: 'top' });
      leave(one);
      return true;
    }
    const words = errorWords(done.error, locale, (at) => f.moment(at, { now: data.serverNow() }));
    say(`${words.title}. ${words.body}`, { at: 'top', urgent: true });
    return false;
  };
  const onDecide = (one: QueueItem) => (side: Side): Promise<boolean> | boolean => {
    if (one.kind === 'account_deletion' && side === 'no') {
      putOff(one.id);
      return true;
    }
    if (!asksWhy(one, side === 'yes')) return post(one, side);
    return new Promise((resolve) => {
      setAsking({ item: one, side, end: (decided) => { setAsking(null); resolve(decided); } });
    });
  };
  const putOff = (id: Id) => {
    setPinned((now) => (now?.id === id ? null : now));
    setLater((ids) => [...ids.filter((other) => other !== id), id]);
  };
  const more = async (one: QueueItem) => {
    if ((await sheets.ask('admin-matter', { itemId: one.id }, { restore: true })) === 'later') putOff(one.id);
  };
  const takeBack = async () => {
    if (!last) return;
    const { item: one, side, decisionId } = last;
    const done = await undo.run({ decisionId });
    if (!done.ok) {
      // Without an answer the way back stays open for as long as the server keeps it open.
      if (!isApiError(done.error, 'offline') && !isApiError(done.error, 'server')) setLast(null);
      if (done.error) say(errorWords(done.error, locale, (at) => f.moment(at)).title, { at: 'top', urgent: true });
      return;
    }
    asking?.end(false);
    setLast(null);
    card.current?.back(side);
    setGone((ids) => ids.filter((id) => id !== one.id));
    setPinned(one);
  };

  const now = data.serverNow();
  const today = f.date(new Date(now).toISOString(), 'weekday');
  if (queue.status === 'loading') return <Screen><PageHead eyebrow={today} title={t('title')} /><Wait blocks={[2, 2, 0.6]} /></Screen>;
  if (queue.status === 'error' || !queue.data) {
    return <Screen><PageHead eyebrow={today} title={t('title')} />{queue.error?.code === 'offline' ? <Offline onAgain={queue.refetch} /> : <Problem {...(problem && { title: problem.title })} onAgain={queue.refetch}>{problem?.body}</Problem>}</Screen>;
  }
  const deadline = ({ dueAt, at }: QueueItem) =>
    dueAt === null ? t('since', { when: f.relative(at, { now }) }) : Date.parse(dueAt) < now ? `${t('late')}: ${f.moment(dueAt, { now })}` : t('due', { when: f.moment(dueAt, { now }) });
  const words = item && wordsOf(item, t);
  const rest = items.slice(1);
  const said = async (what: Said) => {
    if (asking && (await post(asking.item, asking.side, what))) asking.end(true);
  };
  /** Takes one out of the row, whatever its deadline. */
  const first = (one: QueueItem) => {
    setLater((ids) => ids.filter((id) => id !== one.id));
    setPinned(one);
    box.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  return (
    <Screen scroll scrollRef={box}>
      <PageHead eyebrow={today} title={item ? t('matters', { count: total }) : t('empty')} {...(item ? {} : { sub: t('emptyText') })} />
      {item && words ? (
        <div className="aq-room" data-asking={asking ? '' : undefined}>
          <Decide ref={card} id={item.id} yes={words.yes} no={words.no} waiting={EDGES.slice(0, rest.length)} onDecide={onDecide(item)} disabled={asking !== null}>
            <Card item={item} ask={words.ask} when={deadline(item)} similar={similar} onMore={() => void more(item)} />
          </Decide>
          {asking ? (
            <div className="aq-why">
              <Why
                key={`${asking.item.id}-${asking.side}`}
                title={asking.side === 'yes' ? words.yes : words.no}
                about={nameOf(asking.item, t, f.money)}
                send={t('send')}
                reasons={reasonsFor(asking.item, asking.side === 'yes', similar.length > 0)}
                busy={decide.busy}
                onPick={(what) => void said(what)}
                onBack={() => asking.end(false)}
              />
            </div>
          ) : null}
        </div>
      ) : <Clean worked={worked} active={active} />}
      {rest.length && !asking ? (
        <>
          <SectionHead>{t('next')}</SectionHead>
          <List label={t('next')}>
            {rest.map((one) => <Item key={one.id} icon={ICONS[one.kind]} arrow={false} sub={`${t(`kind_${one.kind}`)} · ${deadline(one)}`} onPress={() => first(one)}>{nameOf(one, t, f.money)}</Item>)}
          </List>
        </>
      ) : null}
      <div className="aq-slot" />
      {last ? <Undo key={last.decisionId} until={last.undoUntil} text={last.text} busy={undo.busy} onUndo={() => void takeBack()} onEnd={() => setLast(null)} /> : null}
    </Screen>
  );
}

/** Nothing waits. */
function Clean({ worked, active }: { worked: boolean; active: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const log = useQuery('admin.audit.list', { limit: 50 });
  useEffect(() => {
    if (!worked || !active) return;
    const timer = setTimeout(() => feel('punkty'), 420);
    return () => clearTimeout(timer);
  }, [worked, active]);
  const now = data.serverNow();
  const decisions = (log.data?.items ?? []).filter(({ action }) => action === 'admin.queue.decide');
  const today = decisions.filter(({ at }) => f.daysAway(at, { now }) === 0).length;
  const last = decisions[0];
  return (
    <>
      <div className="aq-clean"><Icon name="check" size={48} weight={1.6} /></div>
      {today ? <Line><Stat name={t('todayName')} value={today} {...(last && { note: t('last', { when: f.time(last.at) }) })} /></Line> : null}
      <Lead look="paper" icon="doc" title={t('log')} sub={t('logText')} onPress={() => router.push('admin.audit', {})} />
    </>
  );
}
