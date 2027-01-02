/** The five things the planner asks about. One is on the screen at a time, as one thing to turn or to tap. */
import { useMemo } from 'react';
import type { Currency, DateKey, InterestId, Mood, Pace, PlanWho } from '../../api/contract';
import { useQuery, useTown } from '../../api';
import { INTERESTS, MOODS, PLANNER } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Chip, Days, feel, Icon, Pasek, Tarcza, Wycinek, type Cut } from '../../kit';
import { sampleOf, THINGS } from '../../kit/samples';
import { Knob } from '../miasto/Knob';
import { countOpen } from '../miasto/moment';
import { serverNow } from '../ekipa/parts';
import { Tile } from '../szukaj/Tile';
import { LENGTHS, MOST_PEOPLE, stepOf, SUMS, TIERS, turned, type Asked, type hoursFor } from './asked';
import { copy } from './copy';
import { plusDays, spanOf } from './days';
import { clockOf } from './times';

export interface StageProps {
  asked: Asked;
  set(some: Partial<Asked>): void;
  currency: Currency;
  today: DateKey;
  /** Now, in minutes from midnight. */
  minute: number;
  hours: ReturnType<typeof hoursFor>;
  /** The interests of the profile. */
  mine: readonly InterestId[];
}
const of = (id: string): Cut | null => sampleOf(id)?.cut ?? null;
/** A phone as low as this has room for a smaller knob: the whole of it stands over the button, also before anybody has scrolled. */
export const LOW = innerHeight < 700;
const KNOB = LOW ? 146 : 196;
const THING = LOW ? 54 : 76;

/** The things of the four amounts jump out when the knob gets to them; a tap goes straight there. */
const TIER_CUTS: readonly (Cut | null)[] = [THINGS.kawa, THINGS.burger, of('wieczor-1'), THINGS.mariacki];
export function MoneyStage({ asked, set, currency, hours }: StageProps) {
  const t = useT(copy);
  const f = useFormat();
  const sums = SUMS[currency];
  const { sum, each } = asked;
  const money = (whole: number) => f.money(whole * 100, { currency });
  const turn = (to: boolean) => {
    if (to === each) return;
    feel('wybor');
    set({ each: to, sum: turned(asked, to) });
  };
  const note = sum === null ? t('noLimit') : hours.days > 1 ? t('perDay', { money: money(Math.round(sum / hours.days)) }) : t(each ? 'perPerson' : 'perAll');
  return (
    <>
      <div className="pl-money">
        {TIERS[currency].map((tier, i) => {
          const lit = sum === null || (tier !== null && sum >= (each ? tier : tier * asked.people));
          const wanted = tier === null ? null : each ? tier : tier * asked.people;
          return (
            <button key={i} type="button" className="pl-tier" data-press="" data-lit={lit || undefined} aria-pressed={sum === wanted} aria-label={`${t(`tier${i + 1}` as 'tier1')}: ${wanted === null ? t('noLimit') : money(wanted)}`} onClick={() => { feel('klocek'); set({ sum: wanted }); }}>
              <span aria-hidden="true"><Wycinek cut={TIER_CUTS[i]!} size={THING} /></span><b>{t(`tier${i + 1}` as 'tier1')}</b>
            </button>
          );
        })}
        <Knob size={KNOB} step={stepOf(sums, sum)} last={sums.length} label={t('budgetLabel')} text={sum === null ? '∞' : money(sum)} note={note} onStep={(next) => set({ sum: sums[next] ?? null })} />
      </div>
      <div className="pl-each" role="group" aria-label={t('budgetLabel')}>
        <Chip on={each} onPress={() => turn(true)}>{t('perPerson')}</Chip>
        <Chip on={!each} onPress={() => turn(false)}>{t('perAll')}</Chip>
      </div>
    </>
  );
}

const WHO: readonly { id: PlanWho; hue: number; cut: Cut | null }[] = [
  { id: 'solo', hue: 203, cut: THINGS.ksiazki }, { id: 'pair', hue: 350, cut: THINGS.hortensje }, { id: 'crew', hue: 37, cut: of('pizza-1') }, { id: 'kids', hue: 91, cut: THINGS.lody },
];
export function WhoStage({ asked, set }: StageProps) {
  const t = useT(copy);
  const { people } = asked;
  const who = asked.who ?? (people === 1 ? 'solo' : people === 2 ? 'pair' : 'crew');
  const count = (next: number) => {
    if (next < 1 || next > MOST_PEOPLE) return feel('opor');
    feel('przeskok');
    set({ people: next, who: who === 'kids' ? 'kids' : next === 1 ? 'solo' : next === 2 ? 'pair' : 'crew' });
  };
  return (
    <>
      <div className="q-tiles pl-who">
        {WHO.map(({ id, hue, cut }) => <Tile key={id} hue={hue} cut={cut} name={t(id)} on={who === id} size={84} onPress={() => set({ who: id, people: PLANNER.who[id].people })} />)}
      </div>
      <Amount less={people > 1} more={people < MOST_PEOPLE} label={t('peopleLabel')} onStep={(by) => count(people + by)}>{t('people', { count: people })}</Amount>
    </>
  );
}

