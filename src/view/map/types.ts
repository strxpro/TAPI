import type { CSSProperties, ReactNode, Ref } from 'react';
import type { Fog, LatLng, Locale } from '../api/contract';
import type { IconName } from '../kit/icons';
import type { TownAt } from './cities';
import type { MapColors } from './colors';
import type { LabelFont } from './style';

/** `closest()` of anything with this attribute means the finger was on a pin, not on the map. */
export const PIN_ATTRIBUTE = 'data-map-pin';

export interface City {
  /** The id of the town: some have a map of their own inside the app (minis.ts). */
  id: string;
  center: LatLng;
  zoom: number;
  minZoom: number;
  maxZoom: number;
  /** The map does not leave this box. */
  bounds: { south: number; west: number; north: number; east: number };
  /** About how wide the river is, metres: the light along the middle of it follows. */
  riverM: number;
}

export interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** The pair of colours of a place. Any CSS colour, also `var(--…)`. */
export interface Tone {
  field: string;
  ink: string;
}

export interface MapPin extends LatLng {
  id: string;
  /** The name: written on the pin when it is selected, always read by a screen reader. */
  label: string;
  /** Default: the accent. */
  tone?: Tone;
  /** `open` a full accent coin, `closed` a white one, `visited` a full one with a ring around it. Default `open`. */
  state?: 'open' | 'closed' | 'visited';
  /** The rating, "4,7". */
  text?: string;
  /** Stands on the coin when there is no rating yet. */
  icon?: IconName;
  /** A small dot in the corner. */
  offer?: boolean;
  /** Adds the word „Reklama”; the law and docs/PRODUKT.md want it there always. */
  sponsored?: boolean;
}

/** Milliseconds and curves. Everything that moves here takes them from this one object. */
export interface MapMotion {
  flyMs: number;
  paddingMs: number;
  /** Pins that part or join. */
  pinMs: number;
  revealMs: number;
  routeMs: number;
  colorMs: number;
  /** For the camera and the line. */
  ease: (t: number) => number;
  /** The same curve for CSS. */
  easeCss: string;
}

export interface MapRoute {
  /**
   * `walk` only when a routing service gave these points. `straight` is dashed and its label always
   * says „w linii prostej”.
   */
  kind: 'straight' | 'walk';
  points: readonly LatLng[];
  /** For `walk`: what the service said, e.g. „6 min”. A straight line counts its own distance. `null`: no label, somebody else says it. */
  label?: string | null;
  /** The ribbon. Default: the colours of the map. */
  color?: string;
  /** This much of it, 0–1, is already behind: paler. */
  done?: number;
}

/** Anything else that stands on the map and is never grouped: stops of a plan, a table of friends. */
export interface MapMarker extends LatLng {
  id: string;
  node: ReactNode;
  /** Which point of the node touches the ground. Default: center. */
  anchor?: 'center' | 'bottom';
}

export interface PinState {
  selected: boolean;
  /** More than 1 = a group standing in for that many places. */
  count: number;
  /** Everybody in the group, the one it stands on first. */
  pins: readonly MapPin[];
  /** The zoom, in half steps and rounded down: as it grows there is only more room. */
  zoom: number;
  /**
   * How far the nearest neighbour is, px: sideways as it is, up and down 0.87 of it, because a pin is taller than wide.
   * A pin that needs W px around itself may grow when this is at least W.
   */
  room: number;
}

/**
 * - `loading` the map kept in the app is on the screen (minis.ts), the live one is on its way
 * - `tiles`   the full map
 * - `sketch`  no network or the tile server is down: only the middle of the town kept in the app; the map keeps trying
 * - `none`    the phone has no WebGL 2: the map kept in the app stays, a town without one gets a message
 */
export type MapStatus = 'loading' | 'tiles' | 'sketch' | 'none';

export type Arrival = 'arrived' | 'interrupted';

export interface CameraTarget {
  /** Default: the current zoom, but not farther than street level. */
  zoom?: number;
  ms?: number;
  /** Both or none, degrees: how far it leans and which way of the compass is up. The next flight without them turns north up again. */
  pitch?: number;
  bearing?: number;
}

/** `margin`: room between the points and the edges, px. One number, or each side by itself: the credit line needs more at the bottom. */
export interface FitTarget extends CameraTarget {
  margin?: number | Partial<Padding>;
}

export interface CityMapHandle {
  /** Resolves when the camera stops; `interrupted` when a finger or another flight took over. */
  flyTo(at: LatLng, target?: CameraTarget): Promise<Arrival>;
  /** Shows all the points. `zoom` is the closest it may come. */
  fit(points: readonly LatLng[], target?: FitTarget): Promise<Arrival>;
  /** The ice around a place breaks, from its middle on, with a sound and a kick. Waits for the map; resolves when the last piece is gone. */
  reveal(at: LatLng): Promise<void>;
  center(): LatLng;
  zoom(): number;
  /**
   * The camera in somebody's hand: called for every frame with where it is now, `null` lets it go. Nothing is rendered by
   * React in between and `onMove` comes once, at the end. With `pitch` and `bearing` it stands behind the back of somebody who
   * walks; let go, it stays like that until the next flight.
   */
  look(view: (LatLng & { zoom: number; pitch?: number; bearing?: number }) | null): void;
  /** Where a point stands, px from the corner of the map, and how big things look there (1 in the middle); `null` while there is no map. */
  point(at: LatLng): { x: number; y: number; scale: number } | null;
  /** The ground under a pixel of the map. */
  ground(at: { x: number; y: number }): LatLng | null;
  /** Runs with every picture of the map, and once at once: for whatever is drawn over it. Returns the way out. */
  onFrame(run: () => void): () => void;
  /** How soft the map kept in the app is, 0 to 1 (`soft` below): for every frame of a map that comes forward. */
  soften(soft: number): void;
}

