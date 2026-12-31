import type { DateKey, HHmm, Id } from '../../api/contract';

export interface TableDraft {
  venueId: Id;
  date: DateKey;
  party: number;
  time: HHmm | null;
  /** The booking that gives way to the new one. */
  instead?: Id;
}
let draft: TableDraft | null = null;

/** What was already chosen on the page of the venue: the sheet begins there and nobody chooses twice. */
export const startFrom = (next: TableDraft): void => void (draft = next);
export const draftFor = (venueId: Id): TableDraft | null => (draft?.venueId === venueId ? draft : null);
/** Once the sheet is gone. Not while it is drawn: React may draw it twice. */
export const dropDraft = (): void => void (draft = null);
