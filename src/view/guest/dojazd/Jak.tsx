/**
 * „Jak tam dotrzesz?”: four things on a road. The chosen one runs through the town, then goes into one of two holes: we lead,
 * or the maps of the phone do. A tap does the same as a throw. Minutes only where they are counted honestly.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { Travel } from '../../../bridge/links';
import { data, metresBetween, minutesByBike, minutesOnFoot, useQuery, useTown } from '../../api';
import { storage } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { CloseButton, feel, Icon, say, useAct, type IconName } from '../../kit';
import { minutesOf, wholeM } from '../../map/streets';
import { onDraw, Spring, SPRINGS, useDrag } from '../../motion';
import type { Rect } from '../../shell/router';
import type { SheetProps } from '../../shell/sheets';
import { barwa, hueFor, paint } from '../../theme';
import { roundUp } from '../ekipa/go';
import { coming, tell, useTold } from '../ekipa/told';
import { startGoing } from '../mapa/going';
import { inTown } from '../mapa/places';
import { appsHere, lastApp, openMaps, type MapsApp } from './apps';
import { copy } from './copy';
import { useStart } from './from';
import { Face, Goal, Land } from './Land';
import { Pojazd, TRAVEL_HUE, TRAVELS } from './things';
import { useWay } from './trail';
import './dojazd.css';

type Hole = 'here' | 'maps';
/** What was chosen the last time stands ready. */
const KEY = 'tapi.way.mode';
const MINUTE = 60_000;
/** On a short phone the town is low, and the pin in it small. */
/** A low phone, the same as in dojazd.css. Without knowing where the guest is, a strip of the town would only push the minutes under the buttons there. */
const LOW = 700;
const PIN_SIZE = window.innerHeight < LOW ? 42 : 62;
/** A thing flies into the hole so long, ms. */
const FALL = 240;
/** Until the app is closed: one question is enough. */
let refused = false;