export interface CityMapProps {
  ref?: Ref<CityMapHandle>;
  /** Which town, as `useTown()` gives it. Default: Kraków. Another one = another map. */
  town?: TownAt;
  /** The same said in full. */
  city?: City;
  /**
   * `false`: only the map kept in the app, drawn on an ordinary canvas. It costs almost nothing, goes to pins and follows fingers like
   * the live one, but ends where its town ends. Turned to `true`, the live map wakes up behind it and takes its place. Default `true`.
   */
  live?: boolean;
  /** Fingers touch the pins but do not move the map: it belongs to what it lies in (Piece.tsx). */
  fixed?: boolean;
  /** It begins soft, as a background: `map.soften(0)` brings it out, without a filter and without painting anything on the way. */
  soft?: boolean;
  /** Where to start, when not in the middle of the city. Read once. */
  start?: LatLng & { zoom?: number };
  /** Default: the guest's world in the current `theme`. */
  colors?: MapColors;
  /** Default `light`. Chooses the colours of the canvas and of the pins. */
  theme?: 'light' | 'dark';
  /** Default: TAPI Sans, bold. */
  labelFont?: LabelFont;
  motion?: Partial<MapMotion>;
  /** Default: what the system says. */
  reducedMotion?: boolean;
  locale?: Locale;
  /** `low`: fewer pixels, flat houses, less of a lean. Default: `high`, and a phone that drops frames falls to `low` by itself and remembers it. */
  quality?: 'high' | 'low';
  /** 0 a plan seen from above, 1 a model of the town that leans back, with houses as blocks. Another number: the camera goes there. Default 0. */
  lean?: 0 | 1;
  className?: string;
  style?: CSSProperties;

  pins?: readonly MapPin[];
  selectedId?: string | null;
  /** The smallest distance between two pins, px. Not less than a finger: 44. Default 50. */
  pinSpace?: number;
  /** The look of a pin or of a group. Its point on the ground is `pinAnchor`. */
  renderPin?: (pin: MapPin, state: PinState) => ReactNode;
  /** Default `bottom`: a pin has a point, and it touches the ground. */
  pinAnchor?: 'center' | 'bottom';
  onPin?: (pin: MapPin, state: PinState) => void;
  /** A group that never parts, e.g. ten places in one building: show a list. Others fly apart by themselves. */
  onGroup?: (pins: MapPin[]) => void;
  markers?: readonly MapMarker[];
  /** Lies on the ground, under the pins: a circle of minutes, something drawn on a canvas. */
  under?: ReactNode;

  /** `accuracyM` draws the honest circle around the dot. */
  user?: (LatLng & { accuracyM?: number }) | null;
  /** What stands there instead of the blue dot; its middle is the place. Always over the pins. */
  userNode?: ReactNode;
  route?: MapRoute | null;

  /** What the guest has found; everything else lies under ice. `undefined` = no ice at all, `null` = a guest without visits. */
  fog?: Pick<Fog, 'cells' | 'places'> | null;
  /** 0–1. Default: `VEIL`, thin ice. */
  fogOpacity?: number;
  /** Where the guest has walked (`useTrail`): steps on the map and no ice along them. Only with `fog`. When it grows by a step, the ice cracks there. */
  trail?: readonly (readonly LatLng[])[];
  /** Stays covered although the data already has it, until `reveal()` is called for it. */
  hold?: LatLng | null;

  /** Room taken by bars and sheets. The middle of the map moves to the middle of what is left. */
  padding?: Partial<Padding>;

  onTap?: (at: LatLng) => void;
  onLongPress?: (at: LatLng) => void;
  /** After every movement, not during. */
  onMove?: (view: { center: LatLng; zoom: number; byHand: boolean }) => void;
  onStatus?: (status: MapStatus) => void;
  /** The map can move and reveal. The moment to start `flyTo` and `reveal` of a fresh visit. */
  onReady?: (map: CityMapHandle) => void;
  /** Links of the credit line. Default: a new tab. */
  onLink?: (url: string) => void;

  /** The owner sets the door of the venue: the pin stays in the middle, the map moves under it. */
  picker?: {
    onPick: (at: LatLng) => void;
    /** Default: a plain drop. `lifted` while the map moves. */
    render?: (lifted: boolean) => ReactNode;
  } | null;

  /** Stops and gives the graphics memory back, e.g. under a full screen. Off screen it does so by itself. */
  paused?: boolean;

  /** Another address with the same schema, for tests. */
  tilesUrl?: string;
}
