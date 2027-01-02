import { mix } from '../theme/tokens';

/** One calm colour for all houses: it is the same from far and from close, and the pins are what calls. */
export interface Blocks {
  /** From above, and what the light of MapLibre makes of it on a side: the maps drawn without it paint the same. */
  house: string;
  side: string;
  /** Their shadow, with its own transparency. */
  shadow: string;
  light: { color: string; intensity: number };
}

/** Everything the map paints on its canvas. Pins and labels are HTML: custom properties in map.css. */
export interface MapColors {
  land: string;
  /** Parks and gardens in full; meadows, woods and banks more quietly. */
  park: string;
  meadow: string;
  /** Beaches. */
  sand: string;
  /** The river, the darker line of its banks and the light that runs along the middle of it. */
  water: string;
  bank: string;
  shine: string;
  /** A house: the side one sees from the south, and three roofs, so that a street is never one block. */
  wall: string;
  roofs: readonly [string, string, string];
  /** The model: houses as painted blocks, and what they throw on the ground. */
  blocks: Blocks;
  /** Motorways and main roads, then ordinary streets, then paths and squares for walking. */
  roadMain: string;
  roadStreet: string;
  roadPath: string;
  /** The thin edge of roads. The same as `land` = no edge. */
  roadEdge: string;
  rail: string;
  /** Names of districts, of streets, of water, and what lies behind the names (behind those of water: the water itself). */
  labelDistrict: string;
  labelStreet: string;
  labelWater: string;
  labelHalo: string;
  waterHalo: string;
  /** The ice over everything that is still to be found: the plate, its cracks and the side one sees where it ends. */
  fog: string;
  crack: string;
  iceSide: string;
  /** Steps of the guest. */
  trail: string;
  route: string;
  routeEdge: string;
}

/**
 * Kraków on fresh paper: a living river, the light green ring of Planty, pale houses with a side to them. The ice over
 * the rest is cold and blue, so that one look tells what has been found. At night the houses turn violet,
 * never black. Letters keep 4.5 : 1 on every one of these fields: map.test.ts.
 */
export const GUEST_LIGHT: MapColors = {
  land: '#f6f3ff',
  park: '#b4ee7a',
  meadow: '#dcf6b4',
  sand: '#ffe88f',
  water: '#4fc3ff',
  bank: '#2f9be6',
  shine: '#8fdcff',
  wall: '#cbbdf0',
  roofs: ['#ebe3ff', '#ebe3ff', '#ebe3ff'],
  blocks: {
    house: '#ebe3ff', side: '#cbbdf0', shadow: 'rgba(74, 46, 130, .16)', light: { color: '#ffffff', intensity: 0.2 },
  },
  roadMain: '#ffffff',
  roadStreet: '#ffffff',
  roadPath: '#fdfbff',
  roadEdge: '#ddd6f2',
  rail: '#c3bade',
  labelDistrict: '#1c1626',
  labelStreet: '#40364f',
  labelWater: '#052f52',
  labelHalo: '#ffffff',
  waterHalo: '#8fdcff',
  fog: '#a9d0f2',
  crack: '#ffffff',
  iceSide: '#2f78b8',
  trail: '#2c36f0',
  route: '#1c1626',
  routeEdge: '#ffffff',
};

export const GUEST_DARK: MapColors = {
  land: '#251f45',
  park: '#2f4f8a',
  meadow: '#2b3a6c',
  sand: '#7a6a4e',
  water: '#1a5fa8',
  bank: '#16477e',
  shine: '#2a75be',
  wall: '#40377f',
  roofs: ['#5a4fa6', '#5a4fa6', '#5a4fa6'],
  blocks: {
    house: '#5a4fa6', side: '#40377f', shadow: 'rgba(12, 8, 44, .42)', light: { color: '#ffffff', intensity: 0.24 },
  },
  roadMain: '#5a6c9c',
  roadStreet: '#3a4a74',
  roadPath: '#2b3a5e',
  roadEdge: '#15213a',
  rail: '#435585',
  labelDistrict: '#f1f7ff',
  labelStreet: '#dbe8ff',
  labelWater: '#ffffff',
  labelHalo: '#111c33',
  waterHalo: '#16477e',
  fog: '#4a6ea9',
  crack: '#a9cbff',
  iceSide: '#14213f',
  trail: '#ff9ec4',
  route: '#ffe27a',
  routeEdge: '#111c33',
};

/** How much of the city the ice hides: its colours go out, its streets and houses can still be found. */
export const VEIL = { light: 0.7, dark: 0.68 } as const;

/** What stands there before the first street is drawn: the land, seen through the ice when there is any. */
export function groundUnder({ land, fog }: MapColors, fogOpacity: number | null): string {
  return fogOpacity === null || fogOpacity <= 0 ? land : mix(land, fog, fogOpacity);
}
