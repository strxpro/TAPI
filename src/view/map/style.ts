/** The map style, written in code: OpenMapTiles layers painted with `MapColors`. */
import type { ExpressionSpecification, LayerSpecification, SourceSpecification, StyleSpecification } from 'maplibre-gl';
import type { MapColors } from './colors';
import type { Outline } from './outline';

/** The TileJSON of the newest weekly build; no key, no limit. */
export const TILES_URL = 'https://tiles.openfreemap.org/planet';
export const TILES = 'city';
const SKETCH = 'sketch';
/** The fog goes right above this layer: streets are hidden by it, names of districts are not. */
export const FOG_BELOW = 'place-small';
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
    properties: { kind },
    geometry: { type: 'LineString' as const, coordinates: points.map((p) => [...p]) },
  });
  return {
    type: 'FeatureCollection',
    features: [
      line('river', smooth(outline.river)),
      line('ring', smooth(outline.ring)),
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

export function layers({ colors: c, font, sketch, outline: { ringM, riverM } }: Pick<StyleOptions, 'colors' | 'font' | 'sketch' | 'outline'>): LayerSpecification[] {
  // MapLibre reads the weight from the first name; there is no such family, so the next one draws.
  const family = (weight: string) => [`tapi ${weight}`, font.family];
  const street = family('medium');
  const district = family(font.weight ?? 'semibold');
  const caps = font.uppercase ? 'uppercase' : 'none';
  const drawn = sketch ? 1 : 0;
  const halo = { 'text-halo-color': c.labelHalo, 'text-halo-width': 1.6, 'text-halo-blur': 0.4 };

  const road = (id: string, classes: string[], color: string, widths: Zooms, minzoom: number): LayerSpecification[] => {
    const filter: ExpressionSpecification = ['all', isLine, surface, isClass(...classes)];
    const shape = { 'line-cap': 'round', 'line-join': 'round' } as const;
    return [
      {
        id: `${id}-edge`, type: 'line', source: TILES, 'source-layer': 'transportation', filter, layout: shape,
        minzoom: Math.max(minzoom, 13),
        paint: { 'line-color': c.roadEdge, 'line-width': byZoom(widths.map(([z, w]) => [z, w + 1.6])) },
      },
      {
        id, type: 'line', source: TILES, 'source-layer': 'transportation', filter, layout: shape, minzoom,
        paint: { 'line-color': color, 'line-width': byZoom(widths) },
      },
    ];
  };
  const streets = road('street', ['tertiary', 'minor', 'service', 'busway'], c.roadStreet, [[12, 0.4], [14, 2], [16, 7], [19, 34]], 12);
  const avenues = road('avenue', ['primary', 'secondary'], c.roadMain, [[9, 0.5], [12, 1.8], [14, 4], [16, 11], [19, 48]], 9);
  const motorways = road('motorway', ['motorway', 'trunk'], c.roadMain, [[6, 0.5], [12, 2.6], [14, 5], [16, 13], [19, 54]], 6);
  // All edges first, or an edge of one street would cut across the next.
  const roads = [streets[0], avenues[0], motorways[0], streets[1], avenues[1], motorways[1]];

  const place = (id: string, classes: string[], size: Zooms, minzoom: number, maxzoom: number): LayerSpecification => ({
    id, type: 'symbol', source: TILES, 'source-layer': 'place', minzoom, maxzoom, filter: isClass(...classes),
    layout: {
      'text-field': ['get', 'name'], 'text-font': district, 'text-transform': caps, 'text-size': byZoom(size, 1),
      'text-max-width': 7, 'text-letter-spacing': 0.02, 'text-padding': 12, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99],
    },
    paint: { 'text-color': c.labelDistrict, ...halo },
  });

  return [
    { id: 'land', type: 'background', paint: { 'background-color': c.land } },

    { id: 'sketch-park', type: 'fill', source: SKETCH, filter: ['==', ['get', 'kind'], 'park'], paint: { 'fill-color': c.park, 'fill-opacity': drawn } },
    {
      id: 'sketch-ring', type: 'line', source: SKETCH, filter: ['==', ['get', 'kind'], 'ring'],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': c.park, 'line-width': metres(ringM), 'line-opacity': drawn },
    },
    {
      id: 'sketch-border', type: 'line', source: SKETCH, filter: ['==', ['get', 'kind'], 'border'],
      layout: { 'line-join': 'round' },
      paint: { 'line-color': c.roadEdge, 'line-width': 1.5, 'line-dasharray': [4, 3], 'line-opacity': drawn },
    },
    {
      id: 'sketch-river', type: 'line', source: SKETCH, filter: ['==', ['get', 'kind'], 'river'],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': c.water, 'line-width': metres(riverM), 'line-opacity': drawn },
    },

    {
      id: 'green', type: 'fill', source: TILES, 'source-layer': 'landcover', filter: isClass('grass', 'wood', 'farmland', 'wetland'),
      paint: { 'fill-color': c.park, 'fill-opacity': byZoom([[9, 0.45], [14, 0.8]], 1), 'fill-antialias': false },
    },
    { id: 'park', type: 'fill', source: TILES, 'source-layer': 'park', paint: { 'fill-color': c.park, 'fill-antialias': false } },
    {
      id: 'stream', type: 'line', source: TILES, 'source-layer': 'waterway', minzoom: 11, filter: surface,
      paint: { 'line-color': c.water, 'line-width': byZoom([[11, 0.6], [14, 2], [18, 9]]) },
    },
    { id: 'water', type: 'fill', source: TILES, 'source-layer': 'water', filter: surface, paint: { 'fill-color': c.water } },
    {
      id: 'square', type: 'fill', source: TILES, 'source-layer': 'transportation', minzoom: 13,
      filter: ['all', ['==', ['geometry-type'], 'Polygon'], isClass('path', 'pier')],
      paint: { 'fill-color': c.roadPath },
    },
    {
      id: 'building', type: 'fill', source: TILES, 'source-layer': 'building', minzoom: 14,
      paint: { 'fill-color': c.building, 'fill-opacity': byZoom([[14, 0], [15, 1]], 1) },
    },
    {
      id: 'path', type: 'line', source: TILES, 'source-layer': 'transportation', minzoom: 14.5,
      filter: ['all', isLine, surface, isClass('path', 'track')],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': c.roadPath, 'line-width': byZoom([[14.5, 0.8], [17, 4], [19, 10]]) },
    },
    ...roads,
    {
      id: 'rail', type: 'line', source: TILES, 'source-layer': 'transportation', minzoom: 12,
      filter: ['all', isLine, surface, isClass('rail', 'transit')],
      paint: { 'line-color': c.rail, 'line-width': byZoom([[12, 0.7], [16, 1.6], [19, 3]]) },
    },
    {
      id: 'street-name', type: 'symbol', source: TILES, 'source-layer': 'transportation_name', minzoom: 14.5,
      layout: {
        'symbol-placement': 'line', 'symbol-spacing': 320, 'text-field': ['get', 'name'], 'text-font': street,
        'text-size': byZoom([[14.5, 11], [18, 15]], 1), 'text-max-angle': 30, 'text-padding': 6,
      },
      paint: { 'text-color': c.labelStreet, ...halo },
    },
    {
      id: 'water-name', type: 'symbol', source: TILES, 'source-layer': 'waterway', minzoom: 12, filter: isClass('river'),
      layout: {
        'symbol-placement': 'line', 'symbol-spacing': 500, 'text-field': ['get', 'name'], 'text-font': street,
        'text-size': 13, 'text-letter-spacing': 0.14, 'text-max-angle': 30,
      },
      paint: { 'text-color': c.labelWater, 'text-halo-color': c.water, 'text-halo-width': 1 },
    },

    place(FOG_BELOW, ['quarter', 'neighbourhood', 'village', 'hamlet'], [[13, 12], [17, 16]], 13, 17),
    place('place-big', ['suburb', 'town', 'borough'], [[11, 12], [15, 18]], 10.5, 16),
    place('place-city', ['city'], [[6, 14], [10, 22]], 5, 10.5),
    {
      id: 'sketch-place', type: 'symbol', source: SKETCH, minzoom: 10.5, maxzoom: 17,
      filter: ['all', ['==', ['get', 'kind'], 'place'], ['any', ['get', 'big'], ['>=', ['zoom'], 12.5]]],
      layout: {
        visibility: sketch ? 'visible' : 'none', 'text-field': ['get', 'name'], 'text-font': district, 'text-transform': caps,
        'text-size': byZoom([[11, 12], [15, 18]], 1), 'text-max-width': 7, 'text-letter-spacing': 0.02,
        'symbol-sort-key': ['case', ['get', 'big'], 0, 1],
      },
      paint: { 'text-color': c.labelDistrict, ...halo },
    },

    {
      id: 'route-edge', type: 'line', source: ROUTE, layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': c.routeEdge, 'line-width': 7 },
    },
    {
      id: 'route-real', type: 'line', source: ROUTE, filter: ['==', ['get', 'kind'], 'walk'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': c.route, 'line-width': 4 },
    },
    {
      // Dashed: nobody walks through buildings, and the line should say so itself.
      id: 'route-straight', type: 'line', source: ROUTE, filter: ['==', ['get', 'kind'], 'straight'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': c.route, 'line-width': 4, 'line-dasharray': [0.1, 2] },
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
      [ROUTE]: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    },
    layers: layers(options),
  };
}
