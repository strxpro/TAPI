/** Everything that talks to MapLibre. React stays outside, so a render never touches the camera. */
import { addProtocol, Map as MapLibre, setWorkerCount, setWorkerUrl, type EaseToOptions, type LngLatLike, type MapMouseEvent } from 'maplibre-gl';
import workerSource from 'worker:maplibre-gl/dist/maplibre-gl-worker.mjs';
import type { LatLng } from '../api/contract';
import type { MapColors } from './colors';
import { hueFrom, paintHouses } from './houses';
import { platesAround, type Ice } from './ice';
import { IceLayer } from './iceLayer';
import { partOfLine } from './geo';
import type { CameraAt, Ground } from './ground';
import { miniOf } from './minis';
import { townPortions, type TownFeature } from './offline';
import { paneImage } from './panes';
import { blockLayers, buildStyle, HOUSES, ICE_BELOW, layers, lightOf, paneLayers, paneOf, PANES, ROUTE, TILES, TOWN, TRAIL, townLayers, type LabelFont } from './style';
import { fitView, groundOn, MOST, pitchAt, type Seen, type Stance } from './tilt';
import { PIN_ATTRIBUTE, type Arrival, type CameraTarget, type City, type FitTarget, type MapMotion, type MapRoute, type MapStatus, type Padding } from './types';

/** A tile comes through here on its way to the map: `tapi://<where the town is>/<its address without https://>`. */
const OWN = 'tapi';
addProtocol(OWN, async ({ url }, { signal }) => {
  const [, lat, lng, address] = /^tapi:\/\/(-?[\d.]+),(-?[\d.]+)\/(.+)$/.exec(url) ?? [];
  const [, z, x, y] = /\/(\d+)\/(\d+)\/(\d+)(?:\.\w+)?(?:\?.*)?$/.exec(address ?? '') ?? [];
  const answer = await fetch(`https://${address}`, { signal });
  if (!answer.ok) throw Object.assign(new Error(answer.statusText), { status: answer.status, url });
  const data = new Uint8Array(await answer.arrayBuffer());
  const painted = data.length && y ? paintHouses(data, { z: Number(z), x: Number(x), y: Number(y) }, hueFrom({ lat: Number(lat), lng: Number(lng) })) : data;
  return { data: painted.slice().buffer, cacheControl: answer.headers.get('Cache-Control'), expires: answer.headers.get('Expires') };
});

interface TileId {
  z: number;
  x: number;
  y: number;
}
const keyOf = ({ z, x, y }: TileId): string => `${z}/${x}/${y}`;
/** The tile an event is about; `null` when it is about the source itself. */
function tileOf(event: object): TileId | null {
  const { tile } = event as { tile?: { tileID?: { canonical?: TileId } } };
  const id = tile?.tileID?.canonical;
  return id ? { z: id.z, x: id.x, y: id.y } : null;
}

let workerReady = false;
/** The worker lies in the document as text, so nothing is fetched. MapLibre revokes nothing it did not make. */
function prepareWorker(): void {
  if (workerReady) return;
  workerReady = true;
  setWorkerUrl(URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' })));
  // Two are enough for one city; every worker holds its own copy of the code in memory.
  setWorkerCount(Math.min(2, Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2))));
}

const toLngLat = ({ lat, lng }: LatLng): LngLatLike => [lng, lat];
const fromLngLat = ({ lat, lng }: { lat: number; lng: number }): LatLng => ({ lat, lng });

const RETRY_MS = [4_000, 8_000, 15_000, 30_000, 60_000];
/** The tiles usually come sooner than this. After that the town kept in the app stands in for them. */
const TOWN_AFTER_MS = 2500;
const LONG_PRESS_MS = 480;
const LONG_PRESS_SLOP = 9;

export interface EngineOptions {
  container: HTMLElement;
  city: City;
  start?: LatLng & { zoom?: number };
  colors: MapColors;
  font: LabelFont;
  motion: MapMotion;
  reducedMotion: boolean;
  quality: 'high' | 'low';
  padding: Padding;
  tilesUrl: string;
  label: string;
  /** `null` = nothing is covered. */
  ice: Ice | null;
  /** 0 a plan, 1 a model. */
  lean: number;
  /** Houses as blocks. */
  blocks: boolean;
}

