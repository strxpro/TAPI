/** The chosen place. Its window comes flying from the pin; the card goes with the finger: down away, sideways to the next, up inside. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { data, useMutation, useNearAlert, useQuery } from '../../api';
import type { VenuePin } from '../../api/contract';
import { NEARBY } from '../../config/business';
import { location, open } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Icon, Nazwa, Okno, pressOf, say } from '../../kit';
import { onDraw, rubber, Spring, SPRINGS, useDrag } from '../../motion';
import { router, sheets } from '../../shell/app';
import { barwa } from '../../theme';
import { rememberVenues } from '../miasto/known';
import { copy } from './copy';
import { stars } from './places';

interface Props {
  pin: VenuePin;
  /** Metres from the real position, `null` when it is not known. */
  distance: number | null;
  /** Where its pin stands on the screen now: the middle of its window and its width. */
  from: { x: number; y: number; w: number } | null;
  onClose(): void;
  onStep: ((by: 1 | -1) => void) | null;
}

const PAST = 90;
/** It waits this far under the edge. */
const FROM = 320;
const WINDOW = 104;

/** The bookmark: fills when the server has answered, says out loud only what went wrong. */
function useKeep(pin: VenuePin): { on: boolean; toggle(): void } {
  const words = glossary[useLocale()];
  const [on, setOn] = useState(Boolean(pin.saved));
  useEffect(() => setOn(Boolean(pin.saved)), [pin.id, pin.saved]);
  const save = useMutation('saves.set', { reason: 'save' });
  return {
    on,
    toggle: () => {
      if (save.busy) return;
      void save.run({ type: 'venue', id: pin.id, saved: !on }).then((done) => {
        if (done.ok) {
          setOn(done.value.saved);
          feel(done.value.saved ? 'zatrzask' : 'cofnij');
        } else if (done.error) {
          feel('odmowa');
          say(done.error.code === 'offline' ? words.errors.offline.title : words.errors.server.title, { urgent: true });
        }
      });
    },
  };
}

/** The bell: the phone says it when the guest is close, as long as the app is open. The question of the system comes after ours. */
function useBell(pin: VenuePin): { on: boolean; busy: boolean; toggle(): void } {
  const t = useT(copy);
  const { on, set } = useNearAlert(pin.id);
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    if (on) {
      feel('cofnij');
      return void set(false);
    }
    const allowed = await location.permission().catch(() => null);
    if (allowed === 'blocked') return void ((await sheets.ask('where', { off: true })) && open.settings());
    if (allowed !== 'granted' && !(await sheets.ask('where', { off: false }))) return;
    const now = await set(true);
    feel(now === 'on' ? 'zatrzask' : 'opor');
    say(now === 'on' ? t('nearOn', { name: pin.name }) : now === 'full' ? t('nearFull', { max: NEARBY.max }) : now === 'denied' ? t('nearDenied') : t('noSignal'));
  };
  return { on, busy, toggle: () => {
    if (busy) return;
    setBusy(true);
    void toggle().finally(() => setBusy(false));
  } };
}

