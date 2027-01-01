/** What the stage of the filters shows: the dial of hours, the kinds, the order, the price with the rating, the districts, the mood. */
import { useMemo, useState } from 'react';
import type { Mood, VenueCard, VenueTrait } from '../../api/contract';
import { MOODS, TRAITS } from '../../config/business';
import { Chip, feel, Icon, Pasek, Tarcza, Wycinek, type IconName } from '../../kit';
import { useFormat, useT } from '../../i18n/core';
import { useAskNear } from '../miasto/askNear';
import { groupsIn } from '../miasto/groups';
import { countOpen, isoOf } from '../miasto/moment';
import { useNear } from '../miasto/near';
import { words as town } from '../miasto/words';
import { barwa } from '../../theme';
import { copy, sorts } from './copy';
import { dots } from './parts';
import { RATINGS, SORTS, WALKS, want, type Sort, type Wanted } from './store';

export interface StageProps {
  wanted: Wanted;
  /** The places of the town, at most fifty. */
  venues: readonly VenueCard[];
  /** How many of them there are altogether. */
  whole: number;
  now: number;
  zone: string;
}
const HOUR = 3_600_000;
const hourIn = (at: number, timeZone: string): number => {
  const [hour, minute] = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at).split(':').map(Number);
  return hour! + minute! / 60;
};

export function HourStage({ wanted, venues, now, zone }: StageProps) {
  const t = useT(copy);
  const [start] = useState(() => {
    const exact = hourIn(now, zone);
    const hour = Math.round(exact * 4) / 4;
    // Counted from the round hour, so „20:00” on the dial is 20:00 everywhere.
    return { at: Math.round((now + (hour - exact) * HOUR) / 60_000) * 60_000, hour };
  });
  const momentOf = (hour: number) => (hour === start.hour ? now : start.at + (hour - start.hour) * HOUR);
  const [turned, setTurned] = useState(() => (wanted.at ? start.hour + (Date.parse(wanted.at) - start.at) / HOUR : start.hour));
  // Switched off somewhere else (the tile, „Wyczyść”): the dial goes back to now.
  const [was, setWas] = useState(wanted.at);
  if (was !== wanted.at) {
    setWas(wanted.at);
    if (!wanted.at && turned > start.hour) setTurned(start.hour);
  }
  const past = turned < start.hour - 0.01;
  const counted = wanted.at ? countOpen(venues, Date.parse(wanted.at), now) : null;
  return (
    <>
      <Tarcza
        label={t('hour')} now={start.hour} value={turned} height={164}
        count={(hour) => countOpen(venues, momentOf(Math.max(hour, start.hour)), now).sure}
        onChange={(hour) => {
          setTurned(hour);
          const at = hour > start.hour + 0.01 ? isoOf(momentOf(hour)) : null;
          setWas(at);
          want({ at, ...(at && { open: false }) });
        }}
      />
      {past || counted?.more ? <p className="f-note" role="status">{t(past ? 'hourPast' : 'hourMore')}</p> : null}
    </>
  );
}

const flip = <T,>(list: readonly T[], one: T): T[] => (list.includes(one) ? list.filter((other) => other !== one) : [...list, one]);
function Moods({ wanted, venues }: StageProps) {
  const t = useT(copy);
  const f = useFormat();
  // Only what somebody here has: a filter that can never answer is a dead end.
  const moods = (Object.keys(MOODS) as Mood[]).filter((mood) => wanted.moods.includes(mood) || venues.some((venue) => venue.moods.includes(mood)));
  const traits = (Object.keys(TRAITS) as VenueTrait[]).filter((trait) => wanted.traits.includes(trait) || venues.some((venue) => venue.traits?.includes(trait)));
  return (
    <>
      {moods.length ? <h3>{t('mood')}</h3> : null}
      <div className="k-chips" role="group" aria-label={t('mood')}>{moods.map((mood) => <Chip key={mood} on={wanted.moods.includes(mood)} onPress={() => want({ moods: flip(wanted.moods, mood) })}>{f.pick(MOODS[mood])}</Chip>)}</div>
      {traits.length ? <h3>{t('traits')}</h3> : null}
      <div className="k-chips" role="group" aria-label={t('traits')}>{traits.map((trait) => <Chip key={trait} on={wanted.traits.includes(trait)} onPress={() => want({ traits: flip(wanted.traits, trait) })}>{f.pick(TRAITS[trait].name)}</Chip>)}</div>
    </>
  );
}

