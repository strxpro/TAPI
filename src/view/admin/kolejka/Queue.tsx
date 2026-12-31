import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { data, isApiError, useMutation, useProblem, useQuery } from '../../api';
import type { DecisionReason, Id, Iso, QueueItem, QueueKind } from '../../api/contract';
import { Big, Part, Way } from '../../biz/dzis/Sun';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { errorWords } from '../../i18n/glossary';
import { Chips, Count, Decide, feel, Icon, Offline, Problem, pressOf, say, Wait, type DecideHandle, type Press, type Side } from '../../kit';
import { router, sheets, useBlock, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { Desk } from '../parts';
import { Card } from './Card';
import { copy } from './copy';
import { asksWhy, reasonsFor } from './reasons';
import { similarTo } from './similar';
import { Undo } from './Undo';
import { Why, type Said } from './Why';
import { HUES, ICONS, nameOf, whatOf, wordsOf } from './words';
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
/** This many cards show their edge, with a name on it, under the one on top. */
const EDGES = 3;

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
  const [kind, setKind] = useState<QueueKind | null>(null);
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
  if (!queue.data) {
    return (
      <Desk name={t('title')} top={queue.status === 'error'
        ? <div className="su-card">{queue.error?.code === 'offline' ? <Offline onAgain={queue.refetch} /> : <Problem {...(problem && { title: problem.title })} onAgain={queue.refetch}>{problem?.body}</Problem>}</div>
        : <Wait blocks={[1, 2.4, 0.6]} />} />
    );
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
    feel('przeskok');
    setLater((ids) => ids.filter((id) => id !== one.id));
    setPinned(one);
    box.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const urgent = items.filter(({ dueAt }) => dueAt !== null && (Date.parse(dueAt) < now || f.daysAway(dueAt, { now }) === 0)).length;
  const back = last ? <Undo key={last.decisionId} hue={HUES[last.item.kind]} until={last.undoUntil} text={last.text} busy={undo.busy} onUndo={() => void takeBack()} onEnd={() => setLast(null)} /> : null;
  const kinds = (Object.keys(HUES) as QueueKind[]).filter((one) => rest.some((other) => other.kind === one));
  const shown = kind && kinds.includes(kind) ? rest.filter((one) => one.kind === kind) : rest;
  return (
    <Desk
      name={today}
      className="aq"
      scrollRef={box}
      top={
        <>
          <div className="aq-now" data-back={last && item ? '' : undefined}>
            {item ? <h2 className="k-sr">{t('matters', { count: total })}</h2> : null}
            {item ? <Big value={total} unit={t('plenty', { count: total })} share={0.52} label={t('matters', { count: total })} note={urgent ? t('dueToday', { count: urgent }) : t('noHurry')} /> : <div className="aq-clean"><Icon name="check" size={44} weight={2.6} /><h2>{t('empty')}</h2></div>}
            <Glance />
          </div>
          {item && words ? (
            <div className="aq-room" data-asking={asking ? '' : undefined}>
              {back}
              <div className="aq-deck su-card" {...barwa(HUES[item.kind])}>
                <Decide ref={card} id={item.id} yes={words.yes} no={words.no} onDecide={onDecide(item)} disabled={asking !== null}>
                  <Card item={item} ask={words.ask} when={deadline(item)} similar={similar} onMore={() => void more(item)} />
                </Decide>
              </div>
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
              ) : rest.length ? (
                <div className="aq-tabs" role="group" aria-label={t('next')} style={{ '--c': Math.min(EDGES, rest.length) } as CSSProperties}>
                  {rest.slice(0, EDGES).map((one, i) => (
                    <button key={one.id} type="button" className="aq-tab" data-press="" style={{ '--n': i } as CSSProperties} {...barwa(HUES[one.kind])} onPointerDown={() => feel('dotyk')} onClick={() => first(one)}>
                      <Icon name={ICONS[one.kind]} size={18} weight={2.3} /><b>{nameOf(one, t, f.money)}</b><small>{whatOf(one, t)}</small>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : <><Clean worked={worked} active={active} /><div className="aq-bare">{back}</div></>}
        </>
      }
    >
      {rest.length > EDGES && !asking ? (
        <Part title={t('line')} aside={f.number(rest.length)}>
          {kinds.length > 1 ? <Chips<QueueKind> line label={t('filter')} value={kind ? [kind] : []} onChange={(next) => setKind(next.at(-1) ?? null)} options={kinds.map((id) => ({ id, name: `${t(`kind_${id}`)} ${rest.filter((one) => one.kind === id).length}` }))} /> : null}
          <div className="ap-rows">
            {shown.map((one) => <Way key={one.id} icon={ICONS[one.kind]} hue={HUES[one.kind]} sub={`${whatOf(one, t)} · ${deadline(one)}`} onPress={() => first(one)}>{nameOf(one, t, f.money)}</Way>)}
          </div>
        </Part>
      ) : null}
      <Way icon="doc" sub={t('logText')} onPress={() => router.push('admin.audit', {})}>{t('log')}</Way>
    </Desk>
  );
}

/** What the owner wants to know at once, each with the way to its own screen. */
function Glance() {
  const t = useT(copy);
  const business = useQuery('admin.business.get').data;
  const wishes = useQuery('admin.wishes.list').data;
  const asked = wishes?.reduce((sum, { people }) => sum + people, 0);
  const lines: [number | undefined, string, (press: Press) => void][] = [
    [business?.venues.public, t('venuesNow', { count: business?.venues.public ?? 0 }), () => router.select('admin.venues')],
    [business?.taps.today, t('tapsNow', { count: business?.taps.today ?? 0 }), () => router.select('admin.business')],
    [asked, t('wishesNow', { count: asked ?? 0 }), (press) => router.push('admin.wishes', {}, press)],
  ];
  return (
    <nav className="aq-glance" aria-label={t('glance')}>
      {lines.map(([value, name, go], i) => (
        <button key={i} type="button" data-press="" onPointerDown={() => feel('dotyk')} onClick={(event) => go(pressOf(event, event.currentTarget))}>
          <b>{value === undefined ? '·' : <Count value={value} />}</b><span>{name}</span><Icon name="next" size={16} weight={2.6} />
        </button>
      ))}
    </nav>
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
  return (
    <div className="aq-empty">
      <p>{t('emptyText')}</p>
      {today ? <p><b>{t('todayName')}: {today}</b>{decisions[0] ? `. ${t('last', { when: f.time(decisions[0].at) })}` : null}</p> : null}
    </div>
  );
}
