import { mix } from '../theme/tokens';

/** Candy: a street is never one block of one colour. */
export interface Blocks {
  /** As one sees them from above; their sides are this and a little of `side`. */
  houses: readonly [string, string, string, string, string, string];
  side: string;
  /** Their shadow, with its own transparency. */
  shadow: string;
  /** Behind the panes, and how much of the light comes from the sky rather than from the lamp (0–1). `null`: panes that only shine. */
  panes: string;
  lit: boolean;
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
 * Kraków on fresh paper: a living river, the light green ring of Planty, warm houses with a side to them. The ice over
 * the rest is cold and blue, so that one look tells what has been found. At night the roofs turn violet and the walls under them glow
 * like lit windows; never black. Letters keep 4.5 : 1 on every one of these fields: map.test.ts.
 */
export const GUEST_LIGHT: MapColors = {
  land: '#f6f3ff',
  park: '#b4ee7a',
  meadow: '#dcf6b4',
  sand: '#ffe88f',
  water: '#4fc3ff',
  bank: '#2f9be6',
  shine: '#8fdcff',
  wall: '#f58a63',
  roofs: ['#ffc59c', '#ffdc9a', '#ffb29a'],
  blocks: {
    houses: ['#ffb3c7', '#ffd36b', '#ffa98a', '#c9b6ff', '#8fd3ff', '#fff0d6'], side: '#c2437a', shadow: 'rgba(74, 46, 130, .2)',
    panes: '#ffffff', lit: false, light: { color: '#ffffff', intensity: 0.3 },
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
  wall: '#d98a48',
  roofs: ['#4b4a86', '#5c4f8e', '#414680'],
  blocks: {
    houses: ['#8b5bd6', '#c0579f', '#5d6be0', '#7a4fc4', '#d9705f', '#4f86dd'], side: '#2a1a66', shadow: 'rgba(12, 8, 44, .42)',
    panes: '#ffdf7a', lit: true, light: { color: '#ffffff', intensity: 0.24 },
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

/** The model of the town in the first and in the last light: the ground takes the colour of the sky, in the evening windows go on. */
const DAWN: MapColors = {
  ...GUEST_LIGHT,
  land: '#fff0ea', park: '#cdec86', meadow: '#ebf2b8', water: '#6cc6ff', bank: '#459ce2', shine: '#ffd6c2', roadEdge: '#f2d5cc', waterHalo: '#ffd6c2',
  blocks: { ...GUEST_LIGHT.blocks, houses: ['#ffb4c0', '#ffd57c', '#ffab84', '#d9b8ff', '#9fd6ff', '#fff3df'], side: '#cf4f6e', shadow: 'rgba(160, 74, 96, .22)' },
};
const DUSK: MapColors = {
  ...GUEST_LIGHT,
  land: '#ffe0ec', park: '#cfe07a', meadow: '#ecdca4', sand: '#ffd38a', water: '#8794ff', bank: '#6d76f2', shine: '#ffb7d3', labelWater: '#1a0f3d', roadPath: '#fff4f8', roadEdge: '#efbfd8', rail: '#c79ccb', waterHalo: '#ffb7d3',
  blocks: {
    houses: ['#ff8db3', '#ffbf47', '#ff8f6b', '#b592ff', '#78aeff', '#ffdfc2'], side: '#8a2f8f', shadow: 'rgba(96, 30, 112, .28)',
    panes: '#fff3a6', lit: true, light: { color: '#ffffff', intensity: 0.34 },
  },
};

export type Hour = 'dawn' | 'day' | 'dusk' | 'night';
export const HOURS: Readonly<Record<Hour, MapColors>> = { dawn: DAWN, day: GUEST_LIGHT, dusk: DUSK, night: GUEST_DARK };

const RAD = Math.PI / 180;
/** How high the sun stands, degrees, to about one: enough to know when lamps go on. */
export function sunOver({ lat, lng }: { lat: number; lng: number }, now: Date): { height: number; rising: boolean } {
  const days = now.getTime() / 86_400_000 - 10_957.5;
  const anomaly = (357.53 + 0.985_600_28 * days) * RAD;
  const long = (280.46 + 0.985_647_4 * days + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RAD;
  const tilt = 23.44 * RAD;
  const [x, y] = [Math.cos(long), Math.cos(tilt) * Math.sin(long)];
  const sidereal = (280.46 + 360.985_647_37 * days + lng) * RAD;
  const angle = sidereal - Math.atan2(y, x);
  const down = Math.asin(Math.sin(tilt) * Math.sin(long));
  return { height: Math.asin(Math.sin(lat * RAD) * Math.sin(down) + Math.cos(lat * RAD) * Math.cos(down) * Math.cos(angle)) / RAD, rising: Math.sin(angle) < 0 };
}
export function hourAt(at: { lat: number; lng: number }, now: Date): Hour {
  const { height, rising } = sunOver(at, now);
  return height > 7 ? 'day' : height < -5 ? 'night' : rising ? 'dawn' : 'dusk';
}

/** How much of the city the ice hides: its colours go out, its streets and houses can still be found. */
export const VEIL = { light: 0.7, dark: 0.68 } as const;

/** What stands there before the first street is drawn: the land, seen through the ice when there is any. */
export function groundUnder({ land, fog }: MapColors, fogOpacity: number | null): string {
  return fogOpacity === null || fogOpacity <= 0 ? land : mix(land, fog, fogOpacity);
}
