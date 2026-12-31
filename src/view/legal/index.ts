/**
 * Legal texts. Drafts for a lawyer until `APPROVED` in operator.ts says otherwise.
 *
 *   const doc = getLegalDoc('terms', locale);           // title, validFrom, short, sections
 *   for (const part of legalParts(paragraph)) …          // plain text, links, visible empty fields
 */

export { CONSENTS, DOC_NAMES, LIST_NOTES, type Consent, type ConsentId } from './consents';
export {
  getLegalDoc, isApproved, isTable, legalFingerprint, legalParts, legalPlainText, missingFields, validFrom, type LegalOptions, type LegalPart,
} from './docs';
export { APPROVED, OPERATOR, type Operator } from './operator';
export type { Block, DocId, LegalDoc, Section, Table } from './types';
export { LEGAL_VERSIONS } from './versions';
