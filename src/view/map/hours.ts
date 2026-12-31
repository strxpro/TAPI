/** The town in the light of its hour. Kept apart from the colours themselves: the first screen of the app does without it. */
import { GUEST_DARK, GUEST_LIGHT, type MapColors } from './colors';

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

/** The light of the town on a screen: a dark one has the night, a light one the hour it is there. At night it keeps the evening, so the dark letters over it can be read. */
export function lightOver(at: { lat: number; lng: number }, theme: 'light' | 'dark', now = new Date()): MapColors {
  const hour = theme === 'dark' ? 'night' : hourAt(at, now);
  return HOURS[theme === 'light' && hour === 'night' ? 'dusk' : hour];
}
