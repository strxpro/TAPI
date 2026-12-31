import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Mood, Pace, PlanDraft, PlanRequest } from '../../api/contract';
import { MOODS, PLANNER, TEXT } from '../../config/business';
import { toVenueTime, useAsk, venueToday } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Button, Count, Days, Empty, Eyebrow, feel, Icon, IconButton, OptionCard, PageHead, Screen, Steps, TextButton, type Press } from '../../kit';
import { calm } from '../../motion';
import { router, useBlock } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { cap, Refusal, serverNow } from '../ekipa/parts';
import { Busy, Coins, Route } from './art';
import { copy } from './copy';
import { shortsOf } from './days';
import { anchored, clockOf, minutesOf, refOf } from './times';
import './plan.css';

type Part = keyof typeof PLANNER.parts;
type Step = 0 | 1 | 2 | 3;
const ORDER: readonly Mood[] = ['calm', 'foodie', 'romantic', 'culture', 'party', 'outdoors'];
const PARTS: readonly Part[] = ['morning', 'afternoon', 'evening', 'day'];
const HOURS = [2, 3, 4, 5, 6, 8, 10] as const;
const PACES: readonly Pace[] = ['slow', 'normal', 'fast'];
/** Złoty. `null` stands after the last one: no limit. */
const BUDGET = { min: 50, max: 400, step: 25 } as const;
const TIERS = [{ id: 'tier1', zl: 75 }, { id: 'tier2', zl: 150 }, { id: 'tier3', zl: 300 }, { id: 'tier4', zl: null }] as const;
const DAYS_AHEAD = 14;
/** The route draws itself for this long; a faster answer waits for its last point. */
const DRAWN_MS = 1500;
const DAY = 1440;
const plus = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const longOf = (part: Part) => minutesOf(PLANNER.parts[part].to) - minutesOf(PLANNER.parts[part].from);
const nearest = (hours: number) => HOURS.findLast((one) => one <= hours) ?? HOURS[0];