export default function Jak({ params, active, close }: SheetProps<'way'>) {
  const { lat, lng, name, distanceM, person } = params;
  const t = useT(copy);
  const c = useT(coming);
  const f = useFormat();
  const { town } = useTown();
  const here = inTown(params, town);
  const pin = useQuery('venues.pins', { town: town.id }).data?.find((one) => one.lat === lat && one.lng === lng);
  const hue = hueFor(pin ?? (person ? { id: person.id } : 203));
  const { me, from, middle, busy, ask } = useStart(town, active);
  const [travel, setTravel] = useState<Travel>(() => TRAVELS.find((one) => one === storage.get(KEY)) ?? 'walk');
  const gait = travel === 'bike' ? 'bike' : 'walk';
  const found = useWay(town.id, from, params, gait);
  const other = useWay(town.id, from, params, gait === 'bike' ? 'walk' : 'bike');
  const [choosing, setChoosing] = useState(false);

  // The sheet itself is in the colour of the place, also under its handle.
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const sheet = root.current?.closest<HTMLElement>('.sheet');
    if (!sheet) return;
    sheet.classList.add('dj-sheet');
    // And the paper that its outline is cut out of while it moves.
    for (const el of [sheet, sheet.parentElement]) if (el) paint(el, hue);
  }, [hue]);

  const straight = me ? metresBetween(me, params) : here ? metresBetween(from, params) : distanceM;
  const wayOf = (one: Travel) => (one === gait ? found : one === 'walk' || one === 'bike' ? other : null)?.way ?? null;
  const minutes = (one: Travel): number | null => {
    if (one === 'car' || one === 'tram') return null;
    const way = wayOf(one);
    return way ? minutesOf(wholeM(way), one) : straight === null ? null : one === 'walk' ? minutesOnFoot(straight) : minutesByBike(straight);
  };
  const legs = travel === 'walk' || travel === 'bike';
  const canLead = legs && here && found.state !== 'far';
  const time = minutes(travel);
  const there = time === null ? null : new Date(Date.now() + time * MINUTE).toISOString();
  const metres = found.way && legs ? wholeM(found.way) : straight;
  const far = metres === null ? null : `${f.distance(metres)}${found.way && legs ? '' : ` ${t('straight')}`}`;
  /** Nobody said where they are: said plainly, with the button that changes it beside it. */
  const counted = here && middle;
  const nameOf = (one: Travel) => t(one === 'tram' && town.id !== 'pl-krakow' && town.id !== 'it-bologna' ? 'bus' : one);

  /* ── where it goes ── */

  const apps = appsHere(travel, town.id);
  const app = lastApp(apps) ?? (apps.length === 1 ? apps[0]! : null);
  const holes = { here: useRef<HTMLButtonElement>(null), maps: useRef<HTMLButtonElement>(null) };
  const gone = useRef(false);
  const intoMaps = (which: MapsApp) => void openMaps(which, params, travel).then(() => close(), () => (feel('opor'), say(t('failed'))));
  const into = (hole: Hole, rect?: Rect) => {
    if (gone.current) return;
    if (hole === 'maps') {
      if (app) return intoMaps(app);
      return feel('rosnie'), setChoosing(true);
    }
    if (!canLead) return feel('opor');
    gone.current = true;
    feel('rosnie');
    close();
    startGoing({ lat, lng, name: person?.name ?? name, mode: travel, ...(pin && { venueId: pin.id }), ...(person && { person: person.id }) }, rect && { morph: { id: 'way-guide', rect } });
  };
  const rectAt = (hole: Hole): Rect | undefined => {
    const box = holes[hole].current?.getBoundingClientRect();
    return box && { x: box.x, y: box.y, width: box.width, height: box.height };
  };
  const pick = (one: Travel) => {
    setChoosing(false);
    if (one === travel) return;
    feel('zatrzask');
    setTravel(one);
    void storage.set(KEY, one);
  };
  /** A tap on a hole: the chosen thing goes there by itself. */
  const throwIn = async (hole: Hole) => {
    if (hole === 'here' && !canLead) return feel('opor');
    // Leading begins with knowing where from. Whoever says no sees the way from the middle of the town, and is not asked again.
    if (hole === 'here' && middle && !refused && !(await ask())) refused = true;
    // Which map is still to be chosen: the thing waits on the road.
    if (hole === 'maps' && !app) return into(hole);
    const rect = rectAt(hole);
    things.current[travel]?.fall(rect);
    setTimeout(() => into(hole, rect), FALL);
  };
  const things = useRef<Partial<Record<Travel, ThingHandle>>>({});

  /** Somebody who said „Jestem tu”: they hear one hour from me, the same one on every card. */
  const friend = useQuery('friends.here', {}, { enabled: person !== undefined }).data?.friends.find((one) => one.person.id === person?.id);
  const told = useTold(friend?.messageId);
  const hour = time === null ? null : roundUp(data.serverNow() + time * MINUTE);
  const come = useAct(async () => {
    if (!friend || !hour) return false;
    const done = await tell(friend, hour);
    if (done.ok) feel('poszlo');
    return done;
  }, { back: 0 });

  const why = !here || (legs && found.state === 'far') ? t('farWhy') : travel === 'car' ? t('carWhy') : travel === 'tram' ? t('tramWhy') : null;
  return (
    <div ref={root} className="dj" data-person={person ? '' : undefined}>
      <header className="dj-head">
        <CloseButton look="ink" onPress={() => close()} />
        <h1>{t('how')}</h1>
        <p><span>{person ? t('person', { name: person.name }) : name}</span>{far && !counted ? <small>{far}</small> : null}</p>
        {counted ? (
          <div>
            <small>{far} {t('middle')}</small>
            <button type="button" className="dj-from" data-press="" data-busy={busy || undefined} onClick={() => (feel('dotyk'), void ask())}><Icon name="near" size={18} weight={2.4} /><b>{t('fromMe')}</b></button>
          </div>
        ) : null}
      </header>
      {here && !(counted && innerHeight < LOW) ? (
        <div className="dj-window">
          <Land found={found} from={from} to={params} hue={TRAVEL_HUE[travel]} place={hue} straight={!legs} start={me ? <i className="dj-me" /> : <i className="dj-mid" />} pin={PIN_SIZE} goal={<Goal size={PIN_SIZE}><Face pin={pin} person={person ?? null} size={PIN_SIZE * 0.77} /></Goal>} />
        </div>
      ) : null}
      <div className="dj-road" role="radiogroup" aria-label={t('how')} data-own-drag="">
        <svg viewBox="0 0 360 96" preserveAspectRatio="none" aria-hidden="true"><path d="M-14 86Q180 22 374 86" /><path d="M-14 86Q180 22 374 86" /></svg>
        {TRAVELS.map((one, i) => {
          const min = minutes(one);
          return (
            <Thing
              key={one} ref={(handle) => { if (handle) things.current[one] = handle; else delete things.current[one]; }} travel={one} at={i} on={one === travel} name={nameOf(one)}
              note={min === null ? t('inMaps') : t('about', { count: min })} holes={holes} open={(hole) => hole === 'maps' || ((one === 'walk' || one === 'bike') && here)} onPick={() => pick(one)} onDrop={(hole) => into(hole, rectAt(hole))}
            />
          );
        })}
      </div>
      {friend && person && told ? (
        <div className="dj-told">
          <p role="status"><Icon name="check" size={19} weight={3} />{told.at ? c('knows', { name: person.name, time: f.time(told.at) }) : c('knowsHere', { name: person.name })}</p>
          {told.at && hour && hour !== told.at && !why ? <button type="button" data-press="" disabled={come.state === 'busy'} onClick={() => void come.run()}>{come.words ?? c('move', { time: f.time(hour) })}</button> : null}
        </div>
      ) : friend && hour && !why ? (
        <button type="button" className="dj-come" data-press="" data-state={come.state} disabled={come.state === 'busy'} onClick={() => void come.run()}><Icon name="chat" size={20} weight={2.4} /><b>{come.words ?? c('tell', { time: f.time(hour) })}</b></button>
      ) : <p className="dj-say" role="status" data-why={why ? '' : undefined}>{why ?? (there ? (counted ? `${t('aboutAlone', { count: time! })} ${t('middle')}` : t('aboutAt', { count: time!, time: f.time(there) })) : found.state === 'opening' ? t('opening') : '')}</p>}
      {choosing ? (
        <div className="dj-apps" role="group" aria-label={t('openIn')}>
          {apps.map((one, i) => <button key={one} type="button" data-press="" aria-label={t(OPEN_IN[one])} style={{ '--i': i } as CSSProperties} {...barwa(APP_HUE[one])} onClick={() => (feel('klocek'), intoMaps(one))}><b>{t(one)}</b></button>)}
          <button type="button" className="dj-apps-back" data-press="" aria-label={t('how')} onClick={() => (feel('cofnij'), setChoosing(false))}><Icon name="back" size={22} weight={2.4} /></button>
        </div>
      ) : (
        <div className="dj-holes" data-one={canLead ? undefined : ''}>
          {canLead ? <HoleButton ref={holes.here} icon="route" main onPress={() => void throwIn('here')}>{t('lead')}</HoleButton> : null}
          <div>
            <HoleButton ref={holes.maps} icon="map" onPress={() => void throwIn('maps')} {...(app && { label: t(OPEN_IN[app]) })}>{app ? t(app) : t('openIn')}</HoleButton>
            {app && apps.length > 1 ? <button type="button" className="dj-other" data-press="" aria-label={t('other')} onClick={() => (feel('przeskok'), setChoosing(true))}><Icon name="more" size={20} weight={2.8} /></button> : null}
          </div>
        </div>
      )}
    </div>
  );
}

