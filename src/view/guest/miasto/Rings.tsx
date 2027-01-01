/**
 * Stories right under the big photograph: the pins stand on the edge of the first screen, so they are seen without a scroll. A place is
 * our pin, a person is a circle; the ring says how many stories there are and which are new. The row rolls sideways and the pins sway.
 */
import { memo, useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { MomentRing, StoryRing } from '../../api/contract';
import { feel, Icon, Otoczka, Person, Pietro, pinPath, PIN, pressOf, ZnakLokalu } from '../../kit';
import { useFormat, useT } from '../../i18n/core';
import { calm, clamp, onDraw, Spring, SPRINGS } from '../../motion';
import { router, sheets } from '../../shell/app';
import { afterCalm } from '../../shell/calm';
import { preload } from '../../shell/routes';
import { barwa } from '../../theme';
import type { City, Room } from './data';
import { Halo } from './Halo';
import { Invite } from './Invite';
import { shelfOf } from './shelf';
import { InCircle } from '../relacje/InCircle';
import { THEME_HUE } from '../rozmowa/look';
import { liveOf, momentIn, storyIn, useCircles, useRings } from './told';
import { isSeen, useSeen } from './seen';
import { words } from './words';
import './rings.css';

const MOST = 16;
/** The plus is a tool, not a story: it is smaller than all of them, px. */
const PLUS = 48;
/** So many places with something new stand before the friends. */
const LEAD = 3;
/** Thickness of the ring here, px: it is looked at from an arm away. */
const RING = 4.5;
/** One after another, ms. */
const TURN = 70;
/** Degrees at the most, and per pixel of a step. */
const SWAY = { most: 13, by: 0.75 };

interface Ring { key: string; fresh: boolean; draw(turn: number): ReactNode }

export const Rings = memo(function Rings({ city, room, hue }: { city: City; room: Room; hue: number }) {
  const t = useT(words);
  const rings = useRings(city);
  const seen = useSeen();
  const { mine, friends, signedIn } = useCircles(city);
  const shelf = shelfOf(city, room);
  const places = rings.map((ring): Ring => ({ key: ring.venue.id, fresh: !isSeen(ring, seen), draw: (turn) => <Place ring={ring} size={shelf?.size ?? 0} turn={turn} ground={hue} /> }));
  const people = friends.map((ring): Ring => ({ key: ring.person.id, fresh: !ring.allSeen, draw: (turn) => <Face ring={ring} size={shelf?.size ?? 0} turn={turn} ground={hue} /> }));
  const isFresh = useFresh([...places, ...people]);
  const newest = new Map(rings.map((ring) => [ring.venue.id, liveOf(ring).at(-1)?.publishedAt ?? '']));
  const fresh = places.filter(isFresh).sort((a, b) => newest.get(b.key)!.localeCompare(newest.get(a.key)!));
  const all = [...fresh.slice(0, LEAD), ...people.filter(isFresh), ...people.filter((one) => !isFresh(one)), ...fresh.slice(LEAD), ...places.filter((one) => !isFresh(one))];
  const row = useSway();
  // A touch must not wait for the screen of the stories.
  const any = all.length > 0;
  useEffect(() => (any ? afterCalm(() => void preload('guest.stories').catch(() => {}), 300) : undefined), [any]);
  if (!shelf || (!all.length && !mine)) return null;
  const own = signedIn ? 1 : 0;
  return (
    <Pietro hue={hue} full={false} id="stories">
      <ul ref={row} className="or-row no-bar" aria-label={t('stories')} style={{ '--pin': `${shelf.size}px`, '--rise': `${shelf.rise}px` } as CSSProperties}>
        {!signedIn ? null : mine ? <li><Face ring={mine} size={shelf.size} turn={0} ground={hue} /></li> : <li className="or-add" style={{ '--pin': `${PLUS}px` } as CSSProperties}><Add size={PLUS} /></li>}
        {all.slice(0, MOST).map(({ key, draw }, i) => <li key={key}>{draw(i + own)}</li>)}
        {signedIn ? null : <li><Bare size={shelf.size} turn={Math.min(all.length, MOST)} icon="people" label={t('storiesFriends')} name={t('ofFriends')} onPress={() => { feel('dotyk'); sheets.open('sign-in', { reason: 'crew' }); }} /></li>}
      </ul>
    </Pietro>
  );
});

/** Somebody comes back from a story into the pin it grew out of: what has been seen now stays in its place until the next visit. */
function useFresh(all: readonly Ring[]): (one: Ring) => boolean {
  const kept = useRef(new Set<string>());
  for (const { key, fresh } of all) if (fresh) kept.current.add(key);
  return ({ key }) => kept.current.has(key);
}

/** The pins stand on their tips and lean back when the row is thrown. */
function useSway() {
  const row = useRef<HTMLUListElement>(null);
  const lean = useRef<Spring>(null);
  useLayoutEffect(() => {
    const el = row.current;
    if (!el || calm()) return;
    const spring = (lean.current ??= new Spring(0, SPRINGS.gum));
    let was = el.scrollLeft;
    let rest = 0;
    const roll = () => {
      const by = el.scrollLeft - was;
      was = el.scrollLeft;
      spring.to(clamp(by * SWAY.by, -SWAY.most, SWAY.most));
      clearTimeout(rest);
      rest = window.setTimeout(() => spring.to(0), 60);
    };
    let drawn = 0;
    const off = onDraw(() => {
      if (spring.p === drawn) return;
      drawn = spring.p;
      el.style.setProperty('--sway', `${drawn.toFixed(2)}deg`);
    });
    el.addEventListener('scroll', roll, { passive: true });
    return () => {
      clearTimeout(rest);
      spring.stop();
      off();
      el.removeEventListener('scroll', roll);
    };
  });
  return row;
}

interface ItemProps { size: number; turn: number; ground?: number }
const enter = (turn: number) => ({ '--turn': `${Math.min(turn, 7) * TURN}ms` }) as CSSProperties;

function Place({ ring, size, turn, ground }: ItemProps & { ring: StoryRing }) {
  const t = useT(words);
  const f = useFormat();
  const known = useSeen();
  const seen = isSeen(ring, known);
  const { venue } = ring;
  const one = storyIn(ring, known);
  const pic = useRef<HTMLSpanElement>(null);
  return (
    <button type="button" className="or-one" data-seen={seen || undefined} style={enter(turn)} aria-label={t('storyOfVenue', { name: venue.name })} {...barwa(venue)}
      onClick={(event) => {
        feel('rosnie');
        router.push('guest.stories', { venueId: venue.id }, pressOf(event, pic.current ?? event.currentTarget, `story-${venue.id}`));
      }}>
      <span className="or-pic" style={{ height: size * PIN }}>
        <span ref={pic} className="or-in" data-pin="" data-morph={`story-${venue.id}`} style={{ clipPath: `path('${pinPath(size)}')` }}><InCircle photo={one?.photo ?? null} text={one ? f.pick(one.text) : ''} hue={venue} size={size} /></span>
        <Halo venue={venue} size={size} line={RING} ground={ground} spot="row" late={turn * TURN * 2} />
        <span className="or-sign"><ZnakLokalu venue={venue} size={Math.round(size * 0.42)} rim /></span>
      </span>
      <b>{venue.name}</b>
    </button>
  );
}

function Face({ ring, size, turn, ground }: ItemProps & { ring: MomentRing }) {
  const t = useT(words);
  const { person, me } = ring;
  const one = momentIn(ring);
  const pic = useRef<HTMLSpanElement>(null);
  return (
    <button type="button" className="or-one" data-seen={ring.allSeen || undefined} style={enter(turn)} aria-label={me ? t('yoursStory') : t('storyOfFriend', { name: person.name })} {...barwa({ id: person.id })}
      onClick={(event) => {
        feel('rosnie');
        router.push('guest.moment', { personId: person.id }, pressOf(event, pic.current ?? event.currentTarget, `moment-${person.id}`));
      }}>
      <span className="or-pic" style={{ height: size * PIN }}>
        <span ref={pic} className="or-in" data-round="" data-morph={`moment-${person.id}`}><InCircle photo={one?.photo ?? null} text={one?.text ?? ''} hue={one?.theme ? THEME_HUE[one.theme] : { id: person.id }} size={size} /></span>
        <Otoczka shape="kolo" size={size} line={RING} hue={ground} parts={ring.moments.length} fresh={me ? 0 : ring.moments.filter((moment) => !moment.seen).length} runs={`row-${person.id}`} late={turn * TURN * 2} />
        <span className="or-sign" data-round=""><Person name={person.name} id={person.id} avatar={person.avatar} size={Math.round(size * 0.42)} silent /></span>
      </span>
      <b>{me ? t('yoursStory') : person.name.split(' ')[0]}</b>
    </button>
  );
}

function Add({ size }: { size: number }) {
  const t = useT(words);
  return <Bare size={size} turn={0} icon="plus" label={t('addStory')} name={t('addShort')} onPress={() => { feel('rosnie'); router.push('guest.moment-new', {}); }} />;
}
function Bare({ size, turn, icon, label, name, onPress }: ItemProps & { icon: 'plus' | 'people'; label: string; name: string; onPress(): void }) {
  return (
    <button type="button" className="or-one" style={enter(turn)} aria-label={label} onClick={onPress}>
      <span className="or-pic" style={{ height: size * PIN }}><span className="or-in or-bare" data-round=""><Icon name={icon} size={size * 0.34} weight={2.8} /><small>{name}</small></span></span>
    </button>
  );
}

/** Nobody here has any: a town that waits for its places keeps the floor of voices. */
export function Voices({ city, hue }: { city: City; hue: number }) {
  const rings = useRings(city);
  const { mine, friends } = useCircles(city);
  return city.listed && !rings.length && !friends.length && !mine ? <Invite city={city} hue={hue} /> : null;
}