export function Card({ pin, distance, from, onClose, onStep }: Props) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const venue = useQuery('venues.get', { venueId: pin.id }).data;
  const keep = useKeep(pin);
  const bell = useBell(pin);
  const el = useRef<HTMLDivElement>(null);
  const window_ = useRef<HTMLSpanElement>(null);
  const [{ x, y, rise, fly }] = useState(() => ({ x: new Spring(0, SPRINGS.recoil), y: new Spring(0, SPRINGS.recoil), rise: new Spring(FROM, SPRINGS.tab), fly: new Spring(1, SPRINGS.grow) }));
  const held = useRef({ x: 0, y: 0, far: false });
  /** From the window's own place to the pin. */
  const flight = useRef({ dx: 0, dy: 0, s: 1 });

  useLayoutEffect(() => {
    const draw = () => {
      const down = y.p + rise.p;
      if (el.current) el.current.style.transform = x.p || down ? `translate(${x.p.toFixed(1)}px,${down.toFixed(1)}px)` : '';
      const { dx, dy, s } = flight.current;
      const p = fly.p;
      if (window_.current) window_.current.style.transform = p ? `translate(${(dx * p).toFixed(1)}px,${(dy * p - rise.p).toFixed(1)}px) scale(${(1 + (s - 1) * p).toFixed(4)})` : '';
    };
    const off = onDraw(draw);
    draw();
    return () => {
      off();
      for (const spring of [x, y, rise, fly]) spring.stop();
    };
  }, [x, y, rise, fly]);
  const stepped = useRef(false);
  const start = useRef(from);
  start.current = from;
  useLayoutEffect(() => {
    if (stepped.current) return void (stepped.current = false);
    const node = window_.current;
    if (!node || !el.current) return;
    const at = start.current;
    // Where it is going to stand: layout only, without the way it still has to go.
    const screen = el.current.offsetParent?.getBoundingClientRect();
    const middle = { x: (screen?.left ?? 0) + el.current.offsetLeft + node.offsetLeft + node.offsetWidth / 2, y: (screen?.top ?? 0) + el.current.offsetTop + node.offsetTop + node.offsetHeight / 2 };
    if (at) flight.current = { dx: at.x - middle.x, dy: at.y - middle.y, s: at.w / WINDOW };
    fly.set(at ? 1 : 0);
    fly.tune(SPRINGS.grow).to(0);
    rise.to(0);
  }, [pin.id, fly, rise]);

  const enter = () => {
    if (venue) rememberVenues([venue]);
    const rect = el.current?.getBoundingClientRect();
    router.push('guest.venue', { venueId: pin.id }, rect ? { morph: { id: `venue-${pin.id}`, rect } } : {});
  };
  const fling = (spring: Spring, to: number, speed: number, then: () => void) => {
    spring.tune(SPRINGS.fling).to(to, speed);
    feel('rozped');
    setTimeout(then, 130);
  };
  const drag = useDrag({
    axis: 'both',
    onStart({ dx, dy }) {
      // Caught on its way: it goes on from where it is.
      held.current = { x: x.p - dx, y: y.p - dy, far: false };
      return true;
    },
    onMove({ dx, dy }) {
      const sideways = Math.abs(dx) > Math.abs(dy);
      const left = held.current.x + dx;
      const top = held.current.y + dy;
      x.set(onStep && sideways ? left : sideways ? rubber(left, 60) : 0);
      y.set(sideways ? 0 : top < 0 ? rubber(top, 80) : top);
      const far = Math.max(Math.abs(x.p), y.p, -y.p * 2) > PAST;
      if (far !== held.current.far) feel((held.current.far = far) ? 'zatrzask' : 'przeskok');
    },
    onEnd({ vx, vy, cancelled }) {
      const width = el.current?.offsetWidth ?? 380;
      if (!cancelled && y.p + vy * 0.16 > PAST) return fling(y, 340, vy, onClose);
      if (!cancelled && y.p + vy * 0.1 < -PAST * 0.6) {
        y.tune(SPRINGS.recoil).to(0, vy);
        return enter();
      }
      const by = x.p + vx * 0.16;
      if (!cancelled && onStep && Math.abs(by) > PAST) {
        const side = by > 0 ? 1 : -1;
        return fling(x, side * width * 1.1, vx, () => {
          stepped.current = true;
          onStep(side > 0 ? -1 : 1);
          x.set(-side * width);
          x.tune(SPRINGS.tab).to(0);
        });
      }
      x.tune(SPRINGS.recoil).to(0, vx);
      y.tune(SPRINGS.recoil).to(0, vy);
    },
  });

  const opening = venue ? f.open(venue.open, { now: data.serverNow() }) : t(pin.open ? 'open' : 'closed');
  const away = distance === null ? '' : f.distance(distance);
  const kind = w.venueKinds[pin.kind];
  const rating = venue?.rating ?? null;
  const average = rating?.average ?? pin.rating ?? null;
  const score = average === null ? null : stars(average, f.locale);
  const facts = [kind, opening, away && t('leftLine', { distance: away }), score, pin.visited ? t('visited') : '', pin.sponsored ? t('ad') : ''].filter(Boolean);
  const cover = pin.cover ?? venue?.cover ?? null;
  const others = (venue?.photos ?? []).filter((photo) => photo.ref !== cover?.ref).slice(0, 2);
  return (
    <div ref={el} className="map-card" data-own-drag="" data-morph={`venue-${pin.id}`} data-closed={!pin.open || undefined} {...barwa(pin)} {...drag} style={{ ...drag.style, transform: `translateY(${FROM}px)` }}>
      <button type="button" className="map-card-in" data-press="" aria-label={`${pin.name}. ${facts.join('. ')}`} onPointerDown={() => feel('ugiecie')} onClick={(event) => {
        if (venue) rememberVenues([venue]);
        if (el.current) router.push('guest.venue', { venueId: pin.id }, pressOf(event, el.current, `venue-${pin.id}`));
      }}>
        <span ref={window_} className="map-card-win"><Okno size={WINDOW} photo={cover} kind={pin.kind} hue={pin} /></span>
        <span className="map-card-say">
          <small>{[kind, away].filter(Boolean).join(' · ')}{pin.sponsored ? <em>{t('ad')}</em> : null}</small>
          <span className="k-word" data-share="name"><Nazwa max={27} lines={2}>{pin.name}</Nazwa></span>
          {score && average !== null ? <span className="map-card-rate"><b>{score}</b><Stars value={average} />{rating ? <small>{t('opinions', { count: rating.count })}</small> : null}</span> : null}
          <span className="map-card-open" data-now={pin.open || undefined}>{opening}</span>
        </span>
        {others.length ? <span className="map-card-more" aria-hidden="true">{others.map((photo) => <Okno key={photo.id} size={46} photo={photo} cut={null} kind={pin.kind} />)}</span> : null}
      </button>
      <div className="map-do">
        <button type="button" data-press="" aria-label={t('goTo', { name: pin.name })} onClick={() => (feel('dotyk'), sheets.open('way', { lat: pin.lat, lng: pin.lng, name: pin.name, distanceM: distance }))}><Icon name="route" size={19} weight={2.1} />{t('route')}</button>
        <button type="button" data-press="" aria-pressed={keep.on} aria-label={t(keep.on ? 'unsaveNamed' : 'saveNamed', { name: pin.name })} onClick={keep.toggle}><Icon name="bookmark" size={19} weight={2.1} filled={keep.on} /></button>
        <button type="button" data-press="" aria-pressed={bell.on} data-busy={bell.busy || undefined} aria-label={t(bell.on ? 'nearStop' : 'nearStart', { name: pin.name })} onClick={bell.toggle}><Icon name="bell" size={20} weight={2.1} filled={bell.on} /></button>
        <Button size="small" arrow onPress={enter}>{t('enter')}</Button>
      </div>
      <button type="button" className="k-sr" onClick={onClose}>{t('close')}</button>
    </div>
  );
}

/** Five stars, filled as far as the average goes. The number stands beside them. */
function Stars({ value }: { value: number }) {
  const row = [1, 2, 3, 4, 5].map((n) => <Icon key={n} name="star" size={14} filled weight={1} />);
  return <span className="map-stars" aria-hidden="true"><span>{row}</span><span style={{ clipPath: `inset(0 ${((1 - value / 5) * 100).toFixed(1)}% 0 0)` }}>{row}</span></span>;
}
