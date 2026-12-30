/**
 * Things that stand on the map as real buttons. React decides what is there; where it is, is
 * written straight into `transform` on every frame of the map.
 */
import { memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { LatLng, Locale } from '../api/contract';
import { cluster, splitZoom, zoomStep, type Group } from './cluster';
import { copy } from './copy';
import { PIN_ATTRIBUTE, type MapEngine } from './engine';
import type { CityMapProps, MapMarker, MapPin, PinState } from './types';

/** Runs on every drawn frame and once right away. */
export type OnFrame = (run: () => void) => () => void;

/** Keeps one element on a point of the ground. */
export function Standing({ engine, onFrame, at, className, children, scale }: {
  engine: MapEngine;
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
        const { x, y } = engine.project({ lat, lng });
        const element = ref.current;
        if (!element) return;
        element.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
        if (scale) {
          const north = engine.project({ lat: lat + 0.001, lng });
          element.style.setProperty('--map-scale', String((y - north.y) / 111.2));
        }
      }),
    [engine, onFrame, lat, lng, scale],
  );
  return createPortal(<div ref={ref} className={`tmap-at ${className}`}>{children}</div>, engine.map.getCanvasContainer());
}

/** Three by three. The last one is a number when there are more. */
const TILES_MAX = 9;

const PlainPin = ({ pin, state, group }: { pin: MapPin; state: PinState; group: readonly MapPin[] }) => {
  if (group.length > 1) {
    // A block built of the places it stands for: how many and which can be seen before it is opened.
    const cells = group.length > TILES_MAX ? group.slice(0, TILES_MAX - 1) : group;
    return (
      <span className="tmap-group" data-side={cells.length > 4 ? 3 : 2}>
        {cells.map((one) => <i key={one.id} data-state={one.state} style={toneOf(one)} />)}
        {cells.length < group.length && <b>{group.length - cells.length}</b>}
      </span>
    );
  }
  if (state.selected) return <span className="tmap-name">{pin.label}</span>;
  return <span className="tmap-pin" data-state={pin.state ?? 'open'}>{pin.offer && <span className="tmap-offer" />}</span>;
};

/** Read by the styles of the pin and of anything drawn by `renderPin`. */
const toneOf = ({ tone }: MapPin): CSSProperties | undefined =>
  tone && ({ '--tone-field': tone.field, '--tone-ink': tone.ink } as CSSProperties);

interface PinsProps extends Pick<CityMapProps, 'pins' | 'selectedId' | 'pinSpace' | 'renderPin' | 'pinAnchor' | 'onPin' | 'onGroup'> {
  engine: MapEngine;
  onFrame: OnFrame;
  locale: Locale;
}

const MARGIN = 160;

export const Pins = memo(function Pins(props: PinsProps) {
  const { engine, onFrame, locale, pins = [], selectedId = null, renderPin, pinAnchor = 'center', onPin, onGroup } = props;
  const space = Math.max(44, props.pinSpace ?? 52);
  const words = copy[locale];
  const [step, setStep] = useState(() => zoomStep(engine.map.getZoom()));
  const groups = useMemo(() => cluster(pins, step, space, selectedId), [pins, step, space, selectedId]);

  // Only what is near the screen exists in the page.
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());
  const shownRef = useRef(shown);
  const elements = useRef(new Map<string, HTMLDivElement>());
  /** Where every pin stood a moment ago (its own place or its group's), to fly from there. */
  const homes = useRef(new Map<string, LatLng>());

  useLayoutEffect(
    () =>
      onFrame(() => {
        setStep(zoomStep(engine.map.getZoom()));
        const { clientWidth: w, clientHeight: h } = engine.map.getCanvas();
        const near = new Set<string>();
        for (const { lead } of groups) {
          const { x, y } = engine.project(lead);
          if (x < -MARGIN || y < -MARGIN || x > w + MARGIN || y > h + MARGIN) continue;
          near.add(lead.id);
          const element = elements.current.get(lead.id);
          if (element) element.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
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

  const open = (group: Group<MapPin>) => {
    if (group.pins.length === 1) return onPin?.(group.lead);
    const max = engine.map.getMaxZoom();
    const split = splitZoom(group.pins, engine.map.getZoom(), space, max);
    if (split === null) return onGroup?.(group.pins);
    void engine.fit(group.pins, { zoom: max, margin: 72 }).then((end) => {
      // Two far apart and one close: fitting all of them may not be enough to part them.
      if (end === 'arrived' && engine.map.getZoom() < split) void engine.flyTo(group.lead, { zoom: split });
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
        const state: PinState = { selected: lead.id === selectedId, count: group.pins.length };
        const single = state.count === 1;
        return (
          <div
            key={lead.id}
            ref={(element) => {
              if (!element) return void elements.current.delete(lead.id);
              elements.current.set(lead.id, element);
              const { x, y } = engine.project(lead);
              element.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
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
              onClick={() => open(group)}
            >
              {renderPin ? renderPin(lead, state) : <PlainPin pin={lead} state={state} group={group.pins} />}
              {single && lead.sponsored && <span className="tmap-ad">{words.ad}</span>}
            </button>
          </div>
        );
      })}
    </>,
    engine.map.getCanvasContainer(),
  );
});

export const Markers = ({ engine, onFrame, markers }: { engine: MapEngine; onFrame: OnFrame; markers: readonly MapMarker[] }) =>
  markers.map((marker) => (
    <Standing key={marker.id} engine={engine} onFrame={onFrame} at={marker} className="tmap-marker">
      <div className="tmap-button" data-anchor={marker.anchor ?? 'center'} {...{ [PIN_ATTRIBUTE]: marker.id }}>{marker.node}</div>
    </Standing>
  ));
