import 'server-only';
import type { DemoApi } from '@tapi/api/demo/engine';
import { createEngine } from '@tapi/api/demo/engine';
import { VENUES } from '@tapi/api/demo/seed/venues';
import { LISTED } from '@tapi/assets/lokale/spis';
import { keepListed } from '@/lib/media';
import type { SiteData } from './types';

/*
 * Without a database the site shows the sample city of the app: the same rules on the same invented places.
 * It lives in the memory of the server and nobody can write to it from here. Every page says that it is a
 * demo and stays out of search engines.
 */

const HOUR = 3_600_000;
let engine: { at: number; api: Promise<DemoApi> } | null = null;

/** Sample events are counted from "today", so the city is built again from time to time. */
function city(): Promise<DemoApi> {
  if (!engine || Date.now() - engine.at > 6 * HOUR) {
    const memory = new Map<string, string>();
    const storage = {
      get: (key: string) => memory.get(key) ?? null,
      set: (key: string, value: string | null) => void (value === null ? memory.delete(key) : memory.set(key, value)),
    };
    const pictures = Promise.all(Object.values(LISTED).map(async (town) => keepListed((await town.read()).default.files)));
    engine = { at: Date.now(), api: pictures.then(() => createEngine({ storage })) };
  }
  return engine.api;
}

export const demo: SiteData = {
  mode: 'demo',
  read: async (method, args) => (await city()).call(method, args),
};

export const sampleCode = (slug: string): string | null => VENUES.find((venue) => venue.name.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/\p{Mn}/gu, '') === slug)?.code ?? null;
