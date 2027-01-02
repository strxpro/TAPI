/**
 * Sheets: what slides over a screen and goes away. They lie on their own stack above every tab.
 *
 *   sheets.open('report', { target: 'venue', targetId });           nobody waits, survives a restart of the view
 *   const booking = await sheets.ask('book', { venueId });          the answer, or `undefined` when dismissed
 *
 * Inside the sheet `close(result)` answers, `close()` dismisses. Back, a pull down and going to another
 * screen dismiss too. The component registers in the feature's index.tsx, next to the routes.
 */
import type { ComponentType } from 'react';
import type { DateKey, Id, ReportReason, ReportTarget } from '../api/contract';
import type { DocId } from '../legal';
import type { ParamArgs } from './routes';
import type { Router } from './router';
import type { Trial } from './trial';

type None = Record<never, never>;

/** Why an account is needed: the sheet says it in one sentence. */
export type GateReason = 'points' | 'coupon' | 'booking' | 'save' | 'crew' | 'review' | 'plan' | 'venue' | 'panel' | 'account' | 'new';

/** `result` is what `ask` resolves with. Add your own the same way as routes. */
export interface SheetMap {
  /** E-mail → 6 digits → terms on the first visit. Answers true once both are done. Opened by `gate`. */
  'sign-in': { params: { reason: GateReason }; result: true };
  /** Signed in already, the terms are new or not accepted yet. Opened by `gate`. */
  terms: { params: { reason: GateReason }; result: true };
  search: { params: { q?: string }; result: void };
  offer: { params: { offerId: Id; venueId: Id }; result: { claimId: Id } };
  book: { params: { venueId: Id; date?: DateKey }; result: { bookingId: Id } };
  /** Types the 8 characters from a stand by hand. */
  'type-code': { params: None; result: { code: string } };
  report: { params: { target: ReportTarget; targetId: Id; /** Already chosen for the person. */ reason?: ReportReason }; result: void };
  /** Changes the world, and in the demo the person. */
  worlds: { params: None; result: void };
  language: { params: None; result: void };
  /** A legal document, whole, over any screen of any world. `section`: the part to open at. */
  legal: { params: { doc: DocId; section?: string }; result: void };
  /** What "Pokaz" means, and the switch of sample people. The shell's own. */
  demo: { params: None; result: void };
  /** What „Sprawdź płynność” has measured. The shell's own. */
  smooth: { params: Trial; result: void };
  /** The panel of the person, see cards.ts: open it with `openPanel(card)`. The shell's own. */
  me: { params: None; result: void };
}

export type SheetName = keyof SheetMap;
export type SheetParams<N extends SheetName> = SheetMap[N]['params'];
export type SheetResult<N extends SheetName> = SheetMap[N]['result'];

export interface SheetProps<N extends SheetName> {
  params: SheetParams<N>;
  entryKey: string;
  active: boolean;
  /** With a value: the answer. Without: dismissed. */
  close: (result?: SheetResult<N>) => void;
}
export type SheetScreen<N extends SheetName> = ComponentType<SheetProps<N>>;

export class Sheets {
  #waiting = new Map<string, (result: unknown) => void>();

  constructor(private readonly router: Router) {
    router.subscribe(() => this.#answerClosed());
  }

  /** Nobody waits for it, so it may come back after the system restarts the view. Returns its key. */
  open<N extends SheetName>(name: N, ...[params]: ParamArgs<SheetParams<N>>): string {
    return this.router.openSheet(name, params ?? {}, { restore: true });
  }

  /** The next step in place of the sheet on top, without a second layer. */
  replace<N extends SheetName>(name: N, ...[params]: ParamArgs<SheetParams<N>>): string {
    return this.router.openSheet(name, params ?? {}, { restore: true, replace: true });
  }

  /** `restore`: worth showing again after a restart, even though nobody will hear the answer. */
  ask<N extends SheetName>(name: N, params: SheetParams<N>, options: { restore?: boolean } = {}): Promise<SheetResult<N> | undefined> {
    return new Promise((resolve) => {
      const key = this.router.openSheet(name, params, { restore: options.restore ?? false });
      const others = this.#waiting.get(key);
      this.#waiting.set(key, (result) => {
        others?.(result);
        resolve(result as SheetResult<N> | undefined);
      });
    });
  }

  close(key: string, result?: unknown): void {
    const answer = this.#waiting.get(key);
    // An answer counts at once; a dismissal only when the sheet is really gone (a finger may catch it).
    if (answer && result !== undefined) {
      this.#waiting.delete(key);
      answer(result);
    }
    this.router.closeSheet(key);
  }

  #answerClosed(): void {
    if (!this.#waiting.size) return;
    const { nav, transition } = this.router.snapshot();
    const alive = new Set([...nav.sheets, ...(transition?.before.sheets ?? []), ...(transition?.after.sheets ?? [])].map(({ key }) => key));
    for (const [key, answer] of [...this.#waiting]) {
      if (alive.has(key)) continue;
      this.#waiting.delete(key);
      answer(undefined);
    }
  }
}
