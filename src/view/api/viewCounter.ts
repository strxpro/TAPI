/** Openings of a venue card for „Wyświetlenia wizytówki”: once a day per venue from one phone, and nothing about who. */
import type { Id } from './contract';
import { NOTE, readNote, type Notes } from './storage';
import { venueToday } from './time';

export class ViewCounter {
  /** Cards being told about right now: a screen may ask twice in one moment. */
  #going = new Set<Id>();
  constructor(
    private readonly notes: Notes,
    private readonly tell: (venueId: Id) => Promise<unknown>,
    private readonly today: () => string = () => venueToday(Date.now()),
  ) {}

  #told(): Id[] {
    const note = readNote(this.notes, NOTE.views) as { date?: unknown; ids?: unknown } | null;
    return note?.date === this.today() && Array.isArray(note.ids) ? note.ids.filter((id): id is Id => typeof id === 'string') : [];
  }

  /** Never throws and never waits: a counter that did not work is no reason to say anything to the guest. */
  async count(venueId: Id): Promise<void> {
    if (this.#going.has(venueId) || this.#told().includes(venueId)) return;
    this.#going.add(venueId);
    try {
      await this.tell(venueId);
      void Promise.resolve(this.notes.set(NOTE.views, JSON.stringify({ date: this.today(), ids: [...this.#told(), venueId] }))).catch(() => {});
    } catch {
      // Without a connection the next opening tries again.
    } finally {
      this.#going.delete(venueId);
    }
  }
}
