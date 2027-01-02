/** Decisions of the native shell that need no phone, so they are tested without one. */
import type { FeelSettings, Locale, LocationResult, Opened, Permission, Theme } from './protocol';

/** What the shell itself has to know before the view starts. */
export interface Prefs {
  locale: Locale | null;
  theme: Theme;
  feel: FeelSettings;
}
export const DEFAULT_PREFS: Prefs = { locale: null, theme: 'system', feel: { haptics: true, sounds: true } };

/** A damaged record costs the settings, never the start of the app: "Spróbuj ponownie" would read it again. */
export function readPrefs(saved: string): Prefs {
  let value: unknown;
  try {
    value = JSON.parse(saved);
  } catch {
    return DEFAULT_PREFS;
  }
  if (typeof value !== 'object' || value === null) return DEFAULT_PREFS;
  const { locale, theme, feel } = value as Record<string, unknown>;
  const { haptics, sounds } = (typeof feel === 'object' && feel !== null ? feel : {}) as Record<string, unknown>;
  return {
    locale: locale === 'pl' || locale === 'en' || locale === 'it' ? locale : null,
    theme: theme === 'light' || theme === 'dark' ? theme : 'system',
    feel: { haptics: haptics !== false, sounds: sounds !== false },
  };
}

/**
 * Why there will be no position. An iPhone with location switched off for the whole phone also says "refused",
 * and the settings of the app do not help there: the switch of the phone comes first.
 */
export function placeRefusal(servicesOn: boolean, allowed: Permission): LocationResult | null {
  if (!servicesOn) return { status: 'off' };
  return allowed === 'granted' ? null : { status: 'denied', permission: allowed };
}

/** So long after it was handed over a link may still have gone to a view that was already dead. */
const DOUBTFUL_MS = 4000;

/**
 * Links and tapped notifications on their way to the view. The phone kills the page of a sleeping app and says
 * so only after waking it, so what was tapped may have been handed to nobody. Then it is delivered once more.
 */
export class Mailbox<E = Opened> {
  #waiting: E[] = [];
  #sent: { event: E; at: number }[] = [];

  /** Before the view listens. */
  keep(event: E): void {
    this.#waiting.push(event);
  }
  handedOver(event: E, now: number): void {
    this.#sent = [...this.#sent.filter(({ at }) => now - at < DOUBTFUL_MS), { event, at: now }];
  }
  /** The view is gone: what it was given a moment ago waits for the next one. */
  viewLost(now: number): void {
    this.#waiting.unshift(...this.#sent.filter(({ at }) => now - at < DOUBTFUL_MS).map(({ event }) => event));
    this.#sent = [];
  }
  /** Everything that waits; the caller hands it over. */
  take(): E[] {
    return this.#waiting.splice(0);
  }
}

/** Does a notification lead to this conversation? An evening is a conversation with the number of its room. */
export function isFromTalk(link: unknown, talkId: string): boolean {
  if (typeof link !== 'object' || link === null) return false;
  const { talkId: talk, roomId: room } = link as Record<string, unknown>;
  return talk === talkId || room === talkId;
}

/** Touch and sound cross the bridge at most this often, ms: every one of them stops the view for a moment. */
export const FEEL_EVERY = 60;

interface PacerParts<T> {
  send(thing: T): void;
  now(): number;
  wait(ms: number, then: () => void): void;
  /** Two things wait for one place: does the newer one take it? */
  outranks(newer: T, older: T): boolean;
}

/** Lets the first through at once; of those that come right after it one waits for its turn and the rest are left out. */
export class Pacer<T> {
  #last = -Infinity;
  #held: { thing: T } | null = null;
  #waiting = false;

  constructor(private readonly every: number, private readonly parts: PacerParts<T>) {}

  offer(thing: T): void {
    const left = this.#last + this.every - this.parts.now();
    if (left <= 0 && !this.#held) return this.#send(thing);
    if (!this.#held || this.parts.outranks(thing, this.#held.thing)) this.#held = { thing };
    if (this.#waiting) return;
    this.#waiting = true;
    this.parts.wait(Math.max(0, left), () => {
      this.#waiting = false;
      const held = this.#held;
      this.#held = null;
      if (held) this.#send(held.thing);
    });
  }
  /** What waits is not wanted any more. */
  forget(): void {
    this.#held = null;
  }
  /** Something else has just gone through the same door. */
  passed(): void {
    this.#last = this.parts.now();
  }

  #send(thing: T): void {
    this.passed();
    this.parts.send(thing);
  }
}
