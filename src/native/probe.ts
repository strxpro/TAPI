import * as Device from 'expo-device';
import type { Probe } from '../bridge/protocol';

/** As good as the first line of ours: `App.tsx` loads this file before the shell. */
const born = Date.now();
/** As many openings of the camera as „Sprawdź płynność” shows. */
const KEPT = 5;
const MB = 1024 * 1024;

let startMs: number | null = null;
let scans: Probe['scans'] = [];
/** When the finger asked for the scanner that is open now. */
let asked = 0;

/** What the script of the phone holds. Hermes says it, and no type knows about it. */
function scriptMemory(): number | null {
  const { HermesInternal } = globalThis as { HermesInternal?: { getInstrumentedStats?: () => Record<string, unknown> } };
  const bytes = HermesInternal?.getInstrumentedStats?.()['js_heapSize'];
  return typeof bytes === 'number' ? Math.round(bytes / MB) : null;
}

export const probe = {
  started() {
    startMs ??= Date.now() - born;
  },
  /** The screen of the scanner is there. `at` comes from the view, whose clock is the same one. */
  screen(at: number | undefined, warm: boolean) {
    const now = Date.now();
    asked = at !== undefined && at <= now ? at : now;
    scans = [{ screenMs: now - asked, pictureMs: null, warm }, ...scans].slice(0, KEPT);
  },
  /** The phone says it only for a camera started anew. */
  picture() {
    const [last] = scans;
    if (last && !last.warm) last.pictureMs ??= Date.now() - asked;
  },
  read: (): Probe => ({
    startMs,
    scans,
    phoneMb: Device.totalMemory === null ? null : Math.round(Device.totalMemory / MB),
    scriptMb: scriptMemory(),
    model: Device.modelName,
    system: Device.osName && `${Device.osName} ${Device.osVersion ?? ''}`.trim(),
  }),
};