const OPEN_IN = { apple: 'inApple', google: 'inGoogle', waze: 'inWaze', citymapper: 'inCitymapper' } as const satisfies Record<MapsApp, string>;
const APP_HUE: Record<MapsApp, number> = { apple: 232, google: 92, waze: 203, citymapper: 125 };

function HoleButton({ ref, icon, main = false, label, onPress, children }: { ref: React.Ref<HTMLButtonElement>; icon: IconName; main?: boolean; label?: string; onPress(): void; children: string }) {
  return (
    <button ref={ref} type="button" className="dj-hole" data-main={main || undefined} data-press="" aria-label={label} onPointerDown={() => feel('ugiecie')} onClick={onPress}>
      <Icon name={icon} size={24} weight={2.3} /><b>{children}</b>
    </button>
  );
}

interface ThingHandle {
  /** Into a hole, or back onto the road without one. */
  fall(rect?: Rect): void;
}
/** So near to a hole the thing is taken by it, px. */
const TAKES = 26;

function Thing({ ref, travel, at, on, name, note, holes, open, onPick, onDrop }: {
  ref: React.Ref<ThingHandle>; travel: Travel; at: number; on: boolean; name: string; note: string;
  holes: Record<Hole, React.RefObject<HTMLButtonElement | null>>; open(hole: Hole): boolean; onPick(): void; onDrop(hole: Hole): void;
}) {
  const el = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLSpanElement>(null);
  const [[x, y, size]] = useState(() => [new Spring(0, SPRINGS.gum), new Spring(0, SPRINGS.gum), new Spring(on ? 1 : 0, SPRINGS.gum)] as const);
  const over = useRef<Hole | null>(null);
  const home = useRef({ x: 0, y: 0 });
  useEffect(() => {
    if (size.t !== -1) size.to(on ? 1 : 0);
  }, [on, size]);
  useLayoutEffect(() => {
    const draw = () => {
      const s = size.p < 0 ? Math.max(0, 1.24 + size.p * 1.24) : 0.86 + size.p * 0.38;
      if (body.current) body.current.style.transform = `translate(${x.p}px,${y.p}px) rotate(${Math.max(-18, Math.min(18, x.v * 0.012))}deg) scale(${s})`;
    };
    draw();
    return onDraw(draw);
  }, [x, y, size]);
  const measure = () => {
    const box = body.current!.getBoundingClientRect();
    home.current = { x: box.x + box.width / 2 - x.p, y: box.y + box.height / 2 - y.p };
  };
  const back = () => (x.tune(SPRINGS.gum).to(0), y.tune(SPRINGS.gum).to(0), size.tune(SPRINGS.gum).to(1));
  const fall = (rect?: Rect) => {
    if (!rect) return void back();
    measure();
    x.tune(SPRINGS.decide).to(rect.x + rect.width / 2 - home.current.x);
    y.tune(SPRINGS.decide).to(rect.y + rect.height / 2 - home.current.y);
    size.tune(SPRINGS.decide).to(-1);
    // Left in the sheet when the maps come back: the thing stands on the road again.
    setTimeout(back, 900);
  };
  const handle = useRef<ThingHandle>({ fall });
  handle.current.fall = fall;
  useLayoutEffect(() => {
    if (typeof ref === 'function') {
      ref(handle.current);
      return () => void ref(null);
    }
    return undefined;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const mark = (hole: Hole | null) => {
    if (hole === over.current) return;
    if (over.current) holes[over.current].current?.removeAttribute('data-takes');
    if (hole) feel('prog'), holes[hole].current?.setAttribute('data-takes', '');
    over.current = hole;
  };
  const drag = useDrag({
    slop: 7,
    onStart: () => {
      measure();
      onPick();
      el.current?.setAttribute('data-held', '');
      size.tune(SPRINGS.gum).to(1.18);
    },
    onMove: ({ dx, dy }) => {
      x.set(dx);
      y.set(dy);
      const [cx, cy] = [home.current.x + dx, home.current.y + dy];
      mark((['here', 'maps'] as const).find((hole) => {
        const box = holes[hole].current?.getBoundingClientRect();
        return box && open(hole) && cx > box.left - TAKES && cx < box.right + TAKES && cy > box.top - TAKES && cy < box.bottom + TAKES;
      }) ?? null);
    },
    onEnd: ({ cancelled }) => {
      el.current?.removeAttribute('data-held');
      const hole = cancelled ? null : over.current;
      const box = hole && holes[hole].current?.getBoundingClientRect();
      mark(null);
      if (!hole || !box) return feel('cofnij'), back();
      fall({ x: box.x, y: box.y, width: box.width, height: box.height });
      setTimeout(() => onDrop(hole), FALL * 0.7);
    },
  });
  return (
    <button ref={el} type="button" role="radio" aria-checked={on} aria-label={`${name}, ${note}`} className="dj-one" data-press="" data-at={at} data-travel={travel} {...drag} onClick={onPick}>
      <span ref={body} className="dj-body"><i><Pojazd travel={travel} size={86} /></i></span>
      <b>{name}</b><small>{note}</small>
    </button>
  );
}
