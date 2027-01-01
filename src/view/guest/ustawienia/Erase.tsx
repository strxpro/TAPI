/** Deleting the account: the person's own face in the middle, what goes at once, until when it can be taken back, and a hold. */
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { data, useMutation, useProblem, useQuery, useSession } from '../../api';
import { LIMITS } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { feel, Hold, Nazwa, Pasek, Person, say, TextButton, Wait } from '../../kit';
import { HOLD_MS } from '../../motion';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { leave } from './leave';
import { DANGER } from './parts';
import { Pole } from './Pole';

type When = 'later' | 'now';
const DAYS = Array.from({ length: LIMITS.deletionDays }, (_, day) => day / LIMITS.deletionDays);

/** Names of the venues nobody else answers for: such an account waits until they are closed. `null` = not known yet. */
function useAlone(runs: boolean): string[] | null {
  const mine = useQuery('biz.venues.mine', {}, { enabled: runs });
  const [alone, setAlone] = useState<string[] | null>(null);
  useEffect(() => {
    if (!mine.data) return;
    let gone = false;
    const owned = mine.data.filter(({ role, access }) => role === 'owner' && access === 'active');
    void Promise.all(owned.map(async ({ id, name }) => {
      const team = await data.engine.call('biz.team.list', { venueId: id }).catch(() => null);
      return team?.members.some(({ me, role }) => !me && role === 'owner') ? [] : [name];
    })).then((names) => { if (!gone) setAlone(names.flat()); });
    return () => { gone = true; };
  }, [mine.data]);
  return !runs || mine.status === 'error' ? [] : alone;
}

export default function Erase({ close }: SheetProps<'erase'>) {
  const t = useT(copy);
  const f = useFormat();
  const { done } = glossary[useLocale()];
  const session = useSession();
  const me = session?.me;
  const active = Boolean(me?.termsAccepted && !me.blocked);
  const points = useQuery('points.get', {}, { enabled: active });
  const ahead = useQuery('bookings.mine', { when: 'upcoming' }, { enabled: active });
  const alone = useAlone(Boolean(me && session?.hasVenues));
  const remove = useMutation('account.delete');
  const now = data.serverNow();
  const problem = useProblem(remove.error, now);
  const [when, setWhen] = useState<When>('later');
  const [low] = useState(() => innerHeight <= 700);
  const face = useRef<HTMLSpanElement>(null);
  if (!me) return null;
  if (!alone || (active && (points.status === 'loading' || ahead.status === 'loading'))) return <Pole hue={DANGER}><Wait blocks={[1.6, 1.6, 0.6, 1]} /></Pole>;

  const goAway = async (): Promise<boolean> => {
    const answer = await remove.run({ confirm: true, when });
    // The first try may have worked and only its answer got lost.
    const gone = answer.ok ? answer.value.status === 'deleted' : answer.error?.code === 'not_signed_in';
    if (gone) {
      feel('zgoda');
      await leave().catch(() => {});
      say(done.accountDeleted, { urgent: true });
    } else if (answer.ok) {
      feel('zgoda');
      say(done.accountScheduled.replace('{date}', answer.value.status === 'scheduled' ? f.date(answer.value.dueAt) : ''));
    } else {
      feel('odmowa');
      return false;
    }
    close();
    return true;
  };

  const date = f.date(me.deletion?.dueAt ?? new Date(now + LIMITS.deletionDays * 86_400_000).toISOString());
  /** How many tables are given up; `null` when the server has not said. */
  const tables = !ahead.data || ahead.data.cursor ? null : ahead.data.items.filter(({ status, startsAt }) => (status === 'pending' || status === 'confirmed') && Date.parse(startsAt) > now).length;
  const given = tables === 0 ? null : tables === null ? t('tablesSome') : t('tablesLost', { count: tables });
  const all = t('goes', { points: points.data?.balance ? f.points(points.data.balance) : t('goesPoints') });
  const venue = alone.length > 0;
  const both = (...what: (string | null)[]) => what.filter(Boolean).join(' ');
  /** What is said under the choice: the fact, then what happens when. */
  const fates: Partial<Record<When, [fact: string, rows: [when: string, what: string][]]>> = venue ? {
    later: [alone.length === 1 ? t('venueFirst', { name: alone[0]! }) : t('venuesFirst'), [[t('fateNow'), t('venueText', { date })], [t('fateThen'), both(all, given)]]],
  } : {
    later: [t('backUntil', { date }), [[t('fateNow'), both(t('sleeps'), given)], [t('fateThen'), all]]],
    now: [t('noBack'), [[t('fateNow'), both(all, given)]]],
  };
  /** As long as the finger holds, the person gets smaller; let go, and they are back. */
  const press = ({ pointerId, clientX, clientY }: PointerEvent) => {
    const el = face.current;
    if (!el || remove.busy) return;
    el.dataset.held = '';
    const off = new AbortController();
    const end = (event: globalThis.PointerEvent) => {
      if (event.pointerId !== pointerId || (event.type === 'pointermove' && Math.hypot(event.clientX - clientX, event.clientY - clientY) <= 24)) return;
      off.abort();
      delete el.dataset.held;
    };
    for (const type of ['pointerup', 'pointercancel', 'pointermove'] as const) addEventListener(type, end, { signal: off.signal });
  };
  return (
    <Pole hue={DANGER} className="u-erase">
      {/* The refusal takes the place of the question: it is the news. */}
      <Nazwa as="h1" max={low ? 31 : 38} lines={3}>{problem ? problem.title : t('deleteTitle')}</Nazwa>
      {/* On a low phone the words need this place more. */}
      {low ? null : (
        <span ref={face} className="u-gone" aria-hidden="true" data-when={venue ? 'later' : when} data-gone={remove.busy || undefined} style={{ '--hold': `${HOLD_MS}ms` } as CSSProperties}>
          {DAYS.map((part) => <i key={part} style={{ '--n': part } as CSSProperties} />)}
          <span><Person name={me.name || me.email} id={me.id} avatar={me.avatar} size={54} silent /></span>
        </span>
      )}
      {problem ? <p role="alert">{problem.body}</p> : (
        <>
          {venue ? null : <Pasek<When> className="u-when" label={t('eraseWhen')} value={when} onChange={setWhen} even height={low ? 44 : 48} options={[{ id: 'later', name: t('later') }, { id: 'now', name: t('now') }]} />}
          {/* Both answers keep their place, so the choice stays under the finger. */}
          <div className="u-fate" aria-live="polite">
            {(Object.keys(fates) as When[]).map((how) => {
              const [fact, rows] = fates[how]!;
              return (
                <div key={how} className={how === when ? 'k-quick' : undefined} data-off={how === when ? undefined : ''}>
                  <b>{fact}</b>
                  <dl>{[...rows, [t('fateStays'), t('stays')]].map(([name, what]) => <div key={name}><dt>{name}</dt><dd>{what}</dd></div>)}</dl>
                </div>
              );
            })}
          </div>
        </>
      )}
      <div className="u-last sheet-foot">
        {/* Trying again helps with a lost connection, not with being the last admin. */}
        {remove.error?.code === 'conflict' ? null : <div className="u-hold" onPointerDown={press}><Hold pad="8px 20px" label={t('deleteLabel')} busy={remove.busy} onDone={goAway}><span className="pole-hold">{t('deleteHold')}</span></Hold></div>}
        <TextButton disabled={remove.busy} onPress={() => { feel('cofnij'); close(); }}>{t('keepAccount')}</TextButton>
      </div>
    </Pole>
  );
}
