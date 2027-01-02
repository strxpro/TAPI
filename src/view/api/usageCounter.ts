/**
 * What is used in TAPI, as plain numbers: „the map was opened 3 times”. Nobody is in it: no account, no number of the phone, no
 * time of the day, no venue and no name of anything that was looked at. The day and the rest is the server's work.
 */
import { USAGE } from '../config/business';
import type { UsageAct, UsageLine, UsageScreen, UsageStep } from './contract';
import { NOTE, type Notes } from './storage';

type At = UsageScreen | UsageStep;
const OFF = 'no';

export class UsageCounter {
  #counts = new Map<string, UsageLine>();
  #going = false;
  constructor(
    private readonly notes: Notes,
    private readonly tell: (lines: UsageLine[]) => Promise<unknown>,
  ) {}

  /** „Pomagaj ulepszać TAPI” on this phone. */
  get on(): boolean {
    return this.notes.get(NOTE.usage) !== OFF;
  }
  /** Switched off: what was counted and not sent yet is forgotten too. */
  turn(on: boolean): void {
    if (!on) this.#counts.clear();
    void Promise.resolve(this.notes.set(NOTE.usage, on ? null : OFF)).catch(() => {});
  }
  get waiting(): number {
    return this.#counts.size;
  }

  add(at: At, act: UsageAct, n = 1): void {
    if (!this.on) return;
    const line = this.#counts.get(`${at} ${act}`);
    if (line) line.n = Math.min(USAGE.most, line.n + n);
    else this.#counts.set(`${at} ${act}`, { at, act, n: Math.min(USAGE.most, n) });
  }

  /** One parcel with everything so far. Never throws and nobody waits for it; what did not go waits for the next one. */
  async send(): Promise<void> {
    if (this.#going || !this.#counts.size) return;
    this.#going = true;
    const lines = [...this.#counts.values()].slice(0, USAGE.lines);
    for (const { at, act } of lines) this.#counts.delete(`${at} ${act}`);
    try {
      await this.tell(lines);
    } catch {
      for (const { at, act, n } of lines) this.add(at, act, n);
    } finally {
      this.#going = false;
    }
  }
}