export function KindStage(props: StageProps) {
  const o = useT(town);
  const { wanted, venues } = props;
  const { kinds } = wanted;
  return (
    <>
    <div className="f-kinds">
      {groupsIn(venues).map((group) => {
        const on = group.kinds.every((kind) => kinds.includes(kind));
        return (
          <button key={group.id} type="button" data-press="" aria-pressed={on} {...barwa(group.hue)} onClick={() => { feel(on ? 'cofnij' : 'zatrzask'); want({ kinds: [...kinds.filter((kind) => !group.kinds.includes(kind)), ...(on ? [] : group.kinds)] }); }}>
            <Wycinek cut={group.thing} size={38} /><b>{o(group.id)}</b>
          </button>
        );
      })}
    </div>
    <Moods {...props} />
    </>
  );
}

const SORT_ICON: Record<Sort, IconName> = { smart: 'spark', near: 'near', rating: 'star', popular: 'people', cheap: 'coin', new: 'flag' };
export function SortStage({ wanted }: StageProps) {
  const t = useT(copy);
  const s = useT(sorts);
  const near = useNear();
  const askNear = useAskNear();
  const choose = async (sort: Sort) => {
    if (sort === 'near' && near.status !== 'on' && !(await askNear())) return;
    want({ sort });
  };
  return (
    <>
      <div className="f-sorts" role="radiogroup" aria-label={t('tabSort')}>
        {SORTS.map((sort) => (
          <button key={sort} type="button" role="radio" data-press="" aria-checked={wanted.sort === sort} aria-busy={(sort === 'near' && near.status === 'asking') || undefined} onClick={() => { feel('wybor'); void choose(sort); }}>
            <Icon name={SORT_ICON[sort]} size={20} weight={2.2} /><b>{s(sort)}</b>
          </button>
        ))}
      </div>
      <p className="f-note" aria-live="polite">{t(`${wanted.sort}Sub`)}</p>
    </>
  );
}

const ANY = '0';
export function PriceStage({ wanted }: StageProps) {
  const t = useT(copy);
  const f = useFormat();
  const grade = (rating: number) => rating.toLocaleString(f.locale, { minimumFractionDigits: 1 });
  return (
    <>
      <h3>{t('price')}</h3>
      <Pasek
        label={t('price')} value={String(wanted.price ?? 0)} onChange={(id) => want({ price: id === ANY ? null : id === '1' ? 1 : id === '2' ? 2 : 3 })}
        options={[{ id: ANY, name: t('anyPrice') }, ...([1, 2, 3] as const).map((level) => ({ id: String(level), name: `${dots(level)} ${t(`price${level}`)}`, short: dots(level), label: t(`price${level}`) }))]}
      />
      <h3>{t('rating')}</h3>
      <Pasek
        label={t('rating')} value={String(wanted.rating ?? 0)} onChange={(id) => want({ rating: id === ANY ? null : Number(id) })}
        options={[{ id: ANY, name: t('anyRating') }, ...RATINGS.map((rating) => ({ id: String(rating), name: t('ratingFrom', { rating: grade(rating) }), short: `${grade(rating)}+`, label: t('ratingFrom', { rating: grade(rating) }) }))]}
      />
      {wanted.rating ? <p className="f-note" role="status">{t('ratingNote')}</p> : null}
    </>
  );
}

/** How far to walk, and which part of the town. */
export function WhereStage({ wanted, venues, whole }: StageProps) {
  const t = useT(copy);
  const near = useNear();
  const askNear = useAskNear();
  const districts = useMemo(() => {
    const counted = new Map<string, number>();
    for (const { district } of venues) if (district) counted.set(district, (counted.get(district) ?? 0) + 1);
    return [...counted].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [venues]);
  const walk = async (id: string) => {
    if (id === ANY) return want({ within: null });
    if (near.status === 'on' || (await askNear())) want({ within: Number(id) });
  };
  // A number stands only when every place has been counted.
  const dot = (count: number) => (whole > venues.length ? null : <i className="q-dot">{count}</i>);
  return (
    <>
      <h3>{t('howFar')}</h3>
      <Pasek label={t('howFar')} value={String(wanted.within ?? 0)} onChange={(id) => void walk(id)} options={[{ id: ANY, name: t('anyFar') }, ...WALKS.map((count) => ({ id: String(count), name: t('walkMin', { count }), short: String(count), label: t('walkMin', { count }) }))]} />
      <h3>{t('district')}</h3>
      {districts.length ? (
        <div className="k-chips">
          <Chip on={!wanted.district} onPress={() => want({ district: null })}>{t('wholeTown')}{dot(whole)}</Chip>
          {districts.map(([name, many]) => <Chip key={name} on={wanted.district === name} onPress={() => want({ district: wanted.district === name ? null : name })}>{name}{dot(many)}</Chip>)}
        </div>
      ) : <p className="f-note">{t('noDistricts')}</p>}
    </>
  );
}
