/** The map style, written in code: OpenMapTiles layers painted with `MapColors`. */
import type { ExpressionSpecification, LayerSpecification, SourceSpecification, StyleSpecification } from 'maplibre-gl';
import type { LatLng } from '../api/contract';
import { mix } from '../theme/tokens';
import type { Blocks, MapColors } from './colors';
import { TRAIL_GAP, TRAIL_WIDTH } from './ice';

/** The TileJSON of the newest weekly build; no key, no limit. */
export const TILES_URL = 'https://tiles.openfreemap.org/planet';
export const TILES = 'city';
/** The middle of the town kept in the app (minis.ts), shown while no tiles can come. */
export const TOWN = 'town';
/** The ice goes right under this layer: it lies over streets and houses and takes no name away. */
export const ICE_BELOW = 'water-over';
export const TRAIL = 'trail';
export const ROUTE = 'route';

export interface LabelFont {
  /** Any `font-family` the page has. Letters are drawn from it on the phone: no glyph server. */
  family: string;
  /** For districts; streets are always medium. */
  weight?: 'medium' | 'semibold' | 'bold' | 'black';
  uppercase?: boolean;
}

type Zooms = readonly (readonly [zoom: number, value: number])[];
const byZoom = (stops: Zooms, base = 1.5): ExpressionSpecification =>
  ['interpolate', ['exponential', base], ['zoom'], ...stops.flat()] as ExpressionSpecification;

/** A width in metres that stays true at every zoom (at the latitude of the city). */
const metres = (m: number, lat = 50.06): ExpressionSpecification => {
  const at = (zoom: number) => (m * 512 * 2 ** zoom) / (40_075_017 * Math.cos((lat * Math.PI) / 180));
  return byZoom([[8, at(8)], [20, at(20)]], 2);
};

const isClass = (...names: string[]): ExpressionSpecification => ['match', ['get', 'class'], names, true, false];
const isLine: ExpressionSpecification = ['==', ['geometry-type'], 'LineString'];
const surface: ExpressionSpecification = ['!=', ['get', 'brunnel'], 'tunnel'];
const notPark: ExpressionSpecification = ['match', ['get', 'subclass'], ['park', 'garden', 'recreation_ground', 'village_green'], false, true];

export interface StyleOptions {
  colors: MapColors;
  font: LabelFont;
  /** About how wide the river is, metres. */
  riverM: number;
  tilesUrl: string;
  /** Milliseconds of a colour change. */
  fadeMs: number;
  /** Houses as blocks. */
  blocks?: boolean;
}

/** How far north a roof stands from its house, px. About nine metres, less when very close: a wall must not hide a street. */
const RISE: Zooms = [[14.2, 0], [15.4, 5], [17, 17], [19, 34]];
/** How far north each copy of a house stands, as a part of the way to its roof. */
const SHARES = [0, 0.25, 0.5, 0.75, 0.125, 0.375, 0.625, 0.875];
const FEW_WALLS = 4;
export const WALLS = SHARES.length;
const rise = (share: number): ExpressionSpecification =>
  ['interpolate', ['linear'], ['zoom'], ...RISE.flatMap(([zoom, px]) => [zoom, ['literal', [0, -px * share]]])] as unknown as ExpressionSpecification;

const roof = ({ roofs }: MapColors, key: ExpressionSpecification): ExpressionSpecification => ['match', key, 0, roofs[0], 1, roofs[1], roofs[2]];

/* ── the model ── */

/** Metres of a house on the map kept in the app, where nobody has written its height down, for each of its three roofs. */
export const STOREYS = [10, 15, 7] as const;
/** A model is not true to scale: from far above a house of ten metres would be three pixels. How many times higher it stands. */
export const TALLER: Zooms = [[13, 2.8], [14.5, 2.1], [16, 1.5], [18, 1.15]];
/** Px of one metre. */
export const perMetre = (zoom: number, lat = 50.06): number => (512 * 2 ** zoom) / (40_075_017 * Math.cos((lat * Math.PI) / 180));
export const HOUSES = 'house';
export const PANES = 'panes';
/** From here on a house has windows; lit ones are seen from farther away. */
export const panesFrom = ({ lit }: Blocks): number => (lit ? 14.8 : 16);
/** The side of a block, `up` from the ground (0) to the roof (1). */
export const sideOf = ({ side }: Blocks, house: string, up: number): string => mix(side, house, 0.42 + 0.3 * up);
export const paneOf = (i: number): string => `pane-${i}`;

