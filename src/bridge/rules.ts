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
export class Mailbox {
  #waiting: Opened[] = [];
  #sent: { event: Opened; at: number }[] = [];

  /** Before the view listens. */
  keep(event: Opened): void {
    this.#waiting.push(event);
  }
  handedOver(event: Opened, now: number): void {
    this.#sent = [...this.#sent.filter(({ at }) => now - at < DOUBTFUL_MS), { event, at: now }];
  }
  /** The view is gone: what it was given a moment ago waits for the next one. */
  viewLost(now: number): void {
    this.#waiting.unshift(...this.#sent.filter(({ at }) => now - at < DOUBTFUL_MS).map(({ event }) => event));
    this.#sent = [];
  }
  /** Everything that waits; the caller hands it over. */
  take(): Opened[] {
    return this.#waiting.splice(0);
  }
}

/** Does a notification lead to this conversation? An evening is a conversation with the number of its room. */
export function isFromTalk(link: unknown, talkId: string): boolean {
  if (typeof link !== 'object' || link === null) return false;
  const { talkId: talk, roomId: room } = link as Record<string, unknown>;
  return talk === talkId || room === talkId;
}