export interface EngineEvents {
  /** The phone cannot keep up with what is drawn. */
  slow: () => void;
  frame: () => void;
  /** Everything the screen should show is drawn: the map may come out. Again after every `look` before that. */
  complete: () => void;
  status: (status: MapStatus) => void;
  tap: (at: LatLng) => void;
  longPress: (at: LatLng) => void;
  moveStart: () => void;
  move: (view: { center: LatLng; zoom: number; byHand: boolean }) => void;
  /** The ice breaks: around a place, or a little of it under the steps of the guest. */
  crack: (what: 'place' | 'step') => void;
}

/** More new plates than this at once are not a step but news from the server: they are simply open. */
const STEP_PLATES = 24;
/** From a plan to a model and back, ms. */
const LEAN_MS = 760;
/**
 * Pictures of a moving map are judged, over a few movements if they are short: so many, or fewer when they already took so long.
 * The first ones, when tiles come, are not. A longer gap is a pause between two movements.
 */
const JUDGED = { skip: 10, frames: 60, few: 14, tookMs: 1600, slowMs: 34, pauseMs: 400 } as const;

export class MapEngine implements Ground {
  readonly map: MapLibre;
  readonly surface: HTMLElement;
  readonly maxZoom: number;
  motion: MapMotion;
  reducedMotion: boolean;

  private readonly on: EngineEvents;
  private readonly city: City;
  private readonly tilesUrl: string;
  private readonly sheet: IceLayer;
  private readonly cleanup: (() => void)[] = [];

  private colors: MapColors;
  private font: LabelFont;
  private ice: Ice | null;

  private status: MapStatus = 'loading';
  private failed = false;
  /** Addresses that gave no answer. They are asked again one by one: a plain refresh waits forever for them. */
  private readonly missing = new Map<string, TileId>();
  private tries = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private wasHeld = false;
  private flights = 0;
  /** Where the free room ends up. A flight or a hand can cut the way there short, so whoever comes next takes the rest of it along. */
  private pads: Padding;

  private lean: number;
  private leaning: { from: number; to: number; start: number } | null = null;
  private leanFrame = 0;
  /** Somebody walks with the camera behind the back, or it is on its way there. */
  private free: Stance | null = null;
  private blocks: boolean;
  private judged: number[] = [];
  private lastFrame = 0;
  private judgedAt = '';
  private room = { width: 0, height: 0 };

  private route: MapRoute | null = null;
  private drawnShare = 1;
  private routeFrame = 0;
  private ready = false;
  private townTimer: ReturnType<typeof setTimeout> | undefined;
  private town: 'none' | 'coming' | 'drawn' = 'none';
  private gone = false;

