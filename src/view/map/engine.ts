/** Everything that talks to MapLibre. React stays outside, so a render never touches the camera. */
import { LngLatBounds, Map as MapLibre, setWorkerCount, setWorkerUrl, type EaseToOptions, type LngLatLike, type MapMouseEvent } from 'maplibre-gl';
import workerSource from 'worker:maplibre-gl/dist/maplibre-gl-worker.mjs';
import type { LatLng } from '../api/contract';
import { FOG } from '../config/business';
import type { MapColors } from './colors';
import { samePlace } from './fog';
import { FogLayer, type Hole } from './fogLayer';
import { partOfLine } from './geo';
import type { Ground } from './ground';
import { miniOf } from './minis';
import { townPortions, type TownFeature } from './offline';
import { buildStyle, FOG_BELOW, layers, ROUTE, TILES, TOWN, townLayers, type LabelFont } from './style';
import { PIN_ATTRIBUTE, type Arrival, type CameraTarget, type City, type FitTarget, type MapMotion, type MapRoute, type MapStatus, type Padding } from './types';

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
  /** `null` = no fog. */
  fogOpacity: number | null;
}

export interface EngineEvents {
  frame: () => void;
  /** Everything the screen should show is drawn: the map may come out. Again after every `look` before that. */
  complete: () => void;
  status: (status: MapStatus) => void;
  tap: (at: LatLng) => void;
  longPress: (at: LatLng) => void;
  moveStart: () => void;
  move: (view: { center: LatLng; zoom: number; byHand: boolean }) => void;
}

interface Reveal {
  at: LatLng;
  start: number;
  done: () => void;
}

export class MapEngine implements Ground {
  readonly map: MapLibre;
  readonly surface: HTMLElement;
  readonly maxZoom: number;
  motion: MapMotion;
  reducedMotion: boolean;

  private readonly on: EngineEvents;
  private readonly city: City;
  private readonly tilesUrl: string;
  private readonly fog: FogLayer;
  private readonly cleanup: (() => void)[] = [];

  private colors: MapColors;
  private font: LabelFont;
  private fogOpacity: number | null;
  private holes: LatLng[] = [];
  private held: LatLng | null = null;
  private reveals: Reveal[] = [];

  private status: MapStatus = 'loading';
  private failed = false;
  /** Addresses that gave no answer. They are asked again one by one: a plain refresh waits forever for them. */
  private readonly missing = new Map<string, TileId>();
  private tries = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private wasHeld = false;
  private flights = 0;

  private route: MapRoute | null = null;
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
    this.fogOpacity = options.fogOpacity;
    const { city, start, quality } = options;

