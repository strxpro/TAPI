import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { data, isApiError, useMutation, useProblem, useQuery } from '../../api';
import type { DecisionReason, Id, Iso, QueueItem } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { errorWords } from '../../i18n/glossary';
import { Count, Block, Decide, feel, Line, Offline, Problem, say, Screen, Stack, Text, Wait, Word, type BlockHandle, type DecideHandle, type Side, type Tone } from '../../kit';
import { router, sheets, useBlock } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Card } from './Card';
import { copy } from './copy';
import { asksWhy, reasonsFor } from './reasons';
import { similarTo } from './similar';
import { Undo } from './Undo';
import { Why, type Said } from './Why';
import { TONES, wordsOf } from './words';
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
  const [pile, setPile] = useState<readonly Tone[]>([]);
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
      setPile((tones) => [...tones, TONES[one.kind]]);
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
    setPile((tones) => tones.slice(0, -1));
    setGone((ids) => ids.filter((id) => id !== one.id));
    setPinned(one);
  };

  if (queue.status === 'loading') return <Screen><Wait blocks={[0.18, 3, 0.1, 0.1]} /></Screen>;
  if (queue.status === 'error' || !queue.data) {
    return <Screen>{queue.error?.code === 'offline' ? <Offline onAgain={queue.refetch} /> : <Problem {...(problem && { title: problem.title })} onAgain={queue.refetch}>{problem?.body}</Problem>}</Screen>;
  }
  const now = data.serverNow();
  const late = item?.dueAt != null && Date.parse(item.dueAt) < now;
  const when = item && (item.dueAt ? (late ? `${t('late')}: ${f.moment(item.dueAt, { now })}` : t('due', { when: f.moment(item.dueAt, { now }) })) : t('since', { when: f.relative(item.at, { now }) }));
  const words = item && wordsOf(item, t);
  const waiting = items.slice(1, 4).map(({ kind }) => TONES[kind]);
  const said = async (what: Said) => {
    if (asking && (await post(asking.item, asking.side, what))) asking.end(true);
  };
  return (
    <Screen>
      <div className="aq">
        {item ? <div className="aq-head k-text k-small"><span {...(late && { 'data-tone': 'open', 'data-late': '' })}>{when}</span><span>{t('matters', { count: total })}</span></div> : null}
        <div className="aq-room" data-asking={asking ? '' : undefined} data-undo={last ? '' : undefined} style={{ '--strips': `${waiting.length * 21}px` } as CSSProperties}>
          {item && words ? <>
            <Decide ref={card} id={item.id} yes={words.yes} no={words.no} tone={TONES[item.kind]} waiting={waiting} onDecide={onDecide(item)} disabled={asking !== null}>
              <Card item={item} ask={words.ask} similar={similar} onMore={() => void more(item)} />
            </Decide>
            {asking ? (
              <div className="aq-why">
                <Why
                  key={`${asking.item.id}-${asking.side}`}
                  tone={asking.side}
                  title={asking.side === 'yes' ? words.yes : words.no}
                  send={t('send')}
                  reasons={reasonsFor(asking.item, asking.side === 'yes', similar.length > 0)}
                  busy={decide.busy}
                  onPick={(what) => void said(what)}
                  onBack={() => asking.end(false)}
                />
              </div>
            ) : null}
          </> : <Clean pile={pile} active={active} />}
          {last ? <Undo key={last.decisionId} until={last.undoUntil} text={last.text} tone={last.side} busy={undo.busy} onUndo={() => void takeBack()} onEnd={() => setLast(null)} /> : null}
        </div>
      </div>
    </Screen>
  );
}

/** Nothing waits. Everything decided since the start lies there as a pile, one strip each. */
function Clean({ pile, active }: { pile: readonly Tone[]; active: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const log = useQuery('admin.audit.list', { limit: 50 });
  const block = useRef<BlockHandle>(null);
  const worked = pile.length > 0;
  useEffect(() => {
    if (!worked || !active) return;
    const timer = setTimeout(() => {
      feel('punkty');
      block.current?.hit(260, 90, 160, 90);
    }, 420);
    return () => clearTimeout(timer);
  }, [worked, active]);
  const now = data.serverNow();
  const decisions = (log.data?.items ?? []).filter(({ action }) => action === 'admin.queue.decide');
  const today = decisions.filter(({ at }) => f.daysAway(at, { now }) === 0).length;
  const last = decisions[0];
  return (
    <>
    <Stack>
      <Block ref={block} tone="yes" grow={2.6} pad="24px 26px"><Word valign="middle" align="middle" heading={1}>{t('empty')}</Word></Block>
      {last ? (
        <Line>
          <Block tone="number" grow={1.2} label={`${today} ${t('today', { count: today })}`} pad="18px 22px">
            <Count value={today} from={0} valign="middle" style={{ marginBottom: 8 }} />
            <Text kind="small">{t('today', { count: today })}</Text>
          </Block>
          <Block tone="block" pad="18px 20px" onPress={() => router.push('admin.audit', {})}>
            <Word valign="middle" style={{ marginBottom: 8 }}>{t('log')}</Word>
            <Text kind="small">{t('last', { when: f.moment(last.at, { now }) })}</Text>
          </Block>
        </Line>
      ) : null}
    </Stack>
      {pile.length ? <div className="aq-pile" aria-hidden="true">{pile.slice(-6).map((tone, i) => <i key={i} data-tone={tone} style={{ animationDelay: `${i * 70}ms` }} />)}</div> : <div className="aq-pile" />}
    </>
  );
}