/** Houses in stripes so wide, metres, seen from a point outside the town: each has one of six colours (houses.ts), and next to it there is another. */
export const STRIPE_M = 13;
export const paintedFrom = ({ lat, lng }: LatLng): LatLng => ({ lat: lat + 0.031, lng: lng - 0.047 });
const sixth = <T,>(town: boolean, take: (i: number) => T): ExpressionSpecification =>
  ['match', town ? ['get', 'hue'] : ['id'], 0, take(0), 1, take(1), 2, take(2), 3, take(3), 4, take(4), take(5)] as unknown as ExpressionSpecification;
const tall = (town: boolean, more = 0): ExpressionSpecification => {
  const metresUp: ExpressionSpecification = town
    ? ['match', ['get', 'roof'], 0, STOREYS[0], 1, STOREYS[1], STOREYS[2]]
    : ['min', 46, ['max', 6, ['to-number', ['get', 'render_height'], 8]]];
  return ['interpolate', ['linear'], ['zoom'], ...TALLER.flatMap(([zoom, times]) => [zoom, ['+', more, ['*', times, metresUp]]])] as unknown as ExpressionSpecification;
};

/** Houses as blocks, instead of the flat walls and roofs: their shadow, themselves and, close, their windows under a roof of their own. */
/** `panes`: from close the other ones (`paneLayers`) come in their place. */
export function blockLayers({ colors: { blocks } }: Pick<StyleOptions, 'colors'>, town = false, panes = true): LayerSpecification[] {
  const from = town ? { source: TOWN } : { source: TILES, 'source-layer': 'building' };
  const only: ExpressionSpecification = town ? ['==', ['get', 'layer'], 'building'] : ['!=', ['get', 'hide_3d'], true];
  const name = (id: string) => (town ? `${TOWN}-${id}` : id);
  const cast: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 13, ['literal', [2, 1.4]], 15, ['literal', [6, 4]], 17, ['literal', [17, 11]], 19, ['literal', [44, 28]]];
  return [
    { id: name('house-shadow'), type: 'fill', ...from, minzoom: 13.4, filter: only, paint: { 'fill-color': blocks.shadow, 'fill-translate': cast, 'fill-antialias': false } },
    {
      id: name(HOUSES), type: 'fill-extrusion', ...from, minzoom: 13, ...(panes && { maxzoom: panesFrom(blocks) }), filter: only,
      paint: { 'fill-extrusion-color': sixth(town, (i) => blocks.houses[i]!), 'fill-extrusion-height': tall(town), 'fill-extrusion-opacity': byZoom([[13, 0], [13.35, 1]], 1), 'fill-extrusion-vertical-gradient': true },
    },
  ] as LayerSpecification[];
}
/** Drawn only from close, and only on phones that keep up: the same houses with a picture of windows on them, and a plain roof on top. */
export function paneLayers({ colors: { blocks } }: Pick<StyleOptions, 'colors'>, town = false): LayerSpecification[] {
  const from = town ? { source: TOWN } : { source: TILES, 'source-layer': 'building' };
  const only: ExpressionSpecification = town ? ['==', ['get', 'layer'], 'building'] : ['!=', ['get', 'hide_3d'], true];
  const name = (id: string) => (town ? `${TOWN}-${id}` : id);
  return [
    {
      id: name(PANES), type: 'fill-extrusion', ...from, minzoom: panesFrom(blocks), filter: only,
      paint: { 'fill-extrusion-pattern': sixth(town, paneOf), 'fill-extrusion-height': tall(town, 0.05), 'fill-extrusion-opacity': 1, 'fill-extrusion-vertical-gradient': false },
    },
    {
      id: name('roof-top'), type: 'fill-extrusion', ...from, minzoom: panesFrom(blocks), filter: only,
      paint: { 'fill-extrusion-color': sixth(town, (i) => mix(blocks.houses[i]!, '#ffffff', blocks.lit ? 0.08 : 0.18)), 'fill-extrusion-base': tall(town, 0.05), 'fill-extrusion-height': tall(town, 0.7), 'fill-extrusion-opacity': 1, 'fill-extrusion-vertical-gradient': false },
    },
  ] as LayerSpecification[];
}
const isFlatHouse = (id: string): boolean => id === 'roof' || id.startsWith('wall-');

