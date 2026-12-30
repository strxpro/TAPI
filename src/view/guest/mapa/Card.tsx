/** The chosen place: goes with the finger, down to put it away, sideways to the next one, up or a touch to go in. */
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '../../api';
import type { VenuePin } from '../../api/contract';
import { VENUE_KINDS } from '../../config/business';
import { open } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, feel, Line, Text, toneFor, Word, type BlockHandle } from '../../kit';
import { onDraw, rubber, Spring, SPRINGS, useDrag } from '../../motion';
import { router } from '../../shell/app';
import { copy } from './copy';

interface Props {
  pin: VenuePin;
  /** Metres from the real position, `null` when it is not known. */
  distance: number | null;
  now: number;
  onClose(): void;
  onStep: ((by: 1 | -1) => void) | null;
}

const PAST = 90;

export function Card({ pin, distance, now, onClose, onStep }: Props) {
  const t = useT(copy);
  const f = useFormat();
  const beside = glossary[useLocale()].beside;
  const venue = useQuery('venues.get', { venueId: pin.id }).data;
  const el = useRef<HTMLDivElement>(null);
  const block = useRef<BlockHandle>(null);
  const [{ x, y }] = useState(() => ({ x: new Spring(0, SPRINGS.recoil), y: new Spring(230, SPRINGS.tab) }));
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
    const rect = block.current?.rect();
    router.push('guest.venue', { venueId: pin.id }, rect ? { morph: { id: `venue-${pin.id}`, rect } } : {});
  };
  const away = (spring: Spring, to: number, speed: number, then: () => void) => {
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
      if (!cancelled && y.p + vy * 0.16 > PAST) return away(y, 300, vy, onClose);
      if (!cancelled && y.p + vy * 0.1 < -PAST * 0.6) {
        y.tune(SPRINGS.recoil).to(0, vy);
        return enter();
      }
      const by = x.p + vx * 0.16;
      if (!cancelled && onStep && Math.abs(by) > PAST) {
        const side = by > 0 ? 1 : -1;
        return away(x, side * width * 1.1, vx, () => {
          onStep(side > 0 ? -1 : 1);
          x.set(-side * width);
          x.tune(SPRINGS.tab).to(0);
        });
      }
      x.tune(SPRINGS.recoil).to(0, vx);
      y.tune(SPRINGS.recoil).to(0, vy);
    },
  });

  const facts = [f.pick(VENUE_KINDS[pin.kind]), venue ? f.open(venue.open, { now }) : pin.open ? t('open') : t('closed'), distance === null ? '' : `${f.distance(distance)} ${beside.straightLine}`, pin.sponsored ? t('ad') : ''].filter(Boolean);
  return (
    <div ref={el} className="map-card" data-own-drag="" {...drag} style={{ ...drag.style, transform: 'translateY(230px)' }}>
      <Line height={window.innerHeight < 700 ? 122 : 150}>
        <Block ref={block} tone={toneFor(pin.id)} grow={2.7} morph={`venue-${pin.id}`} pad="16px 20px 16px" label={`${pin.name}. ${facts.join('. ')}`} onPress={(press) => router.push('guest.venue', { venueId: pin.id }, press)}>
          <Word valign="middle" style={{ marginBottom: 8 }}>{pin.name}</Word>
          <Text kind="small">{facts.join(' · ')}</Text>
        </Block>
        <Block tone="active" pad="18px 14px" label={t('goTo', { name: pin.name })} onPress={() => void open.maps(pin.lat, pin.lng)}><Word align="middle" valign="middle">{t('go')}</Word></Block>
      </Line>
      <button type="button" className="k-sr" onClick={onClose}>{t('close')}</button>
    </div>
  );
}
