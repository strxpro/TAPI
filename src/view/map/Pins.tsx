/**
 * Things that stand on the map as real buttons. React decides what is there; where it is, is
 * written straight into `transform` on every frame of the map.
 */
import { memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { move } from '../motion/lift';
import type { LatLng, Locale } from '../api/contract';
import { Icon } from '../kit/icons';
import { PinShape } from '../kit/okno/shape';
import { cluster, roomAround, splitZoom, zoomStep, type Group } from './cluster';
import { copy } from './copy';
import type { Ground } from './ground';
import { PIN_ATTRIBUTE, type CityMapProps, type MapMarker, type MapPin, type PinState } from './types';

/** Runs on every drawn frame and once right away. */
export type OnFrame = (run: () => void) => () => void;

/** Far ones are a little smaller, near ones a little bigger: less than the houses are, or the far ones could not be read. */
const stand = ({ x, y, scale }: { x: number; y: number; scale: number }): string => {
  const size = Math.min(1.16, Math.max(0.74, 1 + (scale - 1) * 0.75));
  return `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)${Math.abs(size - 1) < 0.004 ? '' : ` scale(${size.toFixed(3)})`}`;
};

/** Keeps one element on a point of the ground. */
export function Standing({ engine, room, onFrame, at, className, children, scale }: {
  engine: Ground;
  /** The element all of them live in; it moves with the ground. */
  room: HTMLElement;
  onFrame: OnFrame;
  at: LatLng;
  className: string;
  children: ReactNode;
  /** Sets `--map-scale`: pixels per metre. */
  scale?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { lat, lng } = at;
  useLayoutEffect(
    () =>
      onFrame(() => {
        const at = engine.project({ lat, lng });
        const element = ref.current;
        if (!element) return;
        move(element, stand(at));
        if (scale) {
          const north = engine.project({ lat: lat + 0.001, lng });
          element.style.setProperty('--map-scale', String((at.y - north.y) / 111.2));
        }
      }),
    [engine, onFrame, lat, lng, scale],
  );
  return createPortal(<div ref={ref} className={`tmap-at ${className}`}>{children}</div>, room);
}

/** The pin of the logo with a number, an icon or nothing in it. Screens with photographs draw their own (`renderPin`). */
const PlainPin = ({ pin, state }: { pin: MapPin; state: PinState }) => {
  if (state.selected && state.count === 1 && !pin.text && !pin.icon) return <span className="tmap-name">{pin.label}</span>;
  return (
    <span className="tmap-pin" data-state={state.count > 1 ? 'open' : (pin.state ?? 'open')} data-chosen={state.selected || undefined}>
      <PinShape size={44} rim={3} className="tmap-pin-edge" />
      <PinShape size={39} className="tmap-pin-field" />
      <b>{state.count > 1 ? state.count : (pin.text ?? (pin.icon ? <Icon name={pin.icon} size={17} weight={2.1} /> : null))}</b>
      {pin.offer && state.count === 1 && <i className="tmap-offer"><Icon name="tag" size={10} weight={2.4} /></i>}
    </span>
  );
};

/** Read by the styles of the pin and of anything drawn by `renderPin`. */
const toneOf = ({ tone }: MapPin): CSSProperties | undefined =>
  tone && ({ '--tone-field': tone.field, '--tone-ink': tone.ink } as CSSProperties);

interface PinsProps extends Pick<CityMapProps, 'pins' | 'selectedId' | 'pinSpace' | 'renderPin' | 'pinAnchor' | 'onPin' | 'onGroup'> {
  engine: Ground;
  /** The element all of them live in; it moves with the ground. */
  room: HTMLElement;
  onFrame: OnFrame;
  locale: Locale;
}

const MARGIN = 160;

export const Pins = memo(function Pins(props: PinsProps) {
  const { engine, room: place, onFrame, locale, pins = [], selectedId = null, renderPin, pinAnchor = 'bottom', onPin, onGroup } = props;
  const space = Math.max(44, props.pinSpace ?? 50);
  const words = copy[locale];
  const [step, setStep] = useState(() => zoomStep(engine.zoom()));
  const groups = useMemo(() => cluster(pins, step, space, selectedId), [pins, step, space, selectedId]);
  const room = useMemo(() => roomAround(groups, step, selectedId), [groups, step, selectedId]);

  // Only what is near the screen exists in the page.
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());
  const shownRef = useRef(shown);
  const elements = useRef(new Map<string, HTMLDivElement>());
  /** Where every pin stood a moment ago (its own place or its group's), to fly from there. */
  const homes = useRef(new Map<string, LatLng>());

  useLayoutEffect(
    () =>
      onFrame(() => {
        setStep(zoomStep(engine.zoom()));
        const { width: w, height: h } = engine.size();
        const near = new Set<string>();
        for (const { lead } of groups) {
          const at = engine.project(lead);
          if (at.x < -MARGIN || at.y < -MARGIN || at.x > w + MARGIN || at.y > h + MARGIN) continue;
          near.add(lead.id);
          const element = elements.current.get(lead.id);
          move(element, stand(at));
        }
        const same = near.size === shownRef.current.size && [...near].every((id) => shownRef.current.has(id));
        if (!same) {
          shownRef.current = near;
          setShown(near);
        }
      }),
    [engine, onFrame, groups],
  );

  // A group that parts sends its pins out from where it stood; new pins just appear.
  useLayoutEffect(() => {
    const before = homes.current;
    const after = new Map<string, LatLng>();
    for (const { lead, pins: inside } of groups) for (const pin of inside) after.set(pin.id, lead);
    homes.current = after;
    if (!before.size || engine.reducedMotion) return;
    const { pinMs: duration, easeCss: easing } = engine.motion;
    for (const { lead } of groups) {
      const from = before.get(lead.id);
      const inner = elements.current.get(lead.id)?.firstElementChild;
      if (!inner || (from && from.lat === lead.lat && from.lng === lead.lng)) continue;
      const a = engine.project(from ?? lead);
      const b = engine.project(lead);
      inner.animate(
        [{ translate: `${a.x - b.x}px ${a.y - b.y}px`, scale: '0.5', opacity: from ? 1 : 0 }, { translate: '0 0', scale: '1', opacity: 1 }],
        { duration, easing },
      );
    }
  }, [engine, groups]);

  const open = (group: Group<MapPin>, state: PinState) => {
    if (group.pins.length === 1) return onPin?.(group.lead, state);
    const max = engine.maxZoom;
    const split = splitZoom(group.pins, engine.zoom(), space, max);
    if (split === null) return onGroup?.(group.pins);
    void engine.fit(group.pins, { zoom: max, margin: 72 }).then((end) => {
      // Two far apart and one close: fitting all of them may not be enough to part them.
      if (end === 'arrived' && engine.zoom() < split) void engine.flyTo(group.lead, { zoom: split });
    });
  };

  const label = ({ lead, pins: inside }: Group<MapPin>) =>
    inside.length > 1
      ? words.group(inside.length)
      : [lead.label, lead.state && words[lead.state], lead.offer && words.offer, lead.sponsored && words.ad]
          .filter(Boolean)
          .join(', ');

  return createPortal(
    <>
      {groups.filter(({ lead }) => shown.has(lead.id)).map((group) => {
        const { lead } = group;
        const state: PinState = { selected: lead.id === selectedId, count: group.pins.length, pins: group.pins, zoom: step, room: room.get(lead.id) ?? 0 };
        const single = state.count === 1;
        return (
          <div
            key={lead.id}
            ref={(element) => {
              if (!element) return void elements.current.delete(lead.id);
              elements.current.set(lead.id, element);
              move(element, stand(engine.project(lead)));
            }}
            className="tmap-at"
            data-selected={state.selected || undefined}
            data-group={!single || undefined}
          >
            <button
              type="button"
              className="tmap-button"
              {...{ [PIN_ATTRIBUTE]: lead.id }}
              data-anchor={pinAnchor}
              style={toneOf(lead)}
              data-selected={state.selected || undefined}
              aria-label={label(group)}
              aria-pressed={single ? state.selected : undefined}
              onClick={() => open(group, state)}
            >
              {renderPin ? renderPin(lead, state) : <PlainPin pin={lead} state={state} />}
              {single && lead.sponsored && <span className="tmap-ad">{words.ad}</span>}
            </button>
          </div>
        );
      })}
    </>,
    place,
  );
});

export const Markers = ({ engine, room, onFrame, markers }: { engine: Ground; room: HTMLElement; onFrame: OnFrame; markers: readonly MapMarker[] }) =>
  markers.map((marker) => (
    <Standing key={marker.id} engine={engine} room={room} onFrame={onFrame} at={marker} className="tmap-marker">
      <div className="tmap-button" data-anchor={marker.anchor ?? 'center'} {...{ [PIN_ATTRIBUTE]: marker.id }}>{marker.node}</div>
    </Standing>
  ));