export function layers({ colors: c, font, riverM }: Pick<StyleOptions, 'colors' | 'font' | 'riverM'>): LayerSpecification[] {
  // MapLibre reads the weight from the first name; there is no such family, so the next one draws.
  const family = (weight: string) => [`tapi ${weight}`, font.family];
  const street = family('semibold');
  const district = family(font.weight ?? 'bold');
  const caps = font.uppercase ? 'uppercase' : 'none';
  const halo = { 'text-halo-color': c.labelHalo, 'text-halo-width': 1.8, 'text-halo-blur': 0.3 };
  const round = { 'line-cap': 'round', 'line-join': 'round' } as const;

  const road = (id: string, classes: string[], color: string, widths: Zooms, minzoom: number): LayerSpecification[] => {
    const filter: ExpressionSpecification = ['all', isLine, surface, isClass(...classes)];
    return [
      {
        id: `${id}-edge`, type: 'line', source: TILES, 'source-layer': 'transportation', filter, layout: round,
        minzoom: Math.max(minzoom, 13),
        paint: { 'line-color': c.roadEdge, 'line-width': byZoom(widths.map(([z, w]) => [z, w + 1.6])) },
      },
      {
        id, type: 'line', source: TILES, 'source-layer': 'transportation', filter, layout: round, minzoom,
        paint: { 'line-color': color, 'line-width': byZoom(widths) },
      },
    ];
  };
  const streets = road('street', ['tertiary', 'minor', 'service', 'busway'], c.roadStreet, [[12, 0.5], [14, 2.4], [16, 9], [19, 40]], 12);
  const avenues = road('avenue', ['primary', 'secondary'], c.roadMain, [[9, 0.6], [12, 2.2], [14, 5], [16, 14], [19, 56]], 9);
  const motorways = road('motorway', ['motorway', 'trunk'], c.roadMain, [[6, 0.6], [12, 3], [14, 6], [16, 15], [19, 58]], 6);
  // All edges first, or an edge of one street would cut across the next.
  const roads = [streets[0], avenues[0], motorways[0], streets[1], avenues[1], motorways[1]];

  /*
   * A house has a side. The same shape is painted a few times, each time a little further north, then once more as a
   * roof. All of them share one piece of geometry in the graphics memory, so depth costs a few flat fills and no 3D.
   */
  const wall = (share: number, i: number): LayerSpecification => ({
    // Close to the houses the steps between four of them would show.
    id: `wall-${i}`, type: 'fill', source: TILES, 'source-layer': 'building', minzoom: i < FEW_WALLS ? 13 : 15.4,
    paint: { 'fill-color': c.wall, 'fill-opacity': byZoom([[13, 0], [13.9, 1]], 1), 'fill-translate': rise(share), 'fill-antialias': i === 0 },
  });

  const drawn = (kind: string): ExpressionSpecification => ['==', ['get', 'kind'], kind];

  const place = (id: string, classes: string[], size: Zooms, minzoom: number, maxzoom: number): LayerSpecification => ({
    id, type: 'symbol', source: TILES, 'source-layer': 'place', minzoom, maxzoom, filter: isClass(...classes),
    layout: {
      'text-field': ['get', 'name'], 'text-font': district, 'text-transform': caps, 'text-size': byZoom(size, 1),
      'text-max-width': 7, 'text-letter-spacing': 0, 'text-padding': 12, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99],
    },
    paint: { 'text-color': c.labelDistrict, ...halo },
  });

  return [
    { id: 'land', type: 'background', paint: { 'background-color': c.land } },

    {
      id: 'green', type: 'fill', source: TILES, 'source-layer': 'landcover', filter: ['all', isClass('grass', 'wood', 'farmland', 'wetland'), notPark],
      paint: { 'fill-color': c.meadow, 'fill-opacity': byZoom([[9, 0.6], [14, 0.9]], 1), 'fill-antialias': false },
    },
    {
      // Planty and every city park: the green ring has to be seen from far above.
      id: 'garden', type: 'fill', source: TILES, 'source-layer': 'landcover', filter: ['all', isClass('grass', 'wood'), ['!', notPark]],
      paint: { 'fill-color': c.park, 'fill-antialias': false },
    },
    { id: 'park', type: 'fill', source: TILES, 'source-layer': 'park', paint: { 'fill-color': c.park, 'fill-opacity': 0.55, 'fill-antialias': false } },
    { id: 'sand', type: 'fill', source: TILES, 'source-layer': 'landcover', filter: isClass('sand'), paint: { 'fill-color': c.sand, 'fill-antialias': false } },
    {
      id: 'stream', type: 'line', source: TILES, 'source-layer': 'waterway', minzoom: 11, filter: ['all', surface, ['!', isClass('river')]],
      paint: { 'line-color': c.water, 'line-width': byZoom([[11, 0.6], [14, 2], [18, 9]]) },
    },
    { id: 'water-bank', type: 'line', source: TILES, 'source-layer': 'water', filter: surface, layout: { 'line-join': 'round' }, paint: { 'line-color': c.bank, 'line-width': byZoom([[10, 1], [14, 4], [18, 9]], 1) } },
    { id: 'water', type: 'fill', source: TILES, 'source-layer': 'water', filter: surface, paint: { 'fill-color': c.water } },
    {
      // The light runs along the middle of the river, where the tiles keep its line.
      id: 'shine', type: 'line', source: TILES, 'source-layer': 'waterway', minzoom: 11.5, filter: ['all', surface, isClass('river')], layout: round,
      paint: { 'line-color': c.shine, 'line-width': metres(riverM * 0.3), 'line-blur': byZoom([[12, 0.5], [16, 5], [19, 20]]) },
    },
    {
      id: 'square', type: 'fill', source: TILES, 'source-layer': 'transportation', minzoom: 13,
      filter: ['all', ['==', ['geometry-type'], 'Polygon'], isClass('path', 'pier')],
      paint: { 'fill-color': c.roadPath },
    },
    {
      id: 'path', type: 'line', source: TILES, 'source-layer': 'transportation', minzoom: 14.5,
      filter: ['all', isLine, surface, isClass('path', 'track')], layout: round,
      paint: { 'line-color': c.roadPath, 'line-width': byZoom([[14.5, 0.8], [17, 4], [19, 10]]) },
    },
    ...roads,
    {
      id: 'rail', type: 'line', source: TILES, 'source-layer': 'transportation', minzoom: 12,
      filter: ['all', isLine, surface, isClass('rail', 'transit')],
      paint: { 'line-color': c.rail, 'line-width': byZoom([[12, 0.7], [16, 1.6], [19, 3]]) },
    },
    ...SHARES.map(wall),
    {
      id: 'roof', type: 'fill', source: TILES, 'source-layer': 'building', minzoom: 13,
      paint: {
        // The number of the house in OpenStreetMap chooses its roof; without one all of them take the first.
        'fill-color': roof(c, ['%', ['to-number', ['id'], 0], 3]), 'fill-outline-color': c.wall,
        'fill-opacity': byZoom([[13, 0], [13.9, 1]], 1), 'fill-translate': rise(1),
      },
    },

    // The river shines through the ice while the whole city is on the screen; closer, there are bridges to be seen.
    { id: 'water-over', type: 'fill', source: TILES, 'source-layer': 'water', filter: surface, maxzoom: 15, paint: { 'fill-color': c.water, 'fill-opacity': byZoom([[12, 0.42], [13.8, 0.34], [14.8, 0]], 1) } },
    { id: TRAIL, type: 'line', source: TRAIL, layout: round, paint: { 'line-color': c.trail, 'line-width': byZoom(TRAIL_WIDTH.map(([zoom, width]) => [zoom, width]), 1), 'line-dasharray': [0.1, TRAIL_GAP] } },
    {
      id: 'street-name', type: 'symbol', source: TILES, 'source-layer': 'transportation_name', minzoom: 14.5,
      layout: {
        'symbol-placement': 'line', 'symbol-spacing': 320, 'text-field': ['get', 'name'], 'text-font': street,
        'text-size': byZoom([[14.5, 11.5], [18, 15.5]], 1), 'text-max-angle': 30, 'text-padding': 6,
      },
      paint: { 'text-color': c.labelStreet, ...halo },
    },
    {
      id: 'water-name', type: 'symbol', source: TILES, 'source-layer': 'waterway', minzoom: 12, filter: isClass('river'),
      layout: {
        'symbol-placement': 'line', 'symbol-spacing': 500, 'text-field': ['get', 'name'], 'text-font': street,
        'text-size': 14, 'text-letter-spacing': 0.12, 'text-max-angle': 30,
      },
      paint: { 'text-color': c.labelWater, 'text-halo-color': c.waterHalo, 'text-halo-width': 1 },
    },

    place('place-small', ['quarter', 'neighbourhood', 'village', 'hamlet'], [[13, 12.5], [17, 16]], 13, 16.4),
    place('place-big', ['suburb', 'town', 'borough'], [[11, 13], [15, 19]], 10.5, 15.8),
    place('place-city', ['city'], [[6, 14], [10, 24]], 5, 10.5),

    {
      id: 'route-edge', type: 'line', source: ROUTE, layout: round,
      paint: { 'line-color': c.routeEdge, 'line-width': byZoom([[13, 9], [16, 14], [18, 26]], 1) },
    },
    {
      id: 'route-done', type: 'line', source: ROUTE, filter: drawn('done'), layout: round,
      paint: { 'line-color': ['coalesce', ['get', 'color'], c.route], 'line-opacity': 0.34, 'line-width': byZoom([[13, 5], [16, 9], [18, 18]], 1) },
    },
    {
      id: 'route-real', type: 'line', source: ROUTE, filter: drawn('walk'), layout: round,
      paint: { 'line-color': ['coalesce', ['get', 'color'], c.route], 'line-width': byZoom([[13, 5], [16, 9], [18, 18]], 1) },
    },
    {
      // Dashed: nobody walks through buildings, and the line should say so itself.
      id: 'route-straight', type: 'line', source: ROUTE, filter: drawn('straight'), layout: round,
      paint: { 'line-color': c.route, 'line-width': 5, 'line-dasharray': [0.1, 2] },
    },
  ];
}