/** Two big keys and what stands between them. */
function Amount({ children, note, less, more, label, onStep }: { children: string; note?: string; less: boolean; more: boolean; label: string; onStep(by: 1 | -1): void }) {
  const t = useT(copy);
  return (
    <div className="pl-amount" role="group" aria-label={label}>
      <button type="button" data-press="" aria-label={t('less')} aria-disabled={!less || undefined} onClick={() => onStep(-1)}><Icon name="minus" size={22} weight={2.8} /></button>
      <span role="status"><b key={children}>{children}</b>{note ? <small>{note}</small> : null}</span>
      <button type="button" data-press="" aria-label={t('more')} aria-disabled={!more || undefined} onClick={() => onStep(1)}><Icon name="plus" size={22} weight={2.8} /></button>
    </div>
  );
}

const DAYS_AHEAD = 28;
export function WhenStage({ asked, set, today, minute, hours }: StageProps) {
  const t = useT(copy);
  const f = useFormat();
  const { town } = useTown();
  const days = useMemo(() => Array.from({ length: DAYS_AHEAD }, (_, i) => ({ date: plusDays(today, i) })), [today]);
  const places = useQuery('venues.list', { town: town.id, limit: 50 }).data?.items ?? [];
  const at = Date.parse(`${asked.date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`) + serverNow() - minute * 60_000;
  const now = asked.date === today ? minute / 60 : 18;
  return (
    <>
      <Days label={t('whichDay')} today={today} days={days} value={hours.date} onChange={(date) => set({ date })} />
      <Tarcza label={t('fromWhen')} now={now} value={asked.start === null ? now : Math.max(6, asked.start / 60)} height={172} count={(hour) => countOpen(places, at + hour * 3_600_000, serverNow()).sure} onChange={(hour) => set({ start: Math.abs(hour - now) < 0.01 ? null : Math.round(hour * 60) })} />
      <p className="pl-span">{hours.days > 1 ? t('fromDay', { day: f.day(hours.date, { now: serverNow() }), time: clockOf(hours.from) }) : `${clockOf(hours.from)}–${clockOf(hours.to)}`}</p>
    </>
  );
}

export function LongStage({ asked, set, hours }: StageProps) {
  const t = useT(copy);
  const f = useFormat();
  const last = LENGTHS.length - 1;
  const step = (next: number) => {
    if (next < 0 || next > last) return feel('opor');
    feel('przeskok');
    set({ long: next });
  };
  const one = LENGTHS[asked.long]!;
  const [number, ...word] = ('days' in one ? t('days', { count: one.days }) : t('hours', { count: one.hours })).split(' ');
  return (
    <>
      <div className="pl-long">
        <button type="button" data-press="" aria-label={t('less')} aria-disabled={!asked.long || undefined} onClick={() => step(asked.long - 1)}><Icon name="minus" size={24} weight={2.8} /></button>
        <Knob size={KNOB} step={asked.long} last={last} label={t('howLong')} text={number!} note={word.join(' ')} onStep={(long) => set({ long })} />
        <button type="button" data-press="" aria-label={t('more')} aria-disabled={asked.long >= last || undefined} onClick={() => step(asked.long + 1)}><Icon name="plus" size={24} weight={2.8} /></button>
      </div>
      <p className="pl-span">{hours.days > 1 ? `${spanOf(hours.date, hours.days, (date) => f.date(date))}, ${t('nights', { count: hours.days - 1 })}` : `${clockOf(hours.from)}–${clockOf(hours.to)}`}</p>
    </>
  );
}

const ORDER: readonly Mood[] = ['calm', 'foodie', 'romantic', 'culture', 'party', 'outdoors'];
const PACES: readonly Pace[] = ['slow', 'normal', 'fast'];
export function MoodStage({ asked, set, mine }: StageProps) {
  const t = useT(copy);
  const f = useFormat();
  const interests = asked.interests ?? mine;
  const flip = <T,>(list: readonly T[], one: T): T[] => {
    const on = list.includes(one);
    feel(on ? 'cofnij' : 'zatrzask');
    return on ? list.filter((other) => other !== one) : [...list, one];
  };
  return (
    <>
      <Pasek even label={t('paceLabel')} height={52} options={PACES.map((id) => ({ id, name: t(id) }))} value={asked.pace} onChange={(pace) => set({ pace })} />
      <div className="pl-likes" role="group" aria-label={t('tab_mood')}>
        {ORDER.map((id) => <Chip key={id} on={asked.moods.includes(id)} onPress={() => set({ moods: flip(asked.moods, id) })}>{id === 'romantic' ? t('romantic') : f.pick(MOODS[id])}</Chip>)}
        {(Object.keys(INTERESTS) as InterestId[]).map((id) => <Chip key={id} on={interests.includes(id)} onPress={() => set({ interests: flip(interests, id) })}>{f.pick(INTERESTS[id].name)}</Chip>)}
      </div>
    </>
  );
}
