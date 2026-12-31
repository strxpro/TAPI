/** The place in the middle of the deck: its colour from edge to edge, its sign and name, the photograph in a frame and what one does with it. */
import { useEffect, useRef, useState } from 'react';
import { data, minutesOnFoot, useMutation, useNearAlert, useQuery } from '../../api';
import type { EventCard, VenuePin } from '../../api/contract';
import { NEARBY } from '../../config/business';
import { location, open } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { feel, Icon, Nazwa, Okno, pressOf, say, ZnakLokalu, zoom } from '../../kit';
import { router, sheets } from '../../shell/app';
import { barwa } from '../../theme';
import { openEvent, rememberVenues } from '../miasto/known';
import { copy } from './copy';
import { isShut, stars } from './places';

interface Props {
  pin: VenuePin;
  /** Metres from the real position, `null` when it is not known. */
  distance: number | null;
  /** In the middle of the deck: only this one asks the server for more. */
  middle: boolean;
  /** A low phone: a smaller picture, the same buttons. */
  small: boolean;
  width: number;
}
/** The frame of the photograph, px. */
const FRAME = { tall: 112, small: 66 } as const;

/** In two lines a very long name would be too small to read. */
const linesOf = (name: string): number => (name.length > 40 ? 3 : 2);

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

/** The whole card is the way in. The buttons lie on it. */
export function Card({ pin, distance, middle, small, width }: Props) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const venue = useQuery('venues.get', { venueId: pin.id }, { enabled: middle }).data;
  const el = useRef<HTMLDivElement>(null);
  const opening = venue ? f.open(venue.open, { now: data.serverNow() }) : f.state(pin);
  const kind = w.venueKinds[pin.kind];
  const minutes = distance === null ? null : minutesOnFoot(distance);
  const far = distance === null ? null : minutes !== null && minutes <= 40 ? `${f.duration(minutes)}${small ? '' : ` · ${f.distance(distance)}`}` : f.distance(distance);
  const average = venue?.rating?.average ?? pin.rating ?? null;
  const score = average === null ? null : stars(average, f.locale);
  const facts = [kind, opening, distance === null ? '' : t('leftLine', { distance: f.distance(distance) }), score && venue?.rating ? `${score}, ${t('opinions', { count: venue.rating.count })}` : score, pin.visited ? t('visited') : '', pin.sponsored ? t('ad') : '', pin.sample ? t('example') : ''].filter(Boolean);
  const frame = small ? FRAME.small : FRAME.tall;
  const enter = (event: React.MouseEvent) => {
    if (venue) rememberVenues([venue]);
    if (el.current) router.push('guest.venue', { venueId: pin.id }, pressOf(event, el.current, `venue-${pin.id}`));
  };
  return (
    <div ref={el} className="tuz" data-small={small || undefined} data-morph={middle ? `venue-${pin.id}` : undefined} data-closed={isShut(pin) || undefined} {...barwa(pin)}>
      <button type="button" className="tuz-in" data-press="" aria-label={`${pin.name}. ${facts.join('. ')}`} onPointerDown={() => feel('ugiecie')} onClick={enter}>
        <span className="tuz-say">
          <span className="tuz-who"><ZnakLokalu venue={pin} size={small ? 34 : 38} /><small>{kind}{pin.sponsored ? <i>{t('ad')}</i> : null}{pin.sample ? <i data-mine="">{t('example')}</i> : null}</small></span>
          <span data-share="name"><Nazwa as="span" max={small ? 25 : 31} lines={linesOf(pin.name)} width={width - frame - 44} height={(small ? 44 : 41) * zoom()}>{pin.name}</Nazwa></span>
          <small className="tuz-note">{far ? <b>{far}</b> : null}<span>{opening}</span>{score && !small ? <span className="tuz-rate"><Icon name="star" size={13} filled weight={1} />{score}</span> : null}</small>
        </span>
        <span className="tuz-win" data-share="photo"><Okno size={frame} photo={pin.cover ?? null} kind={pin.kind} hue={pin} /></span>
      </button>
      <Acts pin={pin} distance={distance} onEnter={enter} />
    </div>
  );
}