/** The same layers over the town kept in the app: `[id of the layer it lies under, the layer]`. */
export function townLayers(options: Pick<StyleOptions, 'colors' | 'font' | 'riverM' | 'blocks'>): [below: string, layer: LayerSpecification][] {
  return layers(options).flatMap((layer) => {
    if (!('source' in layer) || layer.source !== TILES) return [];
    // The blocks stand over all of the ground.
    if (options.blocks && layer.id === 'roof') return blockLayers(options, true).map((block) => ['water-over', block] as [string, LayerSpecification]);
    if (options.blocks && isFlatHouse(layer.id)) return [];
    const { 'source-layer': from, filter, ...rest } = layer as LayerSpecification & { 'source-layer': string; filter?: ExpressionSpecification };
    const here: ExpressionSpecification = ['==', ['get', 'layer'], from];
    const own = { ...rest, id: `${TOWN}-${layer.id}`, source: TOWN, filter: filter ? ['all', here, filter] : here } as LayerSpecification;
    if (layer.id === 'roof') own.paint = { ...own.paint, 'fill-color': roof(options.colors, ['get', 'roof']) } as typeof own.paint;
    return [[layer.id, own] as [string, LayerSpecification]];
  });
}

export function buildStyle(options: StyleOptions): StyleSpecification {
  return {
    version: 8,
    transition: { duration: options.fadeMs, delay: 0 },
    ...(options.blocks && { light: lightOf(options.colors) }),
    sources: {
      [TILES]: { type: 'vector', url: options.tilesUrl },
      [ROUTE]: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      [TRAIL]: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    },
    layers: options.blocks ? layers(options).flatMap((layer) => (layer.id === 'roof' ? blockLayers(options) : isFlatHouse(layer.id) ? [] : [layer])) : layers(options),
  };
}
/** The lamp hangs over the left shoulder: roofs are bright, one side of a house is lighter than the other. */
export const lightOf = ({ blocks: { light } }: MapColors): NonNullable<StyleSpecification['light']> =>
  ({ anchor: 'viewport', color: light.color, intensity: light.intensity, position: [1.3, 215, 38] });