/** One question on a screen, three screens, and the route that draws itself. */
export default function Planner({ entryKey }: ScreenProps<'guest.planner'>) {
  const t = useT(copy);
  const f = useFormat();
  const now = serverNow();
  const today = venueToday(now);
  const clock = minutesOf(toVenueTime(now).time);
  const [step, setStep] = useState<Step>(0);
  const [date, setDate] = useState(() => (clock < 21 * 60 + 30 ? today : plus(today, 1)));
  /** An hour is the least that makes a plan. */
  const over = (which: Part, day = date) => day === today && clock + 60 > minutesOf(PLANNER.parts[which].to);
  const firstFree = (day: string) => (['evening', 'afternoon', 'morning'] as const).find((one) => !over(one, day)) ?? 'evening';
  const [part, setPart] = useState<Part>(() => firstFree(date));
  const [hours, setHours] = useState<number>(() => nearest(longOf(part) / 60));
  const [budget, setBudget] = useState<number | null>(150);
  const [moods, setMoods] = useState<readonly Mood[]>([]);
  const [pace, setPace] = useState<Pace>('normal');
  const [nothing, setNothing] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const ask = useAsk('plans.generate');
  const leaving = useRef(false);
  const view = useRef<HTMLDivElement>(null);
  const days = useMemo(() => Array.from({ length: DAYS_AHEAD }, (_, i) => ({ date: plus(today, i) })), [today]);

  // Somebody who starts in the middle of the evening starts now, at the next quarter.
  const started = date === today && clock > minutesOf(PLANNER.parts[part].from);
  const from = started ? Math.ceil(clock / 15) * 15 : minutesOf(PLANNER.parts[part].from);
  const to = (from + hours * 60) % DAY;
  const span = started ? t('nowTo', { to: clockOf(to) }) : `${clockOf(from)}–${clockOf(to)}`;

  const go = (next: Step) => {
    ask.reset();
    setNothing(false);
    setStep(next);
  };
  useEffect(() => {
    view.current?.scrollTo({ top: 0 });
  }, [step]);
  // Back means the question before, the × means out.
  useBlock(entryKey, step > 0, () => {
    if (leaving.current) return false;
    if (!ask.busy) go((step - 1) as Step);
    return true;
  });
  const close = () => {
    leaving.current = true;
    router.back();
  };
  const choosePart = (next: Part, day = date) => {
    setPart(next);
    const start = Math.max(minutesOf(PLANNER.parts[next].from), day === today ? clock : 0);
    setHours(nearest((minutesOf(PLANNER.parts[next].to) - start) / 60));
  };
  const chooseDay = (day: string) => {
    setDate(day);
    choosePart(over(part, day) ? firstFree(day) : part, day);
  };

  const build = async (press: Press) => {
    if (!moods.length || ask.busy || drawing) return;
    const request: PlanRequest = { date, from: clockOf(from), to: clockOf(to), moods: [...moods], pace, budgetGrosze: budget === null ? null : budget * 100, start: null, seed: Math.floor(Math.random() * 1_000_000) };
    setDrawing(true);
    const [answer] = await Promise.all([ask.run(request), new Promise((done) => setTimeout(done, calm() ? 0 : DRAWN_MS))]);
    setDrawing(false);
    if (!answer.ok || router.screen.key !== entryKey) return;
    if (!answer.value.stops.length) {
      feel('odmowa');
      return setNothing(true);
    }
    feel('zgoda');
    router.push('guest.draft', draftOf(answer.value, nameOf(date)), press);
  };
  const nameOf = (day: string) => {
    const weekday = new Intl.DateTimeFormat(f.locale, { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));
    const mood = moods.slice(0, 2).map((id) => f.pick(MOODS[id]).toLocaleLowerCase(f.locale)).join(', ');
    return cap(t('weekdayMood', { weekday, mood })).slice(0, TEXT.planName);
  };

  if (drawing || ask.busy) return <Screen><Busy title={t('busyTitle')} rows={[t('busy1'), t('busy2'), t('busy3')]} /></Screen>;

  const head = step === 0 ? <Eyebrow>{t('kicker')}</Eyebrow> : <span className="k-eyebrow pl-kicker"><i />{t('planner')}</span>;
  const next = step === 0 ? (
    <Button arrow onPress={() => go(1)}>{t('startGo')}</Button>
  ) : nothing ? undefined : (
    <>
      {ask.error ? <Refusal error={ask.error} /> : null}
      <div className="pl-foot">
        {step > 1 ? <IconButton icon="back" size={56} label={t('prev')} onPress={() => { feel('dotyk'); go((step - 1) as Step); }} /> : null}
        {step < 3 ? <Button arrow onPress={() => go((step + 1) as Step)}>{t('next')}</Button> : (
          <span className="pl-make" data-build=""><Button {...(moods.length ? { icon: 'spark' as const } : { look: 'quiet' as const })} disabled={!moods.length} onPress={(press) => void build(press)}>{moods.length ? t('make') : t('makeOff')}</Button></span>
        )}
      </div>
    </>
  );

  return (
    <Screen scroll scrollRef={view} left={head} right={step === 0 ? <TextButton onPress={() => router.push('guest.plans')}>{t('mine')}</TextButton> : undefined} onClose={close} footer={next}>
      {step > 0 ? <Steps at={step} of={3} label={t('step', { at: step, of: 3 })} /> : null}
      <div key={nothing ? 'nothing' : step} className="pl-step k-rise">
        {step === 0 ? <Intro /> : nothing ? (
          <Empty title={t('nothing')} next={{ name: t('otherTime'), onPress: () => go(1) }}>{t('nothingText')}</Empty>
        ) : step === 1 ? (
          <>
            <PageHead bar={false} title={t('timeTitle')} />
            <section className="pl-card">
              <Amount text={t('hours', { count: hours })} note={span} less={hours > HOURS[0]} more={hours < HOURS[HOURS.length - 1]!} label={t('howLong')} onStep={(by) => setHours(HOURS[HOURS.indexOf(hours as (typeof HOURS)[number]) + by] ?? hours)} />
              <div className="pl-bars" role="radiogroup" aria-label={t('howLong')}>
                {HOURS.map((one, i) => (
                  <button key={one} type="button" role="radio" aria-checked={one === hours} aria-label={t('hours', { count: one })} data-press="" data-fill={one <= hours || undefined} style={{ '--i': i, '--h': `${34 + i * 11}%` } as CSSProperties} onClick={() => { if (one !== hours) feel('przeskok'); setHours(one); }}>
                    <span><i /></span>{one}
                  </button>
                ))}
              </div>
              <Days label={t('whichDay')} today={today} days={days} value={date} onChange={chooseDay} />
            </section>
            <Eyebrow>{t('partOfDay')}</Eyebrow>
            <div className="pl-parts" role="radiogroup" aria-label={t('partOfDay')}>
              {PARTS.map((id) => (
                <button key={id} type="button" role="radio" data-press="" data-part={id} aria-checked={id === part} aria-disabled={over(id) || undefined} onClick={() => { if (over(id)) return feel('opor'); feel('zatrzask'); choosePart(id); }}>
                  {t(id)}<small>{`${PLANNER.parts[id].from}–${PLANNER.parts[id].to}`}</small>
                </button>
              ))}
            </div>
          </>
        ) : step === 2 ? (
          <>
            <PageHead bar={false} title={t('budgetTitle')} sub={t('budgetText')} />
            <section className="pl-card">
              <Coins lit={budget === null ? 6 : Math.max(1, Math.round((budget / BUDGET.max) * 6))} />
              <Amount {...(budget === null ? { text: t('tier4'), note: t('noBudget') } : { value: budget, format: (zl: number) => f.money(zl * 100), note: t('perHour', { money: f.money(Math.round(budget / hours) * 100) }) })} acc less={budget !== BUDGET.min} more={budget !== null} label={t('budgetLabel')}
                onStep={(by) => setBudget(budget === null ? BUDGET.max : by > 0 && budget >= BUDGET.max ? null : Math.max(BUDGET.min, budget + by * BUDGET.step))} />
              <div className="pl-track" style={{ '--part': budget === null ? 1 : (budget - BUDGET.min + BUDGET.step) / (BUDGET.max - BUDGET.min + 2 * BUDGET.step) } as CSSProperties}><i /></div>
              <div className="pl-ends" aria-hidden="true"><span>{f.money(BUDGET.min * 100)}</span><span>{t('tier4')}</span></div>
            </section>
            <div className="pl-tiers" role="radiogroup" aria-label={t('budgetLabel')}>
              {TIERS.map(({ id, zl }) => <OptionCard key={id} id={id} value={budget === zl} sub={zl === null ? t('noBudget') : t('upTo', { money: f.money(zl * 100) })} onPress={() => setBudget(zl)}>{t(id)}</OptionCard>)}
            </div>
          </>
        ) : (
          <>
            <PageHead bar={false} title={t('moodTitle')} sub={t('moodText')} />
            <div className="pl-moods" role="group" aria-label={t('moodTitle')}>
              {ORDER.map((id) => {
                const on = moods.includes(id);
                return (
                  <button key={id} type="button" data-press="" data-mood={id} aria-pressed={on} onClick={() => { feel('dotyk'); setMoods(on ? moods.filter((one) => one !== id) : [...moods, id]); }}>
                    {f.pick(MOODS[id])}{on ? <Icon name="check" size={12} weight={3.2} /> : null}
                  </button>
                );
              })}
            </div>
            <Eyebrow>{t('paceLabel')}</Eyebrow>
            <div className="pl-paces" role="radiogroup" aria-label={t('paceLabel')}>
              {PACES.map((id) => (
                <button key={id} type="button" role="radio" data-press="" aria-checked={id === pace} onClick={() => { if (id !== pace) feel('zatrzask'); setPace(id); }}>
                  <span className="pl-dots" aria-hidden="true">{Array.from({ length: PLANNER.stops[id] }, (_, i) => <i key={i} />)}</span>
                  <b>{t(id)}</b><small>{t('stopsN', { count: PLANNER.stops[id] })}</small>
                </button>
              ))}
            </div>
            <p className="pl-sum"><Icon name="calendar" size={15} />{`${cap(f.day(date, { now }))}, ${span}, ${budget === null ? t('tier4').toLocaleLowerCase(f.locale) : t('upTo', { money: f.money(budget * 100) })}`}</p>
          </>
        )}
      </div>
    </Screen>
  );
}

