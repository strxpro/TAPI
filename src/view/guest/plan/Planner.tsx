import { useMemo, useState, type ReactNode } from 'react';
import type { Mood, Pace, PlanRequest } from '../../api/contract';
import { MOODS, PLANNER } from '../../config/business';
import { toVenueTime, useAsk, venueToday } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Block, Choice, Days, Empty, feel, Line, Screen, Stack, Text, TextButton, Word, type PlaceTone, type Press } from '../../kit';
import { router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { cap, Refusal, serverNow, useWords } from '../ekipa/parts';
import { copy } from './copy';
import { anchored, refOf } from './times';

type Part = keyof typeof PLANNER.parts;
type Step = 'mood' | 'when' | 'pace';
const TONES: Record<Mood, PlaceTone> = { calm: 'sky', foodie: 'amber', culture: 'indigo', party: 'pink', romantic: 'wine', outdoors: 'lime' };
const PAIRS: readonly (readonly [Mood, Mood])[] = [['calm', 'foodie'], ['romantic', 'culture'], ['party', 'outdoors']];
const PARTS: readonly (readonly [Part, Part])[] = [['morning', 'afternoon'], ['evening', 'day']];
const BUDGETS = ['5000', '10000', '20000', 'none'] as const;
const DAYS_AHEAD = 14;
const plus = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** Three questions. The open one takes the screen, an answered one shrinks to its answer. */
export default function Planner({ entryKey }: ScreenProps<'guest.planner'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const now = serverNow();
  const today = venueToday(now);
  const clock = toVenueTime(now).time;
  const [step, setStep] = useState<Step>('mood');
  const [mood, setMood] = useState<Mood | null>(null);
  const [date, setDate] = useState(() => (clock < '21:30' ? today : plus(today, 1)));
  const [part, setPart] = useState<Part | null>(null);
  const [pace, setPace] = useState<Pace>('normal');
  const [budget, setBudget] = useState<(typeof BUDGETS)[number]>('none');
  const ask = useAsk('plans.generate');
  const [nothing, setNothing] = useState(false);
  const days = useMemo(() => Array.from({ length: DAYS_AHEAD }, (_, i) => ({ date: plus(today, i) })), [today]);
  /** An hour is the least that makes a plan. */
  const over = (which: Part) => date === today && plusHour(clock) > PLANNER.parts[which].to;

  const go = (next: Step) => {
    feel('zatrzask');
    ask.reset();
    setNothing(false);
    setStep(next);
  };
  const build = async (press: Press) => {
    if (!mood || !part || ask.busy) return;
    const request: PlanRequest = { date, ...PLANNER.parts[part], moods: [mood], pace, budgetGrosze: budget === 'none' ? null : Number(budget), start: null, seed: Math.floor(Math.random() * 1_000_000) };
    const answer = await ask.run(request);
    if (!answer.ok || router.screen.key !== entryKey) return;
    if (!answer.value.stops.length) {
      feel('odmowa');
      return setNothing(true);
    }
    feel('zgoda');
    const weekday = new Intl.DateTimeFormat(f.locale, { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
    router.push('guest.draft', { request: anchored(answer.value), stops: answer.value.stops.map(({ place }) => refOf(place)), name: cap(t('weekdayMood', { weekday, mood: f.pick(MOODS[mood]).toLocaleLowerCase(f.locale) })) }, press);
  };
  const bar = (id: Step, word: string, answered: boolean, tone: PlaceTone | 'active' | 'block', disabled = false) => (
    <Block key={id} grow={0.62} tone={answered ? tone : 'block'} disabled={disabled} pad="10px 22px" tempo="choose" data={{ 'data-ask': id }} onPress={() => go(id)}><Word valign="middle" align="middle">{word}</Word></Block>
  );
  const question = (text: string, children: ReactNode) => (
    <Stack key={text} grow={4}>
      <Word heading={2} height={64} valign="middle" align="start" maxSize={56} style={{ margin: '0 14px' }}>{text}</Word>
      {children}
    </Stack>
  );

  return (
    <Screen left={<h1 style={{ font: 'inherit', fontStretch: 'inherit' }}>{t('title')}</h1>} right={<TextButton onPress={() => router.push('guest.plans')}>{t('mine')}</TextButton>} onClose={() => router.back()}>
      <Stack>
        {step === 'mood' ? question(t('mood'), PAIRS.map((pair) => (
          <Line key={pair[0]}>
            {pair.map((id) => <Block key={id} tone={TONES[id]} grow={id === mood ? 1.5 : 1} pressed={id === mood} pad="14px 18px" data={{ 'data-mood': id }} onPress={() => { setMood(id); go('when'); }}><Word valign="middle">{f.pick(MOODS[id])}</Word></Block>)}
          </Line>
        ))) : bar('mood', mood ? f.pick(MOODS[mood]) : t('mood'), mood !== null, mood ? TONES[mood] : 'block')}

        {step === 'when' ? question(t('when'), (
          <>
            <div className="ask-day"><Days label={t('when')} today={today} days={days} value={date} onChange={setDate} /></div>
            {PARTS.map((pair) => (
              <Line key={pair[0]}>
                {pair.map((id) => (
                  <Block key={id} tone={id === part ? 'active' : 'block'} grow={id === part ? 1.5 : 1} pressed={id === part} disabled={over(id)} pad="14px 18px 16px" data={{ 'data-part': id }} style={over(id) ? { opacity: 0.4 } : {}} onPress={() => { setPart(id); go('pace'); }}>
                    <Word valign="middle">{t(id)}</Word>
                    <Text kind="small">{`${PLANNER.parts[id].from}–${PLANNER.parts[id].to}`}</Text>
                  </Block>
                ))}
              </Line>
            ))}
          </>
        )) : bar('when', part ? `${cap(f.day(date, { now }))}, ${t(part).toLocaleLowerCase(f.locale)}` : t('when'), part !== null, 'active', mood === null)}

        {step === 'pace' ? (nothing ? (
          <Empty key="nothing" grow={4} tone="wine" title={t('nothing')} next={{ name: t('otherTime'), onPress: () => go('when') }}>{t('nothingText')}</Empty>
        ) : question(t('pace'), (
          <>
            <Choice label={t('pace')} grow={1.25} value={pace} onChange={setPace} options={(['slow', 'normal', 'fast'] as const).map((id) => ({ id, name: words.pace[id] }))} />
            <Text kind="small" style={{ flex: 'none', padding: '6px 14px 0' }}>{t('budget')}</Text>
            <Choice label={t('budget')} grow={0.7} big={1.35} letters="text" value={budget} onChange={setBudget} options={BUDGETS.map((id) => ({ id, name: id === 'none' ? t('noLimit') : t('upTo', { money: f.money(Number(id)) }) }))} />
            <Block key="go" tone="lemon" grow={1.7} morph="plan-draft" className={ask.busy ? 'k-breathe' : ''} disabled={ask.busy} data={{ 'data-build': '' }} onPress={(press) => void build(press)}><Word align="middle" valign="middle">{ask.busy ? t('building') : t('build')}</Word></Block>
            {ask.error ? <div style={{ flex: 'none' }}><Refusal error={ask.error} /></div> : null}
          </>
        ))) : bar('pace', t('pace'), false, 'block', part === null)}
      </Stack>
    </Screen>
  );
}

const plusHour = (time: string): string => `${String(Number(time.slice(0, 2)) + 1).padStart(2, '0')}${time.slice(2)}`;
