import { TERMS } from '../config/business';
import type { DocId } from './types';

/** Raise a date when the document changes. Terms: in `TERMS` (the app asks again), privacy: here. */
export const LEGAL_VERSIONS: Record<DocId, string> = { terms: TERMS.guest, privacy: '2027-01-02', biz: TERMS.biz };
