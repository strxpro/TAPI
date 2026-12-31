/** What was already said about a new venue. Kept on the phone after every step, so nothing is typed twice. */
import type { BizVenue, Id, VenueKind, VenueProof, WeekHours } from '../../api/contract';
import { storage } from '../../feel/bridge';

const KEY = 'biz.start.draft';
export type StepName = 'intro' | 'find' | 'code' | 'kind' | 'address' | 'pin' | 'hours' | 'contact' | 'proof' | 'terms' | 'already';

export interface Draft {
  step: StepName;
  name: string;
  kind: VenueKind | null;
  address: string;
  at: { lat: number; lng: number } | null;
  /** The venue on the server: made after the pin, or the one that is being claimed. */
  venueId: Id | null;
  /** Asks for a venue that is on the list, instead of adding one. */
  claim: boolean;
  week: WeekHours;
  phone: string;
  message: string;
  /** The document already sent to the server, by its address there. */
  proof: string | null;
  /** How we may check that the venue is theirs. */
  proofBy: VenueProof;
  /** The tax number, as it was typed. Not required. */
  nip: string;
  /** Whose draft it is: another person on this phone starts clean. */
  me: Id;
}

const USUAL = [{ open: '10:00', close: '20:00' }];
export const emptyDraft = (me: Id): Draft => ({
  step: 'intro', name: '', kind: null, address: '', at: null, venueId: null, phone: '', message: '', me, claim: false, proof: null, proofBy: 'phone', nip: '',
  week: { 1: USUAL, 2: USUAL, 3: USUAL, 4: USUAL, 5: USUAL, 6: USUAL, 7: USUAL },
});

export function loadDraft(me: Id): Draft {
  try {
    const kept = JSON.parse(storage.get(KEY) ?? 'null') as Partial<Draft> | null;
    if (kept && kept.me === me) return { ...emptyDraft(me), ...kept };
  } catch {
    // An older shape: start clean.
  }
  return emptyDraft(me);
}
export const keepDraft = (draft: Draft | null): void => void storage.set(KEY, draft && JSON.stringify(draft));

/** Back to a venue the server already knows: a sketch, or one to be corrected. */
export function draftOf(venue: BizVenue, me: Id, step?: StepName): Draft {
  const hours = Object.values(venue.week).some((day) => day.length);
  return {
    ...emptyDraft(me), step: step ?? (venue.done.hours ? 'contact' : 'hours'), name: venue.name, kind: venue.kind, address: venue.address,
    at: { lat: venue.lat, lng: venue.lng }, venueId: venue.id, phone: venue.phone ?? '', ...(hours && { week: venue.week }),
  };
}
