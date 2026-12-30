/**
 * THE ONLY FILE THE OWNER FILLS IN. Everything the documents say about the company comes from here.
 *
 * `''` = not known yet: the documents then show a visible placeholder and `node src/view/legal/check.mjs`
 * lists it. Never type an example company, tax number or address here, not even for a moment.
 * What each field means, in plain Polish: docs/prawo/DO-UZUPELNIENIA.md.
 */

import type { L10n } from '../api/contract';
import type { DocId } from './types';

export interface Operator {
  /** Full name of the company, for a sole trader with the first and last name. */
  name: string;
  /** Where it is registered: "CEIDG" or "KRS 0000000000, …". */
  register: string;
  nip: string;
  /** Street, number, post code, city. */
  address: string;
  /** For everything: questions, complaints, personal data. */
  email: string;
  phone: string;
  /** Reports of illegal content and appeals (single contact point of the Digital Services Act). May be the same as `email`. */
  reportsEmail: string;

  /** Where the Supabase project stands, for example the city and the country of its region. */
  databaseRegion: string;
  /** Who delivers the e-mails with the 6-digit code. */
  emailProvider: string;
  /** Whose server the map comes from. */
  mapProvider: string;
  /** Only when the flag `menu_scan` is on: who reads the photo of the menu. */
  menuScanProvider: string;

  /** How long, in words the documents print after "przez": "30 dni". Decisions, not facts from the code. */
  keepBackups: L10n;
  /** Technical logs of the server: address of the connection, time, errors. Depends on the Supabase plan. */
  keepLogs: L10n;
  /** Reports, decisions with their reasons, complaints and the audit log. */
  keepCases: L10n;
  /** The document and the phone sent to prove that a venue is yours, counted from the decision. */
  keepVenueProof: L10n;
}

const EMPTY: L10n = { pl: '', en: '', it: '' };

export const OPERATOR: Operator = {
  name: '',
  register: '',
  nip: '',
  address: '',
  email: '',
  phone: '',
  reportsEmail: '',
  databaseRegion: '',
  emailProvider: '',
  mapProvider: '',
  menuScanProvider: '',
  keepBackups: EMPTY,
  keepLogs: EMPTY,
  keepCases: EMPTY,
  keepVenueProof: EMPTY,
};

/**
 * A document that a lawyer has accepted. `fingerprint` is printed by check.mjs; when a word or a number of the
 * document changes later, the check says that the accepted text is no longer the one in the app.
 */
export const APPROVED: Partial<Record<DocId, { version: string; fingerprint: string; by: string; on: string }>> = {};

/** What stands in the text while a field is empty, and in the list of missing things. */
export const FIELD_NAMES: Record<keyof Operator, L10n> = {
  name: { pl: 'nazwa firmy', en: 'company name', it: 'nome dell’azienda' },
  register: { pl: 'rejestr i numer', en: 'register and number', it: 'registro e numero' },
  nip: { pl: 'NIP', en: 'tax number (NIP)', it: 'partita IVA (NIP)' },
  address: { pl: 'adres firmy', en: 'company address', it: 'indirizzo dell’azienda' },
  email: { pl: 'adres e-mail', en: 'e-mail address', it: 'indirizzo e-mail' },
  phone: { pl: 'telefon', en: 'phone number', it: 'telefono' },
  reportsEmail: { pl: 'e-mail do zgłoszeń', en: 'e-mail for reports', it: 'e-mail per le segnalazioni' },
  databaseRegion: { pl: 'miejsce serwerów bazy', en: 'location of the database servers', it: 'sede dei server del database' },
  emailProvider: { pl: 'dostawca wysyłki e-maili', en: 'e-mail delivery provider', it: 'fornitore per l’invio delle e-mail' },
  mapProvider: { pl: 'dostawca mapy', en: 'map provider', it: 'fornitore della mappa' },
  menuScanProvider: { pl: 'dostawca odczytu menu ze zdjęcia', en: 'provider that reads the menu photo', it: 'fornitore che legge la foto del menu' },
  keepBackups: { pl: 'czas trzymania kopii zapasowych', en: 'how long backups are kept', it: 'durata dei backup' },
  keepLogs: { pl: 'czas trzymania dzienników serwera', en: 'how long server logs are kept', it: 'durata dei log del server' },
  keepCases: { pl: 'czas trzymania zgłoszeń i decyzji', en: 'how long reports and decisions are kept', it: 'durata di segnalazioni e decisioni' },
  keepVenueProof: { pl: 'czas trzymania dokumentu lokalu', en: 'how long the venue’s document is kept', it: 'durata del documento del locale' },
};

/** Fields the app can go live without. */
export const OPTIONAL: readonly (keyof Operator)[] = ['menuScanProvider'];