    this.map = new MapLibre({
      container: options.container,
      style: buildStyle({
        colors: options.colors, font: options.font, riverM: city.riverM, tilesUrl: options.tilesUrl, fadeMs: options.motion.colorMs,
      }),
      center: toLngLat(start ?? city.center),
      zoom: start?.zoom ?? city.zoom,
      minZoom: city.minZoom,
      maxZoom: city.maxZoom,
      maxBounds: [[city.bounds.west, city.bounds.south], [city.bounds.east, city.bounds.north]],
      // North is always up and the ground always flat: one thing less to get lost in.
      dragRotate: false, pitchWithRotate: false, touchPitch: false, maxPitch: 0,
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
    this.map.setPadding(options.padding);

    this.fog = new FogLayer(city.center, this.fogPaint());
    this.listen();
  }

  /* ───────────────────────────────────────────────────────── life ── */

  private listen(): void {
    const { map } = this;
    // Also runs after the system took the graphics memory away and gave it back.
    map.on('style.load', () => {
      this.ready = true;
      this.town = 'none';
      if (this.fogOpacity !== null && !map.getLayer('fog')) map.addLayer(this.fog, FOG_BELOW);
      this.chooseTown();
      this.drawRoute(1);
    });
    map.on('render', () => {
      this.stepReveals();
      this.on.frame();
    });
    map.on('resize', () => this.on.frame());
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
    for (const reveal of this.reveals.splice(0)) reveal.done();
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
    for (const [below, layer] of townLayers({ colors: this.colors, font: this.font, riverM: this.city.riverM })) map.addLayer(layer, below);
    for (const some of townPortions(known.data)) {
      const source = this.gone ? undefined : map.getSource(TOWN);
      if (!source || !('updateData' in source)) return;
      await (source as { updateData(diff: { add: TownFeature[] }): Promise<void> }).updateData({ add: some });
    }
    if (this.gone || !map.getSource(TOWN)) return;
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

  private fogPaint() {
    return { color: this.colors.fog, opacity: this.fogOpacity ?? 0 };
  }

  setLook(colors: MapColors, font: LabelFont): void {
    if (colors === this.colors && font === this.font) return;
    const letters = font !== this.font;
    this.colors = colors;
    this.font = font;
    this.fog.setPaint(this.fogPaint());
    this.whenReady(() => {
      const options = { colors, font, riverM: this.city.riverM };
      const town = this.town !== 'none' && this.map.getSource(TOWN) ? townLayers(options).map(([, layer]) => layer) : [];
      for (const layer of [...layers(options), ...town]) {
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

  private whenReady(run: () => void): void {
    if (this.ready) run();
    else this.map.once('style.load', run);
  }

  /* ─────────────────────────────────────────────────────── camera ── */

  center = (): LatLng => fromLngLat(this.map.getCenter());
  zoom = (): number => this.map.getZoom();
  size(): { width: number; height: number } {
    const { clientWidth: width, clientHeight: height } = this.map.getCanvas();
    return { width, height };
  }

  project(at: LatLng): { x: number; y: number } {
    return this.map.project([at.lng, at.lat]);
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

  flyTo(at: LatLng, { zoom, ms = this.motion.flyMs }: CameraTarget = {}): Promise<Arrival> {
    const { map } = this;
    const target = zoom ?? Math.max(map.getZoom(), 15);
    const p = map.project([at.lng, at.lat]);
    const c = map.project(map.getCenter());
    const { clientWidth, clientHeight } = map.getContainer();
    // Near things slide straight, only far ones rise and land.
    const near = Math.hypot(p.x - c.x, p.y - c.y) < 1.5 * Math.max(clientWidth, clientHeight);
    return this.travel(() => {
      const camera = { center: toLngLat(at), zoom: target, ...this.timing(ms) };
      if (near || this.reducedMotion) map.easeTo(camera);
      else map.flyTo({ ...camera, curve: 1.3 });
    });
  }

  /** Where to stand without anybody hearing about it: before the map comes out. */
  stand(view: LatLng & { zoom: number }): void {
    this.flights++;
    this.led = true;
    this.map.jumpTo({ center: [view.lng, view.lat], zoom: view.zoom });
    this.led = false;
  }

  /** Somebody else holds the camera (a dial): `look` moves it, one frame at a time, and nothing is told until `look(null)`. */
  private led = false;
  look(view: (LatLng & { zoom: number }) | null): void {
    const { map } = this;
    if (view) {
      if (!this.led) {
        this.flights++;
        map.stop();
        this.led = true;
      }
      map.jumpTo({ center: [view.lng, view.lat], zoom: view.zoom });
    } else if (this.led) {
      this.led = false;
      this.on.move({ center: this.center(), zoom: map.getZoom(), byHand: true });
    }
  }

  fit(points: readonly LatLng[], { zoom = 16.5, ms = this.motion.flyMs, margin = 48 }: FitTarget = {}): Promise<Arrival> {
    if (!points.length) return Promise.resolve('arrived');
    const bounds = new LngLatBounds();
    for (const p of points) bounds.extend([p.lng, p.lat]);
    const around = typeof margin === 'number' ? { top: margin, right: margin, bottom: margin, left: margin } : { top: 48, right: 48, bottom: 48, left: 48, ...margin };
    const camera = this.map.cameraForBounds(bounds, { padding: around, maxZoom: zoom });
    if (!camera) return Promise.resolve('arrived');
    return this.travel(() => this.map.easeTo({ center: camera.center, zoom: camera.zoom, ...this.timing(ms) }));
  }

  setPadding(padding: Padding): void {
    const now = this.map.getPadding();
    if ((['top', 'right', 'bottom', 'left'] as const).every((side) => (now[side] ?? 0) === padding[side])) return;
    // A flight on its way must not be cut short by a sheet sliding in, nor a finger by anything.
    if (this.map.isMoving()) {
      this.map.once('moveend', () => queueMicrotask(() => this.setPadding(padding)));
      return;
    }
    this.map.easeTo({ padding, ...this.timing(this.motion.paddingMs) });
  }

  /* ────────────────────────────────────────────────────────── fog ── */

  setFog(holes: LatLng[], held: LatLng | null, opacity: number | null): void {
    this.holes = holes;
    this.held = held;
    if (opacity !== this.fogOpacity) {
      const appears = this.fogOpacity === null;
      this.fogOpacity = opacity;
      this.fog.setPaint(this.fogPaint());
      if (appears) this.whenReady(() => !this.map.getLayer('fog') && this.map.addLayer(this.fog, FOG_BELOW));
      if (opacity === null) this.whenReady(() => this.map.getLayer('fog') && this.map.removeLayer('fog'));
    }
    this.cutHoles();
  }

  private cutHoles(now = performance.now()): void {
    const radiusM = FOG.clearRadiusM;
    const growing = (at: LatLng) => this.reveals.some((r) => samePlace(r.at, at));
    const holes: Hole[] = this.holes
      .filter((at) => !(this.held && samePlace(this.held, at)) && !growing(at))
      .map((at) => ({ ...at, radiusM }));
    let fade = 1;
    for (const { at, start } of this.reveals) {
      const t = Math.min(1, Math.max(0, (now - start) / this.revealMs()));
      if (this.reducedMotion) {
        fade = Math.min(fade, t);
        holes.push({ ...at, radiusM, fading: true });
      } else {
        // Bursts out, passes the edge by a little and settles.
        const out = 1 - (1 - t) ** 4;
        const over = 0.09 * Math.sin(Math.PI * t) * t;
        holes.push({ ...at, radiusM: radiusM * (out + over) });
      }
    }
    this.fog.setHoles(holes, fade);
  }

  private revealMs = (): number => (this.reducedMotion ? 300 : this.motion.revealMs);

  private stepReveals(): void {
    if (!this.reveals.length) return;
    const now = performance.now();
    const over = this.reveals.filter((r) => now - r.start >= this.revealMs());
    this.reveals = this.reveals.filter((r) => !over.includes(r));
    for (const { at, done } of over) {
      // It stays open even if the new list from the server is still on its way.
      if (!this.holes.some((hole) => samePlace(hole, at))) this.holes = [...this.holes, at];
      if (this.held && samePlace(this.held, at)) this.held = null;
      done();
    }
    this.cutHoles(now);
  }

  reveal(at: LatLng): Promise<void> {
    return new Promise((done) => {
      this.whenReady(() => {
        this.reveals.push({ at, start: performance.now(), done });
        this.cutHoles();
      });
    });
  }

  /* ──────────────────────────────────────────────────────── route ── */

  setRoute(route: MapRoute | null): void {
    if (route === this.route) return;
    this.route = route;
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
    const source = this.map.getSource(ROUTE);
    if (!source || !('setData' in source)) return;
    const { route } = this;
    const features = route && route.points.length > 1
      ? [{
          type: 'Feature' as const,
          properties: { kind: route.kind },
          geometry: { type: 'LineString' as const, coordinates: partOfLine(route.points, share).map((p) => [p.lng, p.lat]) },
        }]
      : [];
    (source as { setData(data: object): unknown }).setData({ type: 'FeatureCollection', features });
  }
}
