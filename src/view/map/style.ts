/** The map style, written in code: OpenMapTiles layers painted with `MapColors`. */
import type { ExpressionSpecification, LayerSpecification, SourceSpecification, StyleSpecification } from 'maplibre-gl';
import type { MapColors } from './colors';
import type { Outline } from './outline';

/** The TileJSON of the newest weekly build; no key, no limit. */
export const TILES_URL = 'https://tiles.openfreemap.org/planet';
export const TILES = 'city';
const SKETCH = 'sketch';
/** The town drawn from memory (town.ts); empty until somebody needs it. */
export const TOWN = 'town';
/** The mist goes right under this layer: it lies over streets and houses and takes no name away. */
export const FOG_BELOW = 'water-over';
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

/** Rounds the corners of a line drawn from few points (Chaikin, three times). */
function smooth(line: Outline['river']): Outline['river'] {
  let points = line;
  for (let round = 0; round < 3; round++) {
    points = points.flatMap((p, i) => {
      const next = points[i + 1];
      if (!next) return [p];
      const mix = (t: number) => [p[0] + (next[0] - p[0]) * t, p[1] + (next[1] - p[1]) * t] as const;
      return i === 0 ? [p, mix(0.75)] : [mix(0.25), mix(0.75)];
    });
  }
  return points;
}

function sketchData(outline: Outline): Extract<SourceSpecification, { type: 'geojson' }>['data'] {
  const line = (kind: string, points: Outline['river']) => ({
    type: 'Feature' as const,
    properties: { kind, ...(kind === 'river' && { name: outline.riverName }) },
    geometry: { type: 'LineString' as const, coordinates: points.map((p) => [...p]) },
  });
  return {
    type: 'FeatureCollection',
    features: [
      line('river', smooth(outline.river)),
      line('ring', smooth([...outline.ring, outline.ring[0]!])),
      ...outline.borders.map((b) => line('border', b)),
      ...outline.parks.map((p) => ({
        type: 'Feature' as const,
        properties: { kind: 'park' },
        geometry: { type: 'Polygon' as const, coordinates: [p.map((c) => [...c])] },
      })),
      ...outline.places.map(({ name, at, big }) => ({
        type: 'Feature' as const,
        properties: { kind: 'place', name, big: Boolean(big) },
        geometry: { type: 'Point' as const, coordinates: [...at] },
      })),
    ],
  };
}

export interface StyleOptions {
  colors: MapColors;
  font: LabelFont;
  outline: Outline;
  tilesUrl: string;
  /** Show the drawing instead of (below) the tiles. */
  sketch: boolean;
  /** Milliseconds of a colour change. */
  fadeMs: number;
}

/** Metres written in the feature, at every zoom, and never thinner than `least` px. */
const own = (least: number, lat = 50.06): ExpressionSpecification => {
  const px = (zoom: number) => (512 * 2 ** zoom) / (40_075_017 * Math.cos((lat * Math.PI) / 180));
  return byZoom([[10, ['max', least, ['*', ['get', 'w'], px(10)]]], [15, ['max', least, ['*', ['get', 'w'], px(15)]]], [20, ['*', ['get', 'w'], px(20)]]] as unknown as Zooms, 2);
};
/** How far north a roof stands from its house, px. About nine metres, less when very close: a wall must not hide a street. */
const RISE: Zooms = [[14.2, 0], [15.4, 5], [17, 17], [19, 34]];
const rise = (share: number): ExpressionSpecification =>
  ['interpolate', ['linear'], ['zoom'], ...RISE.flatMap(([zoom, px]) => [zoom, ['literal', [0, -px * share]]])] as unknown as ExpressionSpecification;

/** The layers of the drawing, shown only without tiles. */
export const SKETCHED = [
  'sketch-bank', 'sketch-park', 'sketch-hill', 'sketch-ring', 'sketch-border', 'sketch-river-bank', 'sketch-river', 'sketch-shine', 'sketch-over', 'town-quiet', 'town-street', 'town-square', 'town-bridge', 'town-wall', 'town-roof',
  'town-name', 'sketch-water-name', 'sketch-place',
] as const;

