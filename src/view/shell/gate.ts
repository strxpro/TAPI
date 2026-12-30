/**
 * "An account is needed": asks for it once and then finishes what the person was doing.
 *
 *   const claim = await gate.run('coupon', () => api.call('coupons.claim', { offerId }));
 *   if (claim === undefined) return;      // closed the sheet: nothing happened, say nothing
 *
 * Screens that use `useMutation` need not call it: the data client says "session needed" by itself
 * (`listen`), waits, and repeats the call. Everything that waits is let go together, in order.
 */
import { isApiError, type Session } from '../api/contract';
import type { GateReason, Sheets } from './sheets';

export type Lack = 'session' | 'terms';

/** What the data client hands over when a call was refused with `not_signed_in` or `not_allowed: terms`. */
export interface SessionNeed {
  lack: Lack;
  reason?: GateReason;
  /** There is an account now: call again. */
  resume(): void;
  /** The person said no. */
  cancel(): void;
}

/** What is missing, read from an error of `api.call`. */
export function lackIn(error: unknown): Lack | null {
  if (isApiError(error, 'not_signed_in')) return 'session';
  if (isApiError(error, 'not_allowed') && error.details.reason === 'terms') return 'terms';
  return null;
}

export class Gate {
  #asking: Promise<boolean> | null = null;
  #session: Session | undefined;

  constructor(private readonly sheets: Sheets) {}

  setSession(session: Session | undefined): void {
    this.#session = session;
  }

  /** What stands in the way right now. `null` also while the session is not known: the server will say. */
  lack(): Lack | null {
    if (!this.#session) return null;
    if (!this.#session.me) return 'session';
    return this.#session.me.termsAccepted ? null : 'terms';
  }

  /** Opens the right sheet. True once the account is ready. Asked twice at once, it shows one sheet. */
  async ask(reason: GateReason, lack: Lack = this.lack() ?? 'session'): Promise<boolean> {
    if (this.#asking) return this.#asking;
    // The person may leave for the mail app to read the code; the sheet has to be there afterwards.
    const answer = this.sheets.ask(lack === 'session' ? 'sign-in' : 'terms', { reason }, { restore: true }).then((done) => done === true);
    this.#asking = answer;
    try {
      return await answer;
    } finally {
      this.#asking = null;
    }
  }

  /**
   * Does `action`, asking for an account before it (when we know there is none) or after the server
   * refused. `undefined` = the person closed the sheet. Any other error passes through.
   */
  async run<T>(reason: GateReason, action: () => Promise<T> | T): Promise<T | undefined> {
    const known = this.lack();
    if (known && !(await this.ask(reason, known))) return undefined;
    // Signing in can uncover the next gap, new terms. Each is asked for once.
    const asked = new Set<Lack>();
    for (;;) {
      try {
        return await action();
      } catch (error) {
        const lack = lackIn(error);
        if (!lack || asked.has(lack)) throw error;
        asked.add(lack);
        if (!(await this.ask(reason, lack))) return undefined;
      }
    }
  }

  /** Connects the data client: `gate.listen((need) => client.onSessionNeeded(need))`. */
  listen(subscribe: (listener: (need: SessionNeed) => void) => () => void): () => void {
    return subscribe((need) => {
      void this.ask(need.reason ?? 'account', need.lack).then((ready) => (ready ? need.resume() : need.cancel()));
    });
  }
}