  constructor(options: EngineOptions, on: EngineEvents) {
    prepareWorker();
    this.on = on;
    this.city = options.city;
    this.colors = options.colors;
    this.font = options.font;
    this.motion = options.motion;
    this.reducedMotion = options.reducedMotion;
    this.tilesUrl = options.tilesUrl;
    this.ice = options.ice;
    this.lean = options.lean;
    this.blocks = options.blocks;
    const { city, start, quality } = options;

    this.map = new MapLibre({
      container: options.container,
      style: buildStyle({
        colors: options.colors, font: options.font, riverM: city.riverM, tilesUrl: options.tilesUrl, fadeMs: options.motion.colorMs, blocks: options.blocks,
      }),
      center: toLngLat(start ?? city.center),
      zoom: start?.zoom ?? city.zoom,
      minZoom: city.minZoom,
      maxZoom: city.maxZoom,
      maxBounds: [[city.bounds.west, city.bounds.south], [city.bounds.east, city.bounds.north]],
      // North is always up under a finger and how far it leans follows from how close it is: nothing to get lost in.
      dragRotate: false, pitchWithRotate: false, touchPitch: false, maxPitch: MOST,
      pitch: options.lean * pitchAt(start?.zoom ?? city.zoom), bearing: 0,
      transformRequest: (url, type) => ({ url: type === 'Tile' ? url.replace(/^https:\/\//, `${OWN}://${city.center.lat},${city.center.lng}/`) : url }),
      transformCameraUpdate: ({ zoom }) => (this.free ? {} : { pitch: this.lean * pitchAt(zoom), bearing: 0 }),
      attributionControl: false, maplibreLogo: false,
      renderWorldCopies: false,
      fadeDuration: 180,
      // A third pixel per point is invisible on a map and costs more than everything else here.
      pixelRatio: Math.min(window.devicePixelRatio || 1, quality === 'low' ? 1.25 : 2),
      maxTileCacheSize: quality === 'low' ? 24 : 60,
      validateStyle: false,
      clickTolerance: 6,
      reduceMotion: options.reducedMotion,
      locale: { 'Map.Title': options.label },
    });
    this.surface = this.map.getCanvasContainer();
    this.maxZoom = city.maxZoom;
    this.map.touchZoomRotate.disableRotation();
    this.map.keyboard.disableRotation();
    this.pads = options.padding;
    this.map.setPadding(options.padding);

    this.sheet = new IceLayer(city.center, this.icePaint());
    if (options.ice) this.sheet.setOpen(options.ice.open);
    this.listen();
  }

  /* ───────────────────────────────────────────────────────── life ── */

  private listen(): void {
    const { map } = this;
    // Also runs after the system took the graphics memory away and gave it back.
    map.on('style.load', () => {
      this.ready = true;
      this.town = 'none';
      this.dressWindows();
      if (this.ice && !map.getLayer(this.sheet.id)) map.addLayer(this.sheet, ICE_BELOW);
      this.drawTrail();
      this.chooseTown();
      this.drawRoute(1);
    });
    map.on('render', () => {
      this.judge();
      this.on.frame();
    });
    map.on('resize', () => {
      this.room = { width: 0, height: 0 };
      this.on.frame();
    });
    map.on('idle', () => this.checkComplete());
    map.on('error', (event) => {
      // Having a listener keeps MapLibre from shouting in the console. Only the tiles can fail here.
      if ('sourceId' in event && event.sourceId !== TILES) return;
      this.tilesFailed(tileOf(event));
    });
    map.on('sourcedata', (event) => {
      if (event.sourceId === TILES && 'tile' in event && event.tile) this.tilesCame(tileOf(event));
    });
    // Asked on the way down: by the time the map hears of the click, the pin may have been drawn anew and stand nowhere.
    let onPin = false;
    this.surface.addEventListener('click', ({ target }) => (onPin = target instanceof Element && target.closest(`[${PIN_ATTRIBUTE}]`) !== null), { capture: true });
    map.on('click', (event: MapMouseEvent) => {
      if (!this.wasHeld && !onPin) this.on.tap(fromLngLat(event.lngLat));
    });
    map.on('movestart', () => this.led || this.on.moveStart());
    map.on('moveend', (event) => {
      if (this.led) return;
      this.on.move({ center: this.center(), zoom: map.getZoom(), byHand: Boolean((event as { originalEvent?: Event }).originalEvent) });
    });
    this.listenLongPress();

    const online = () => this.retry();
    const visible = () => document.visibilityState === 'visible' && this.failed && this.retry();
    window.addEventListener('online', online);
    document.addEventListener('visibilitychange', visible);
    this.cleanup.push(() => {
      window.removeEventListener('online', online);
      document.removeEventListener('visibilitychange', visible);
    });
  }

  private listenLongPress(): void {
    const surface = this.map.getCanvasContainer();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let from = { x: 0, y: 0 };
    let fingers = 0;
    const stop = () => clearTimeout(timer);
    const down = (event: PointerEvent) => {
      fingers += 1;
      stop();
      this.wasHeld = false;
      const onPin = event.target instanceof Element && event.target.closest(`[${PIN_ATTRIBUTE}]`);
      if (fingers > 1 || onPin || event.button !== 0) return;
      from = { x: event.clientX, y: event.clientY };
      const moving = this.map.isMoving();
      if (moving) return;
      timer = setTimeout(() => {
        this.wasHeld = true;
        const box = surface.getBoundingClientRect();
        this.on.longPress(fromLngLat(this.map.unproject([from.x - box.left, from.y - box.top])));
      }, LONG_PRESS_MS);
    };
    const move = (event: PointerEvent) => {
      if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > LONG_PRESS_SLOP) stop();
    };
    const up = () => {
      fingers = Math.max(0, fingers - 1);
      stop();
    };
    const quiet = (event: Event) => event.preventDefault();
    surface.addEventListener('pointerdown', down);
    surface.addEventListener('contextmenu', quiet);
    // On the window: a finger may leave the map before it goes up.
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    this.cleanup.push(() => {
      stop();
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    });
  }

  destroy(): void {
    this.gone = true;
    clearTimeout(this.retryTimer);
    clearTimeout(this.townTimer);
    cancelAnimationFrame(this.routeFrame);
    cancelAnimationFrame(this.leanFrame);
    for (const undo of this.cleanup) undo();
    this.map.remove();
  }

  /* ──────────────────────────────────────── tiles, or the drawing ── */

  private setStatus(status: MapStatus): void {
    if (status === this.status) return;
    this.status = status;
    this.chooseTown();
    this.on.status(status);
  }

  private hasTiles(): boolean {
    return this.ready && this.map.querySourceFeatures(TILES, { sourceLayer: 'transportation' }).length > 0;
  }

  private tilesCame(tile: TileId | null): void {
    if (tile) this.missing.delete(keyOf(tile));
    if (this.status === 'tiles' && !this.failed) return;
    // One tile can come from the cache while the others fail; look at what is on screen.
    if (!this.hasTiles()) return;
    this.setStatus('tiles');
    if (this.missing.size) return;
    this.failed = false;
    this.tries = 0;
    clearTimeout(this.retryTimer);
  }

  private tilesFailed(tile: TileId | null): void {
    this.failed = true;
    if (tile) this.missing.set(keyOf(tile), tile);
    if (!this.hasTiles()) this.setStatus('sketch');
    clearTimeout(this.retryTimer);
    const wait = RETRY_MS[Math.min(this.tries, RETRY_MS.length - 1)];
    this.retryTimer = setTimeout(() => {
      if (document.visibilityState === 'visible') this.retry();
    }, wait);
  }

  private retry(): void {
    if (!this.failed || !this.ready) return;
    this.tries += 1;
    const source = this.map.getSource(TILES);
    // Without the TileJSON there is nothing to refresh yet: ask for it again.
    if (source && 'tiles' in source && source.tiles) {
      const again = [...this.missing.values()];
      // Those that left the screen are asked for by themselves when they come back.
      this.missing.clear();
      if (again.length) this.map.refreshTiles(TILES, again);
      else this.failed = false;
    } else if (source && 'setUrl' in source) (source as { setUrl(url: string): unknown }).setUrl(this.tilesUrl);
  }

  /** With tiles the town kept in the app is not needed; without them it is all there is. */
  private chooseTown(): void {
    if (!this.ready) return;
    clearTimeout(this.townTimer);
    if (this.status === 'tiles') {
      // The first tile is not the whole screen: until the rest is there the two lie one on the other.
      if (this.town === 'drawn') this.map.once('idle', () => this.status === 'tiles' && this.removeTown());
      else this.town = 'none';
    } else this.townTimer = setTimeout(() => void this.drawTown(), this.status === 'sketch' ? 0 : TOWN_AFTER_MS);
  }

  private async drawTown(): Promise<void> {
    if (this.town !== 'none') return;
    this.town = 'coming';
    const known = await miniOf(this.city.id);
    const { map } = this;
    if (this.gone || this.town !== 'coming') return;
    if (!known) {
      // Only the land and the pins, but they move under a finger.
      this.town = 'drawn';
      return this.checkComplete();
    }
    map.addSource(TOWN, { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, maxzoom: 16, buffer: 32, tolerance: 0.2 });
    for (const [below, layer] of townLayers({ colors: this.colors, font: this.font, riverM: this.city.riverM, blocks: this.blocks })) map.addLayer(layer, below);
    for (const some of townPortions(known.data, this.city.center)) {
      const source = this.gone ? undefined : map.getSource(TOWN);
      if (!source || !('updateData' in source)) return;
      if (!some.length) {
        await new Promise((next) => setTimeout(next));
        continue;
      }
      await (source as { updateData(diff: { add: TownFeature[] }): Promise<void> }).updateData({ add: some });
    }
    if (this.gone || !map.getSource(TOWN)) return;
    if (this.blocks) for (const layer of paneLayers({ colors: this.colors }, true)) if (!map.getLayer(layer.id)) map.addLayer(layer, ICE_BELOW);
    this.town = 'drawn';
    map.triggerRepaint();
    map.once('render', () => this.checkComplete());
  }

  private removeTown(): void {
    if (this.town === 'none') return;
    this.town = 'none';
    const { map } = this;
    for (const { id, source } of map.getStyle().layers as { id: string; source?: string }[]) if (source === TOWN) map.removeLayer(id);
    if (map.getSource(TOWN)) map.removeSource(TOWN);
  }

  private checkComplete(): void {
    if (this.gone || !this.ready) return;
    if (this.town === 'drawn' ? !this.map.getSource(TOWN) || this.map.isSourceLoaded(TOWN) : this.status === 'tiles' && this.map.areTilesLoaded()) this.on.complete();
  }

  /* ──────────────────────────────────────────────────────── looks ── */

  private icePaint() {
    return { color: this.colors.fog, crack: this.colors.crack, side: this.colors.iceSide, opacity: this.ice?.opacity ?? 0 };
  }

  setLook(colors: MapColors, font: LabelFont): void {
    if (colors === this.colors && font === this.font) return;
    const letters = font !== this.font;
    this.colors = colors;
    this.font = font;
    this.sheet.setPaint(this.icePaint());
    this.whenReady(() => {
      const options = { colors, font, riverM: this.city.riverM, blocks: this.blocks };
      const town = this.town !== 'none' && this.map.getSource(TOWN) ? townLayers(options).map(([, layer]) => layer) : [];
      this.map.setLight(lightOf(colors));
      const model = this.blocks ? [...blockLayers(options), ...paneLayers(options), ...(town.length ? paneLayers(options, true) : [])] : [];
      this.dressWindows();
      for (const layer of [...layers(options), ...town, ...model]) {
        if (!this.map.getLayer(layer.id)) continue;
        if (layer.type === 'fill-extrusion') this.map.setLayerZoomRange(layer.id, layer.minzoom ?? 0, layer.maxzoom ?? 24);
        for (const [name, value] of Object.entries(layer.paint ?? {})) {
          if (/-color$/.test(name)) this.map.setPaintProperty(layer.id, name as 'fill-color', value);
        }
        if (letters && layer.type === 'symbol' && layer.layout?.['text-font']) {
          this.map.setLayoutProperty(layer.id, 'text-font', layer.layout['text-font']);
          this.map.setLayoutProperty(layer.id, 'text-transform', layer.layout['text-transform'] ?? 'none');
        }
      }
    });
  }

  /* ─────────────────────────────────────────────────── the model ── */

  /** Pictures of windows, one for each colour of a house, and the layers that wear them. */
  private dressWindows(): void {
    const { map } = this;
    if (!this.blocks) return;
    this.colors.blocks.houses.forEach((house, i) => {
      const image = paneImage(this.colors.blocks, house, i);
      if (map.hasImage(paneOf(i))) map.updateImage(paneOf(i), image);
      else map.addImage(paneOf(i), image, { pixelRatio: 2 });
    });
    for (const layer of paneLayers({ colors: this.colors })) if (!map.getLayer(layer.id)) map.addLayer(layer, ICE_BELOW);
  }

  /** Counts the time between two pictures while the map moves by itself or under a finger. */
  private judge(): void {
    const now = performance.now();
    const gap = now - this.lastFrame;
    this.lastFrame = now;
    // Whoever leads the map by hand (`look`) does not make it "moving": the place it stands at tells.
    const { lng, lat } = this.map.getCenter();
    const at = `${lng.toFixed(6)} ${lat.toFixed(6)} ${this.map.getZoom().toFixed(3)}`;
    if (at === this.judgedAt) return;
    this.judgedAt = at;
    if (gap > JUDGED.pauseMs) return;
    this.judged.push(gap);
    const some = this.judged.slice(JUDGED.skip).sort((a, b) => a - b);
    if (some.length < JUDGED.frames && (some.length < JUDGED.few || some.reduce((sum, one) => sum + one, 0) < JUDGED.tookMs)) return;
    this.judged = [];
    if (some[some.length >> 1]! > JUDGED.slowMs) this.on.slow();
  }

  /** Fewer pixels and flat houses, at once and for good. */
  simplify(): void {
    if (!this.blocks) return;
    this.blocks = false;
    this.whenReady(() => {
      const { map } = this;
      const options = { colors: this.colors, font: this.font, riverM: this.city.riverM };
      for (const id of [HOUSES, PANES, 'roof-top', 'house-shadow']) for (const one of [id, `${TOWN}-${id}`]) if (map.getLayer(one)) map.removeLayer(one);
      for (const layer of layers(options)) if (/^(wall-|roof$)/.test(layer.id) && !map.getLayer(layer.id)) map.addLayer(layer, ICE_BELOW);
      if (map.getSource(TOWN)) for (const [, layer] of townLayers(options)) if (/-(wall-\d|roof)$/.test(layer.id) && !map.getLayer(layer.id)) map.addLayer(layer, ICE_BELOW);
      map.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    });
  }

  setLean(lean: number): void {
    const { map } = this;
    if (lean === (this.leaning?.to ?? this.lean)) return;
    cancelAnimationFrame(this.leanFrame);
    /** Nobody hears of it: the ground stays where it is. */
    const show = () => {
      if (map.isMoving() && !this.led) return;
      const before = this.led;
      this.led = true;
      map.jumpTo({ pitch: this.lean * pitchAt(map.getZoom()) });
      this.led = before;
    };
    if (this.reducedMotion) {
      this.leaning = null;
      this.lean = lean;
      return show();
    }
    const move = (this.leaning = { from: this.lean, to: lean, start: performance.now() });
    const step = () => {
      const t = Math.min(1, (performance.now() - move.start) / LEAN_MS);
      this.lean = move.from + (move.to - move.from) * this.motion.ease(t);
      show();
      if (t < 1) this.leanFrame = requestAnimationFrame(step);
      else this.leaning = null;
    };
    step();
  }

  private whenReady(run: () => void): void {
    if (this.ready) run();
    else this.map.once('style.load', run);
  }

  /* ─────────────────────────────────────────────────────── camera ── */

  center = (): LatLng => fromLngLat(this.map.getCenter());
  zoom = (): number => this.map.getZoom();
  size(): { width: number; height: number } {
    // Asked for with every pin of every picture: reading it from the page each time would lay the page out again and again.
    if (!this.room.width) {
      const { clientWidth: width, clientHeight: height } = this.map.getCanvas();
      this.room = { width, height };
    }
    return this.room;
  }

  project(at: LatLng): { x: number; y: number; scale: number } {
    const { x, y } = this.map.project([at.lng, at.lat]);
    return { x, y, scale: this.scaleAt(y) };
  }
  unproject({ x, y }: { x: number; y: number }): LatLng {
    return fromLngLat(this.map.unproject([x, y]));
  }
  /** A thing that far up the screen stands farther away: the same count as in tilt.ts, from the pixel back. */
  private scaleAt(y: number): number {
    const pitch = (this.map.getPitch() * Math.PI) / 180;
    if (!pitch) return 1;
    const { height } = this.size();
    const { top = 0, bottom = 0 } = this.map.getPadding();
    const up = y - (height + top - bottom) / 2;
    const eye = 1.5 * height;
    const away = (up * eye) / Math.max(eye * 0.08, eye * Math.cos(pitch) + up * Math.sin(pitch));
    return eye / Math.max(eye * 0.02, eye - away * Math.sin(pitch));
  }

  private travel(start: () => void): Promise<Arrival> {
    // Whoever was flying hears about it now: MapLibre ends the old flight inside `start`.
    const flight = ++this.flights;
    return new Promise((resolve) => {
      start();
      if (!this.map.isMoving()) return resolve('arrived');
      let byHand = false;
      const target = this.map.getCanvasContainer();
      const touched = () => (byHand = true);
      target.addEventListener('pointerdown', touched, { once: true });
      target.addEventListener('wheel', touched, { once: true, passive: true });
      this.map.once('moveend', () => {
        target.removeEventListener('pointerdown', touched);
        target.removeEventListener('wheel', touched);
        resolve(byHand || flight !== this.flights ? 'interrupted' : 'arrived');
      });
    });
  }

  private timing(ms: number): EaseToOptions {
    return this.reducedMotion ? { animate: false } : { duration: ms, easing: this.motion.ease, essential: true };
  }

  /** Turns with a flight: behind somebody's back, or back to north from there. */
  private turning(zoom: number, pitch: number | undefined, bearing: number): EaseToOptions {
    if (pitch === undefined && !this.free) return {};
    const own = { pitch: (this.leaning?.to ?? this.lean) * pitchAt(zoom), bearing: 0 };
    this.free = pitch === undefined ? own : { pitch, bearing };
    if (pitch !== undefined) return this.free;
    const flight = this.flights;
    this.map.once('moveend', () => {
      if (flight === this.flights) this.free = null;
    });
    return own;
  }

  flyTo(at: LatLng, { zoom, ms = this.motion.flyMs, pitch, bearing = 0 }: CameraTarget = {}): Promise<Arrival> {
    const { map } = this;
    const target = zoom ?? Math.max(map.getZoom(), 15);
    const p = map.project([at.lng, at.lat]);
    const c = map.project(map.getCenter());
    const { clientWidth, clientHeight } = map.getContainer();
    // Near things slide straight, only far ones rise and land.
    const near = Math.hypot(p.x - c.x, p.y - c.y) < 1.5 * Math.max(clientWidth, clientHeight);
    return this.travel(() => {
      const camera = { center: toLngLat(at), zoom: target, padding: this.pads, ...this.turning(target, pitch, bearing), ...this.timing(ms) };
      if (near || this.reducedMotion) map.easeTo(camera);
      else map.flyTo({ ...camera, curve: 1.3 });
    });
  }

  /** Where to stand without anybody hearing about it: before the map comes out. */
  stand(view: LatLng & { zoom: number }): void {
    this.flights++;
    this.led = true;
    this.map.jumpTo({ center: [view.lng, view.lat], zoom: view.zoom, pitch: this.lean * pitchAt(view.zoom) });
    this.led = false;
  }

  /** Somebody else holds the camera (a dial): `look` moves it, one frame at a time, and nothing is told until `look(null)`. */
  private led = false;
  look(view: CameraAt | null): void {
    const { map } = this;
    if (view) {
      if (!this.led) {
        this.flights++;
        map.stop();
        this.led = true;
      }
      this.free = view.pitch === undefined ? null : { pitch: view.pitch, bearing: view.bearing ?? 0 };
      map.jumpTo({ center: [view.lng, view.lat], zoom: view.zoom, ...(this.free ?? { pitch: this.lean * pitchAt(view.zoom), bearing: 0 }) });
    } else if (this.led) {
      this.led = false;
      this.on.move({ center: this.center(), zoom: map.getZoom(), byHand: true });
      this.setPadding(this.pads);
    }
  }

  fit(points: readonly LatLng[], { zoom = 16.5, ms = this.motion.flyMs, margin = 48 }: FitTarget = {}): Promise<Arrival> {
    if (!points.length) return Promise.resolve('arrived');
    const { map } = this;
    const around = typeof margin === 'number' ? { top: margin, right: margin, bottom: margin, left: margin } : { top: 48, right: 48, bottom: 48, left: 48, ...margin };
    const { top, right, bottom, left } = this.pads;
    const free = { top: top + around.top, right: right + around.right, bottom: bottom + around.bottom, left: left + around.left };
    const lean = this.leaning?.to ?? this.lean;
    const { width, height } = this.size();
    const view = fitView(points, { width, height, free, most: zoom, least: this.city.minZoom, lean });
    // The margins do not stay: the same picture, seen from the middle of what is free without them.
    const seen: Seen = { center: view.center, zoom: view.zoom, middle: [(width + free.left - free.right) / 2, (height + free.top - free.bottom) / 2], height, pitch: lean * pitchAt(view.zoom), bearing: 0 };
    const center = groundOn({ x: (width + left - right) / 2, y: (height + top - bottom) / 2 }, seen);
    return this.travel(() => map.easeTo({ center: toLngLat(center), zoom: view.zoom, padding: this.pads, ...this.turning(view.zoom, undefined, 0), ...this.timing(ms) }));
  }

  setPadding(padding: Padding): void {
    this.pads = padding;
    const now = this.map.getPadding();
    if ((['top', 'right', 'bottom', 'left'] as const).every((side) => (now[side] ?? 0) === padding[side])) return;
    // Whoever holds the camera would cut it short with the next frame: `look(null)` comes back to it.
    if (this.led) return;
    // A flight on its way must not be cut short by a sheet sliding in, nor a finger by anything.
    if (this.map.isMoving()) {
      this.map.once('moveend', () => queueMicrotask(() => this.setPadding(this.pads)));
      return;
    }
    this.map.easeTo({ padding, ...this.timing(this.motion.paddingMs) });
  }

  /* ────────────────────────────────────────────────────────── ice ── */

  setIce(ice: Ice | null): void {
    const before = this.ice;
    if (ice === before) return;
    this.ice = ice;
    if (ice?.opacity !== before?.opacity) this.sheet.setPaint(this.icePaint());
    if (!ice) return void this.whenReady(() => this.map.getLayer(this.sheet.id) && this.map.removeLayer(this.sheet.id));
    if (!before) this.whenReady(() => !this.map.getLayer(this.sheet.id) && this.map.addLayer(this.sheet, ICE_BELOW));
    if (ice.trail !== before?.trail) this.whenReady(() => this.drawTrail());
    // A step further: the ice goes under the feet, and not from one moment to the next.
    const foot = before && ice.trail !== before.trail ? ice.trail.at(-1)?.at(-1) : undefined;
    const fresh = foot ? new Set([...ice.open].filter((key) => !before!.open.has(key))) : null;
    if (foot && fresh?.size && fresh.size <= STEP_PLATES) {
      this.on.crack('step');
      void this.sheet.breakUp(fresh, foot, this.breakMs() * 0.6, this.reducedMotion);
    }
    this.sheet.setOpen(ice.open);
  }

  private breakMs = (): number => (this.reducedMotion ? 300 : this.motion.revealMs);

  /** Resolves when the last piece is gone. It stays open even if the new list from the server is still on its way. */
  reveal(at: LatLng): Promise<void> {
    return new Promise((done) => {
      this.whenReady(() => {
        this.on.crack('place');
        void this.sheet.breakUp(platesAround(this.city.center, at), at, this.breakMs(), this.reducedMotion).then(done);
      });
    });
  }

  private drawTrail(): void {
    const lines = (this.ice?.trail ?? []).filter((line) => line.length > 1);
    this.fill(TRAIL, lines.map((line) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line.map((p) => [p.lng, p.lat]) } })));
  }

  private fill(id: string, features: object[]): void {
    const source = this.map.getSource(id);
    if (source && 'setData' in source) (source as { setData(data: object): unknown }).setData({ type: 'FeatureCollection', features });
  }

  /* ──────────────────────────────────────────────────────── route ── */

  setRoute(route: MapRoute | null): void {
    const before = this.route;
    if (route === before) return;
    this.route = route;
    // Only the part that is behind has grown: nothing is drawn anew from the beginning.
    if (route && before && route.points === before.points) return this.drawRoute(this.drawnShare);
    cancelAnimationFrame(this.routeFrame);
    if (!route || this.reducedMotion || !this.ready) return this.drawRoute(1);
    const start = performance.now();
    const step = () => {
      const t = Math.min(1, (performance.now() - start) / this.motion.routeMs);
      this.drawRoute(this.motion.ease(t));
      if (t < 1) this.routeFrame = requestAnimationFrame(step);
    };
    step();
  }

  private drawRoute(share: number): void {
    const { route } = this;
    this.drawnShare = share;
    if (!route || route.points.length < 2) return this.fill(ROUTE, []);
    const { kind, points, done = 0, color } = route;
    const line = (what: string, some: readonly LatLng[]) =>
      ({ type: 'Feature' as const, properties: { kind: what, ...(color && { color }) }, geometry: { type: 'LineString' as const, coordinates: some.map((p) => [p.lng, p.lat]) } });
    const drawn = partOfLine(points, share);
    if (done <= 0 || share < 1) return this.fill(ROUTE, [line(kind, drawn)]);
    const behind = partOfLine(points, done);
    // From where somebody is now to the end.
    const ahead = [behind[behind.length - 1]!, ...points.slice(behind.length - 1)];
    this.fill(ROUTE, [line('done', behind), ...(done < 1 ? [line(kind, ahead)] : [])]);
  }
}
