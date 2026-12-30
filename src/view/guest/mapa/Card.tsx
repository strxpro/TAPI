/** The chosen place: goes with the finger, down to put it away, sideways to the next one, up or a touch to go in. */
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '../../api';
import type { VenueCard, VenuePin } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, feel, Icon, KIND_ICON, Photo, toneFor, type BlockHandle, type Press } from '../../kit';
import { NoPhoto } from '../../kit/Drawing';
import { onDraw, rubber, Spring, SPRINGS, useDrag } from '../../motion';
import { router, sheets } from '../../shell/app';
import { rememberVenues } from '../miasto/known';
import { copy } from './copy';

interface Props {
  pin: VenuePin;
  /** What the list already knows; the whole venue comes a moment later. */
  card: VenueCard | null;
  /** Metres from the real position, `null` when it is not known. */
  distance: number | null;
  now: number;
  onClose(): void;
  onStep: ((by: 1 | -1) => void) | null;
}

const PAST = 90;
/** It waits this far under the edge. */
const FROM = 320;

export function Card({ pin, card, distance, now, onClose, onStep }: Props) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const venue = useQuery('venues.get', { venueId: pin.id }).data;
  const el = useRef<HTMLDivElement>(null);
  const block = useRef<BlockHandle>(null);
  const [{ x, y }] = useState(() => ({ x: new Spring(0, SPRINGS.recoil), y: new Spring(FROM, SPRINGS.tab) }));
  const held = useRef({ x: 0, y: 0, far: false });

  useEffect(() => {
    const off = onDraw(() => {
      if (el.current) el.current.style.transform = x.p || y.p ? `translate(${x.p.toFixed(1)}px,${y.p.toFixed(1)}px)` : '';
    });
    y.to(0);
    return () => {
      off();
      x.stop();
      y.stop();
    };
  }, [x, y]);

  const enter = () => {
    if (card) rememberVenues([card]);
    const rect = block.current?.rect();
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
          onStep(side > 0 ? -1 : 1);
          x.set(-side * width);
          x.tune(SPRINGS.tab).to(0);
        });
      }
      x.tune(SPRINGS.recoil).to(0, vx);
      y.tune(SPRINGS.recoil).to(0, vy);
    },
  });

  const known = venue ?? card;
  const opening = known ? f.open(known.open, { now }) : t(pin.open ? 'open' : 'closed');
  const away = distance === null ? '' : `${f.distance(distance)} ${w.beside.straightLine}`;
  const kind = w.venueKinds[pin.kind];
  const facts = [kind, opening, away, pin.visited ? t('visited') : '', pin.sponsored ? t('ad') : ''].filter(Boolean);
  const cover = known?.cover ?? null;
  const photos = [cover, ...(venue?.photos ?? []).filter((photo) => photo.id !== cover?.id)].filter((photo) => photo !== null).slice(0, 3);
  const inside = (press: Press) => {
    if (known) rememberVenues([known]);
    router.push('guest.venue', { venueId: pin.id }, press);
  };
  return (
    <div ref={el} className="map-card" data-own-drag="" {...drag} style={{ ...drag.style, transform: `translateY(${FROM}px)` }}>
      <Block ref={block} pad={0} radius={22} morph={`venue-${pin.id}`} label={`${pin.name}. ${facts.join('. ')}`} onPress={inside}>
        <div className="map-shots" data-tone={toneFor(pin.id)}>
          {photos.length ? photos.map((photo) => <Photo key={photo.id} photo={photo} />) : <NoPhoto icon={KIND_ICON[pin.kind]} />}
        </div>
        <div className="map-about">
          <p><span className="k-tag">{kind}</span>{pin.sponsored ? <span className="k-tag">{t('ad')}</span> : null}{away ? <small>{away}</small> : null}</p>
          <h2 className="k-word" data-share="name">{pin.name}</h2>
          <p>
            {known?.rating ? <b>{known.rating.average.toLocaleString(f.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} <Icon name="star" size={12} filled weight={1} /><small>({f.number(known.rating.count, 0)})</small></b> : null}
            <span className="k-open" data-now={pin.open || undefined}>{opening}</span>
          </p>
        </div>
      </Block>
      <div className="map-do">
        <button type="button" data-press="" aria-label={t('goTo', { name: pin.name })} onClick={() => (feel('dotyk'), sheets.open('way', { lat: pin.lat, lng: pin.lng, name: pin.name, distanceM: distance }))}><Icon name="near" size={16} weight={2.1} />{t('navigate')}</button>
        <button type="button" data-press="" onClick={() => (feel('dotyk'), enter())}>{t('see')}<Icon name="next" size={15} weight={2.3} /></button>
      </div>
      <button type="button" className="k-sr" onClick={onClose}>{t('close')}</button>
    </div>
  );
}
