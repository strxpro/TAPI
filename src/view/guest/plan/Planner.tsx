/**
 * One field for „kolacja we dwoje do 150 zł, z muzyką”, and under it what has been understood: how much, with whom, when, for how
 * long, what kind of day. Every one of them can also be turned by hand. The words are read on the phone, by a list of rules.
 */
import { useMemo, useRef, useState } from 'react';
import type { InterestId } from '../../api/contract';
import { MOODS, TEXT, TRAITS } from '../../config/business';
import { currencyIn, toVenueTime, useAsk, useQuery, useSession, useTown, venueToday } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Button, Chip, Empty, feel, Icon, Nazwa, Screen, zoom, type IconName, type Press } from '../../kit';
import { calm } from '../../motion';
import { router, sheets, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { cap, Refusal, serverNow } from '../ekipa/parts';
import { draftOf, firstAsked, heard, hoursFor, leave, LENGTHS, pickUp, requestOf, type Asked } from './asked';
import { copy } from './copy';
import { PLAN_HUE } from './hue';
import { keepMoney, readMoney } from './money';
import { Say } from './Say';
import { LongStage, LOW, MoneyStage, MoodStage, WhenStage, WhoStage, type StageProps } from './stages';
import { minutesOf } from './times';
import { understand } from './understand';
import { takeWish } from './wish';
import './plan.css';

const STAGES = ['money', 'who', 'when', 'long', 'mood'] as const;
type Stage = (typeof STAGES)[number];
const ICON: Record<Stage, IconName> = { money: 'coin', who: 'people', when: 'calendar', long: 'clock', mood: 'sparks' };
const VIEW: Record<Stage, (props: StageProps) => React.JSX.Element> = { money: MoneyStage, who: WhoStage, when: WhenStage, long: LongStage, mood: MoodStage };

export default function Planner({ entryKey }: ScreenProps<'guest.planner'>) {
  const t = useT(copy);
  const f = useFormat();
  useLight(entryKey, PLAN_HUE);
  const { town } = useTown();
  const currency = currencyIn(town);
  const me = useSession()?.me;
  const mine = me?.interests ?? NONE;
  const now = serverNow();
  const today = venueToday(now, town.timezone);
  const minute = minutesOf(toVenueTime(now, town.timezone).time);
  const [{ text, asked }, setState] = useState(() => {
    const before = pickUp();
    const wish = takeWish();
    const start = before?.asked ?? firstAsked(readMoney(currency, me?.goesWith), today, minute);
    const said = wish || before?.text || '';
    return { text: said, asked: heard(understand(said, today), understand(before?.text ?? '', today), start.date < today ? { ...start, date: today } : start, today, currency) };
  });
  // A low phone with large letters begins with the question and the five words: the button would lie on whatever stood open.
  const [stage, setStage] = useState<Stage | null>(() => (LOW && zoom() > 1.1 ? null : 'money'));
  /** The town where nothing came back: another one is a new question. */
  const [empty, setEmpty] = useState<string | null>(null);
  const nothing = empty === town.id;
  // „Another hour” is no way out of a town where nobody is on the list yet.
  const bare = useQuery('venues.list', { town: town.id, limit: 1 }, { enabled: nothing }).data?.items.length === 0;
  const known = useMemo(() => understand(text, today), [text, today]);
  const ask = useAsk('plans.generate');
  const view = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const floor = useRef<HTMLDivElement>(null);
  useScroll(entryKey, view);

  const put = (next: { text: string; asked: Asked }) => {
    setState(next);
    leave(next);
    setEmpty(null);
  };
  const set = (some: Partial<Asked>) => {
    const next = { ...asked, ...some };
    put({ text, asked: next });
    if ('sum' in some || 'each' in some || 'people' in some) keepMoney(currency, next);
  };
  const write = (next: string) => {
    const then = understand(next, today);
    if (then.marks.length > known.marks.length) feel('wybor');
    put({ text: next, asked: heard(then, known, asked, today, currency) });
  };

  const hours = hoursFor(asked, today, minute);
  const length = LENGTHS[asked.long]!;
  const weekday = new Intl.DateTimeFormat(f.locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${hours.date}T12:00:00Z`));
  const likes = asked.moods.length + (asked.interests?.length ?? 0);
  const said: Record<Stage, string> = {
    money: asked.sum === null ? '∞' : f.money(asked.sum * 100, { currency }),
    who: asked.who === 'kids' || asked.people < 3 ? t(asked.who === 'kids' ? 'kidsShort' : asked.people === 1 ? 'soloName' : 'pairShort') : t('people', { count: asked.people }),
    when: hours.now ? t('now') : hours.date === today ? t('todayShort') : `${weekday} ${Number(hours.date.slice(8))}`,
    long: 'days' in length ? t('days', { count: length.days }) : t('hoursShort', { count: length.hours }),
    mood: asked.moods.length === 1 && likes === 1 && f.pick(MOODS[asked.moods[0]!]).length < 9 ? f.pick(MOODS[asked.moods[0]!]) : likes ? t('likesN', { count: likes }) : t('anyMood'),
  };
  const nameOf = () => {
    if (hours.days > 1) return cap(t('nameDays', { days: t('days', { count: hours.days }), town: f.pick(town.name) })).slice(0, TEXT.planName);
    const day = new Intl.DateTimeFormat(f.locale, { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${hours.date}T12:00:00Z`));
    const who = asked.who === 'kids' ? t('kidsShort') : asked.people === 1 ? t('soloName') : asked.people === 2 ? t('pairShort') : t('crewName');
    return cap(`${day} ${who}`).slice(0, TEXT.planName);
  };
  const build = async (press: Press) => {
    if (ask.busy) return;
    leave({ text, asked });
    const answer = await ask.run(requestOf(asked, today, minute, Math.floor(Math.random() * 1_000_000), town.id));
    if (!answer.ok || router.screen.key !== entryKey) return;
    if (!answer.value.stops.length) {
      feel('odmowa');
      return setEmpty(town.id);
    }
    feel('zgoda');
    router.push('guest.draft', draftOf(answer.value, nameOf()), press);
  };
  // „Z dziećmi” is not on this list: that one the planner does check.
  const unchecked = known.traits.filter((trait) => trait !== 'kids').map((trait) => f.pick(TRAITS[trait].name).toLocaleLowerCase(f.locale)).join(', ');
  /** On a low phone the thing lies under the button: it comes up with the touch that asked for it. */
  const choose = (id: Stage) => {
    if (id !== stage) feel('zatrzask');
    setStage(id);
    requestAnimationFrame(() => tabs.current?.scrollIntoView({ block: floor.current && view.current && floor.current.getBoundingClientRect().bottom > view.current.getBoundingClientRect().bottom ? 'start' : 'nearest', behavior: calm() ? 'auto' : 'smooth' }));
  };
  const View = stage && VIEW[stage];
  return (
    <div className="pl" {...barwa(PLAN_HUE)}>
      <Screen
        ground="dusk" scroll scrollRef={view} onClose={() => router.back()}
        left={<Chip icon="bookmark" onPress={() => router.push('guest.plans')}>{t('plansTitle')}</Chip>}
        footer={nothing ? undefined : <><Refusal error={ask.error} /><span data-build=""><Button icon="spark" busy={ask.busy} onPress={(press) => void build(press)}>{t('make')}</Button></span></>}
      >
        {nothing ? (
          bare ? <Empty title={t('bareTown')} next={{ name: t('otherTown'), onPress: () => void sheets.open('town', {}) }}>{t('bareTownText', { town: f.pick(town.name) })}</Empty> : <Empty title={t('nothing')} next={{ name: t('otherTime'), onPress: () => { setEmpty(null); setStage('when'); } }}>{t('nothingText')}</Empty>
        ) : (
          <>
            <Nazwa as="h1" max={56} lines={LOW ? 1 : 2} className="pl-want">{t('want')}</Nazwa>
            <Say value={text} marks={known.marks} onChange={write} label={t('want')} placeholder={t('wantHint')} clear={t('clear')} />
            {known.coin && known.coin !== currency ? <p className="pl-note" role="status">{t('otherCoin')}</p> : null}
            {unchecked ? <p className="pl-note" role="status">{t('cantCheck', { what: cap(unchecked) })}</p> : null}
            <div ref={tabs} className="pl-tabs" role="tablist" aria-label={t('want')}>
              {STAGES.map((id) => (
                <button key={id} type="button" role="tab" data-press="" data-tab={id} aria-selected={id === stage} aria-label={`${t(`tab_${id}`)}: ${said[id]}`} onClick={() => choose(id)}>
                  <Icon name={ICON[id]} size={20} weight={2.4} /><b key={said[id]}>{said[id]}</b>
                </button>
              ))}
            </div>
            {View ? (
              <div key={stage} ref={floor} className="pl-stage" data-stage={stage} role="tabpanel" aria-label={t(`tab_${stage}`)}>
                <View asked={asked} set={set} currency={currency} today={today} minute={minute} hours={hours} mine={mine} />
              </div>
            ) : null}
          </>
        )}
      </Screen>
    </div>
  );
}
const NONE: readonly InterestId[] = [];