export function layers({ colors: c, font, sketch, outline: { ringM, riverM } }: Pick<StyleOptions, 'colors' | 'font' | 'sketch' | 'outline'>): LayerSpecification[] {
  // MapLibre reads the weight from the first name; there is no such family, so the next one draws.
  const family = (weight: string) => [`tapi ${weight}`, font.family];
  const street = family('semibold');
  const district = family(font.weight ?? 'bold');
  const caps = font.uppercase ? 'uppercase' : 'none';
  const visibility = sketch ? 'visible' : 'none';
  const halo = { 'text-halo-color': c.labelHalo, 'text-halo-width': 1.8, 'text-halo-blur': 0.3 };
  const round = { 'line-cap': 'round', 'line-join': 'round' } as const;
  const roof = (key: ExpressionSpecification): ExpressionSpecification => ['match', key, 0, c.roofs[0], 1, c.roofs[1], 2, c.roofs[2], c.tower];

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
    id: `wall-${i}`, type: 'fill', source: TILES, 'source-layer': 'building', minzoom: 13,
    paint: { 'fill-color': c.wall, 'fill-opacity': byZoom([[13, 0], [13.9, 1]], 1), 'fill-translate': rise(share), 'fill-antialias': i === 0 },
  });

  const drawn = (kind: string): ExpressionSpecification => ['==', ['get', 'kind'], kind];
  const sketchLine = (id: string, kind: string, color: string, width: number | ExpressionSpecification, more: object = {}): LayerSpecification => ({
    id, type: 'line', source: SKETCH, filter: drawn(kind), layout: { ...round, visibility }, paint: { 'line-color': color, 'line-width': width, ...more },
  });
  const townLine = (id: string, kinds: string[], color: string, least: number, minzoom: number): LayerSpecification => ({
    id, type: 'line', source: TOWN, minzoom, filter: ['match', ['get', 'kind'], kinds, true, false], layout: { ...round, visibility },
    paint: { 'line-color': color, 'line-width': own(least), 'line-opacity': byZoom([[minzoom, 0], [minzoom + 0.8, 1]], 1) },
  });
  const townFill = (id: string, kind: string, color: string | ExpressionSpecification, minzoom: number): LayerSpecification => ({
    id, type: 'fill', source: TOWN, minzoom, filter: drawn(kind), layout: { visibility },
    paint: { 'fill-color': color, 'fill-opacity': byZoom([[minzoom, 0], [minzoom + 0.9, 1]], 1) },
  });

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

    sketchLine('sketch-bank', 'river', c.meadow, metres(riverM * 2.1)),
    { id: 'sketch-park', type: 'fill', source: SKETCH, filter: drawn('park'), layout: { visibility }, paint: { 'fill-color': c.park } },
    { id: 'sketch-hill', type: 'fill', source: TOWN, filter: drawn('hill'), layout: { visibility }, paint: { 'fill-color': c.park } },
    sketchLine('sketch-ring', 'ring', c.park, metres(ringM)),
    { ...sketchLine('sketch-border', 'border', c.border, 1.5, { 'line-dasharray': [4, 3] }), maxzoom: 14.6 } as LayerSpecification,
    sketchLine('sketch-river-bank', 'river', c.bank, metres(riverM * 1.14)),
    sketchLine('sketch-river', 'river', c.water, metres(riverM)),
    sketchLine('sketch-shine', 'river', c.shine, metres(riverM * 0.36)),
    townLine('town-quiet', ['quiet'], c.roadStreet, 1, 12.9),
    townLine('town-street', ['street', 'avenue'], c.roadMain, 1.3, 11.8),
    townFill('town-square', 'square', c.roadMain, 12.4),
    townLine('town-bridge', ['bridge'], c.roadMain, 2, 12),
    townFill('town-wall', 'wall', c.wall, 11.9),
    townFill('town-roof', 'roof', roof(['get', 'roof']), 11.9),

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
    ...[0, 0.25, 0.5, 0.75].map(wall),
    {
      id: 'roof', type: 'fill', source: TILES, 'source-layer': 'building', minzoom: 13,
      paint: {
        // The number of the house in OpenStreetMap chooses its roof; without one all of them take the first.
        'fill-color': roof(['%', ['floor', ['to-number', ['id'], ['get', 'render_height'], 0]], 3]), 'fill-outline-color': c.wall,
        'fill-opacity': byZoom([[13, 0], [13.9, 1]], 1), 'fill-translate': rise(1),
      },
    },

    // The river shines through the mist while the whole city is on the screen; closer, there are bridges to be seen.
    { id: 'water-over', type: 'fill', source: TILES, 'source-layer': 'water', filter: surface, maxzoom: 15, paint: { 'fill-color': c.water, 'fill-opacity': byZoom([[12, 0.42], [13.8, 0.34], [14.8, 0]], 1) } },
    { ...sketchLine('sketch-over', 'river', c.water, metres(riverM * 0.98), { 'line-opacity': byZoom([[12, 0.42], [13.8, 0.34], [14.8, 0]], 1) }), maxzoom: 15 } as LayerSpecification,
    {
      id: 'street-name', type: 'symbol', source: TILES, 'source-layer': 'transportation_name', minzoom: 14.5,
      layout: {
        'symbol-placement': 'line', 'symbol-spacing': 320, 'text-field': ['get', 'name'], 'text-font': street,
        'text-size': byZoom([[14.5, 11.5], [18, 15.5]], 1), 'text-max-angle': 30, 'text-padding': 6,
      },
      paint: { 'text-color': c.labelStreet, ...halo },
    },
    {
      id: 'town-name', type: 'symbol', source: TOWN, minzoom: 15, filter: ['!=', ['coalesce', ['get', 'name'], ''], ''],
      layout: {
        visibility, 'symbol-placement': 'line', 'symbol-spacing': 400, 'text-field': ['get', 'name'], 'text-font': street,
        'text-size': byZoom([[15, 11.5], [18, 15.5]], 1), 'text-max-angle': 40, 'text-padding': 4,
      },
      paint: { 'text-color': c.labelStreet, ...halo },
    },
    {
      id: 'water-name', type: 'symbol', source: TILES, 'source-layer': 'waterway', minzoom: 12, filter: isClass('river'),
      layout: {
        'symbol-placement': 'line', 'symbol-spacing': 500, 'text-field': ['get', 'name'], 'text-font': street,
        'text-size': 14, 'text-letter-spacing': 0.12, 'text-max-angle': 30,
      },
      paint: { 'text-color': c.labelWater, 'text-halo-color': c.shine, 'text-halo-width': 1 },
    },
    {
      id: 'sketch-water-name', type: 'symbol', source: SKETCH, minzoom: 12, filter: drawn('river'),
      layout: {
        visibility, 'symbol-placement': 'line', 'symbol-spacing': 560, 'text-field': ['get', 'name'], 'text-font': street,
        'text-size': 14, 'text-letter-spacing': 0.12, 'text-max-angle': 30,
      },
      paint: { 'text-color': c.labelWater, 'text-halo-color': c.shine, 'text-halo-width': 1 },
    },

    place('place-small', ['quarter', 'neighbourhood', 'village', 'hamlet'], [[13, 12.5], [17, 16]], 13, 16.4),
    place('place-big', ['suburb', 'town', 'borough'], [[11, 13], [15, 19]], 10.5, 15.8),
    place('place-city', ['city'], [[6, 14], [10, 24]], 5, 10.5),
    {
      id: 'sketch-place', type: 'symbol', source: SKETCH, minzoom: 10.5, maxzoom: 15.8,
      filter: ['all', drawn('place'), ['any', ['get', 'big'], ['>=', ['zoom'], 12.5]]],
      layout: {
        visibility, 'text-field': ['get', 'name'], 'text-font': district, 'text-transform': caps,
        'text-size': byZoom([[11, 13], [15, 19]], 1), 'text-max-width': 7, 'symbol-sort-key': ['case', ['get', 'big'], 0, 1],
      },
      paint: { 'text-color': c.labelDistrict, ...halo },
    },

    {
      id: 'route-edge', type: 'line', source: ROUTE, layout: round,
      paint: { 'line-color': c.routeEdge, 'line-width': 9 },
    },
    {
      id: 'route-real', type: 'line', source: ROUTE, filter: drawn('walk'), layout: round,
      paint: { 'line-color': c.route, 'line-width': 5 },
    },
    {
      // Dashed: nobody walks through buildings, and the line should say so itself.
      id: 'route-straight', type: 'line', source: ROUTE, filter: drawn('straight'), layout: round,
      paint: { 'line-color': c.route, 'line-width': 5, 'line-dasharray': [0.1, 2] },
    },
  ];
}

export function buildStyle(options: StyleOptions): StyleSpecification {
  return {
    version: 8,
    transition: { duration: options.fadeMs, delay: 0 },
    sources: {
      [TILES]: { type: 'vector', url: options.tilesUrl },
      [SKETCH]: { type: 'geojson', data: sketchData(options.outline) },
      [TOWN]: { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, maxzoom: 16, buffer: 32, tolerance: 0.2 },
      [ROUTE]: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    },
    layers: layers(options),
  };
}