function Acts({ pin, distance, onEnter }: { pin: VenuePin; distance: number | null; onEnter(event: React.MouseEvent): void }) {
  const t = useT(copy);
  const keep = useKeep(pin);
  const bell = useBell(pin);
  return (
    <div className="tuz-do">
      <button type="button" className="tuz-go" data-press="" onClick={(event) => (feel('rosnie'), onEnter(event))}>{t('enter')}<Icon name="next" size={17} weight={2.8} /></button>
      <button type="button" data-press="" aria-label={t('goTo', { name: pin.name })} onClick={() => (feel('dotyk'), sheets.open('way', { lat: pin.lat, lng: pin.lng, name: pin.name, distanceM: distance }))}><Icon name="route" size={19} weight={2.2} />{t('route')}</button>
      <button type="button" data-press="" data-round="" aria-pressed={bell.on} data-busy={bell.busy || undefined} aria-label={t(bell.on ? 'nearStop' : 'nearStart', { name: pin.name })} onClick={bell.toggle}><Icon name="bell" size={20} weight={2.1} filled={bell.on} /></button>
      <button type="button" data-press="" data-round="" aria-pressed={keep.on} aria-label={t(keep.on ? 'unsaveNamed' : 'saveNamed', { name: pin.name })} onClick={keep.toggle}><Icon name="bookmark" size={20} weight={2.1} filled={keep.on} /></button>
    </div>
  );
}

/** Something that happens, in the same place and shape. */
export function EventOn({ event: one, middle, small, width }: { event: EventCard; middle: boolean; small: boolean; width: number }) {
  const t = useT(copy);
  const f = useFormat();
  const el = useRef<HTMLDivElement>(null);
  const frame = small ? FRAME.small : FRAME.tall;
  const enter = (event: React.MouseEvent) => el.current && openEvent(one)(pressOf(event, el.current, `event-${one.id}`));
  const zone = one.timezone ? { timeZone: one.timezone } : {};
  return (
    <div ref={el} className="tuz" data-small={small || undefined} data-morph={middle ? `event-${one.id}` : undefined} {...barwa(one.venue ?? 'culture')}>
      <button type="button" className="tuz-in" data-press="" onPointerDown={() => feel('ugiecie')} onClick={enter}>
        <span className="tuz-say">
          <span className="tuz-who">{one.venue ? <ZnakLokalu venue={one.venue} size={small ? 34 : 42} /> : <i className="tuz-day"><Icon name="calendar" size={22} weight={2.1} /></i>}<small>{one.place.name}</small></span>
          <span data-share="name"><Nazwa as="span" max={small ? 24 : 29} lines={linesOf(f.pick(one.title))} width={width - frame - 44} height={(small ? 44 : 58) * zoom()}>{f.pick(one.title)}</Nazwa></span>
          <small className="tuz-note"><b>{f.moment(one.startsAt, zone)}</b></small>
        </span>
        <span className="tuz-win" data-share="photo"><Okno size={frame} photo={one.cover} kind="culture" /></span>
      </button>
      {small ? null : (
        <div className="tuz-do">
          <button type="button" className="tuz-go" data-press="" onClick={(event) => (feel('rosnie'), enter(event))}>{t('see')}<Icon name="next" size={17} weight={2.8} /></button>
          <button type="button" data-press="" aria-label={t('goTo', { name: one.place.name })} onClick={() => (feel('dotyk'), sheets.open('way', { lat: one.place.lat, lng: one.place.lng, name: one.place.name, distanceM: null }))}><Icon name="route" size={19} weight={2.2} />{t('route')}</button>
        </div>
      )}
    </div>
  );
}