/** What the screen of a fresh plan needs to be drawn again. */
export const draftOf = (draft: PlanDraft, name: string) => ({ request: anchored(draft), stops: draft.stops.map(({ place }) => refOf(place)), name, shorts: shortsOf(draft) });

function Intro() {
  const t = useT(copy);
  const f = useFormat();
  const points = [['p1', 'p1t'], ['p2', 'p2t'], ['p3', 'p3t']] as const;
  const { slow, fast } = PLANNER.stops;
  const facts: readonly (readonly [string, string])[] = [['4', t('f1')], [`${slow}–${fast}`, t('f2')], [f.money(0), t('f3')]];
  return (
    <>
      <PageHead bar={false} title={t('introTitle')} sub={t('introText')} />
      <section className="pl-card pl-intro" data-morph="planner">
        <Route start={t('draw1')} end={t('draw3')} />
        <ol>
          {points.map(([name, text], i) => <li key={name} style={{ '--turn': i + 2 } as CSSProperties} className="k-rise"><b>{i + 1}</b><span><strong>{t(name)}</strong>{t(text)}</span></li>)}
        </ol>
      </section>
      <dl className="pl-facts">{facts.map(([value, name]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      <p className="pl-small">{t('introFoot')}</p>
    </>
  );
}

interface AmountProps {
  /** A number runs to its new value; words change at once. */
  value?: number;
  format?(value: number): string;
  text?: string;
  note: ReactNode;
  acc?: boolean;
  less: boolean;
  more: boolean;
  label: string;
  onStep(by: 1 | -1): void;
}
/** The big number of a question with − and + beside it. */
function Amount({ value, format, text, note, acc, less, more, label, onStep }: AmountProps) {
  const t = useT(copy);
  const step = (by: 1 | -1, open: boolean) => () => {
    feel(open ? 'przeskok' : 'opor');
    if (open) onStep(by);
  };
  return (
    <div className="pl-amount" role="group" aria-label={label}>
      <output aria-live="polite">
        {value !== undefined ? <Count value={value} {...(format && { format })} /> : <span key={text} className="k-quick">{text}</span>}
        <small data-acc={acc || undefined}>{note}</small>
      </output>
      <button type="button" className="k-key" data-press="" aria-label={t('less')} aria-disabled={!less || undefined} onClick={step(-1, less)}><Icon name="minus" size={17} weight={2.4} /></button>
      <button type="button" className="k-key" data-more="" data-press="" aria-label={t('more')} aria-disabled={!more || undefined} onClick={step(1, more)}><Icon name="plus" size={17} weight={2.4} /></button>
    </div>
  );
}
