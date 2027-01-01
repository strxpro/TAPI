/**
 * Short texts next to a switch or before the phone's own question. Each stands alone: one thing, one decision.
 *
 *  - `required`: without it the account or the venue cannot be opened. Never ticked in advance either.
 *  - `optional`: a real consent. Off by default, never joined with another one, taken back in the same place.
 *  - `explain`: no legal consent, a sentence before the phone asks. Refusing must leave the rest working.
 *
 * `version` changes with the meaning, not with a comma. Old answers do not count for a new version.
 */

import { LIMITS, ROOM, TERMS } from '../config/business';
import type { L10n } from '../api/contract';
import type { DocId } from './types';

export type ConsentId =
  | 'terms' | 'age' | 'offers'
  | 'biz_terms' | 'biz_authority'
  | 'camera' | 'location' | 'notifications' | 'photo_public' | 'photo_room';

export interface Consent {
  id: ConsentId;
  kind: 'required' | 'optional' | 'explain';
  version: string;
  /** Beside the switch, or the heading of the explanation. `{doc}` is replaced with a link to `doc`. */
  label: L10n;
  /** One or two sentences below. `null` = nothing to add. */
  detail: L10n | null;
  doc: DocId | null;
}

const V1 = '2027-01-01';

export const CONSENTS: Record<ConsentId, Consent> = {
  terms: {
    id: 'terms', kind: 'required', version: TERMS.guest, doc: 'terms',
    label: { pl: 'Akceptuję {doc}', en: 'I accept the {doc}', it: 'Accetto le {doc}' },
    detail: {
      pl: 'Jak używamy Twoich danych, opisuje polityka prywatności. Jej nie trzeba akceptować, wystarczy wiedzieć, gdzie jest.',
      en: 'The privacy policy says how we use your data. You do not have to accept it, just know where to find it.',
      it: 'L’informativa sulla privacy spiega come usiamo i tuoi dati. Non devi accettarla, basta sapere dove trovarla.',
    },
  },
  age: {
    id: 'age', kind: 'required', version: V1, doc: null,
    label: { pl: `Mam skończone ${LIMITS.minAge} lat`, en: `I am ${LIMITS.minAge} or older`, it: `Ho compiuto ${LIMITS.minAge} anni` },
    detail: null,
  },
  offers: {
    id: 'offers', kind: 'optional', version: V1, doc: 'privacy',
    label: {
      pl: 'Chcę dostawać na telefon oferty TAPI i lokali',
      en: 'Send me offers from TAPI and venues on my phone',
      it: 'Voglio ricevere sul telefono le offerte di TAPI e dei locali',
    },
    detail: {
      pl: `Dobieramy je do języka, zainteresowań i lokali, w których masz stuknięcia. Najwyżej ${LIMITS.broadcastsPerWeek} w tygodniu, nigdy w nocy. Wyłączysz to w każdej chwili w ustawieniach powiadomień.`,
      en: `We match them to your language, interests and the venues you have tapped in. At most ${LIMITS.broadcastsPerWeek} a week, never at night. You can switch this off at any time in notification settings.`,
      it: `Le scegliamo in base a lingua, interessi e locali in cui hai fatto un tocco. Al massimo ${LIMITS.broadcastsPerWeek} a settimana, mai di notte. Puoi disattivarle quando vuoi nelle impostazioni delle notifiche.`,
    },
  },
  biz_terms: {
    id: 'biz_terms', kind: 'required', version: TERMS.biz, doc: 'biz',
    label: { pl: 'Akceptuję {doc}', en: 'I accept the {doc}', it: 'Accetto le {doc}' },
    detail: null,
  },
  biz_authority: {
    id: 'biz_authority', kind: 'required', version: V1, doc: null,
    label: {
      pl: 'Lokal prowadzi firma i mogę ją reprezentować',
      en: 'The venue is run by a business and I may act for it',
      it: 'Il locale è gestito da un’azienda e posso rappresentarla',
    },
    detail: {
      pl: 'Oferuje przez TAPI tylko to, co jest zgodne z prawem Unii Europejskiej.',
      en: 'On TAPI it offers only what complies with European Union law.',
      it: 'Su TAPI offre solo ciò che rispetta il diritto dell’Unione europea.',
    },
  },
  camera: {
    id: 'camera', kind: 'explain', version: V1, doc: null,
    label: { pl: 'Aparat odczyta kod', en: 'The camera reads the code', it: 'La fotocamera legge il codice' },
    detail: {
      pl: 'Obraz zostaje w telefonie. Możesz też wpisać kod ręcznie.',
      en: 'The picture stays on your phone. You can also type the code in.',
      it: 'L’immagine resta sul telefono. Puoi anche digitare il codice.',
    },
  },
  location: {
    id: 'location', kind: 'explain', version: V1, doc: 'privacy',
    label: { pl: 'Pokażemy, co jest blisko', en: 'See what is near you', it: 'Ti mostriamo che cosa c’è vicino' },
    detail: {
      pl: 'Położenia używamy do policzenia odległości i go nie zapisujemy. Lokale i znajomi go nie widzą.',
      en: 'We use your location to work out distances and do not store it. Venues and friends do not see it.',
      it: 'Usiamo la posizione per calcolare le distanze e non la salviamo. Locali e amici non la vedono.',
    },
  },
  notifications: {
    id: 'notifications', kind: 'explain', version: V1, doc: null,
    label: { pl: 'Damy znać, gdy coś się zmieni', en: 'We will tell you when something changes', it: 'Ti avvisiamo se cambia qualcosa' },
    detail: {
      pl: 'Napiszemy o rezerwacjach, punktach i znajomych. Ofert nie wyślemy, jeśli osobno się na nie nie zgodzisz.',
      en: 'About bookings, points and friends. No offers unless you agree to them separately.',
      it: 'Su prenotazioni, punti e amici. Niente offerte, se non le accetti a parte.',
    },
  },
  photo_public: {
    id: 'photo_public', kind: 'explain', version: V1, doc: 'terms',
    label: { pl: 'To zdjęcie zobaczą wszyscy', en: 'Everyone will see this photo', it: 'Questa foto la vedranno tutti' },
    detail: {
      pl: 'Dodaj zdjęcie, do którego masz prawa. Jeśli widać na nim kogoś, najpierw zapytaj go o zgodę.',
      en: 'Add a photo you have the rights to. If someone is in it, ask them first.',
      it: 'Aggiungi una foto di cui hai i diritti. Se si vede qualcuno, chiedi prima il permesso.',
    },
  },
  photo_room: {
    id: 'photo_room', kind: 'explain', version: V1, doc: null,
    label: { pl: 'To zdjęcie zobaczą osoby z tego wieczoru', en: 'The people on this night out will see the photo', it: 'La foto la vedrà chi è in questa serata' },
    detail: {
      pl: `Odsłoni się następnego dnia o ${ROOM.revealAt} i zniknie po ${ROOM.keepDays} dniach.`,
      en: `It unlocks the next day at ${ROOM.revealAt} and disappears after ${ROOM.keepDays} days.`,
      it: `Si sblocca il giorno dopo alle ${ROOM.revealAt} e sparisce dopo ${ROOM.keepDays} giorni.`,
    },
  },
};

/** What `{doc}` in a label is replaced with. */
export const DOC_NAMES: Record<DocId, L10n> = {
  terms: { pl: 'regulamin', en: 'terms', it: 'condizioni' },
  privacy: { pl: 'politykę prywatności', en: 'privacy policy', it: 'informativa sulla privacy' },
  biz: { pl: 'regulamin dla lokali', en: 'terms for venues', it: 'condizioni per i locali' },
};

/** A line above the list of reviews and beside the list of venues: the law wants it where the list is. */
export const LIST_NOTES: Record<'reviews' | 'ranking', { text: L10n; doc: DocId; section: string }> = {
  reviews: {
    doc: 'terms', section: 'opinie',
    text: {
      pl: 'Opinie piszą osoby, które stuknęły w tym lokalu. Zakupów nie sprawdzamy.',
      en: 'Reviews come from people who tapped in this venue. We do not check purchases.',
      it: 'Le recensioni sono di chi ha fatto un tocco in questo locale. Non verifichiamo gli acquisti.',
    },
  },
  ranking: {
    doc: 'terms', section: 'kolejnosc',
    text: {
      pl: 'Najpierw otwarte, potem pasujące do Twoich zainteresowań i bliskie. Płatne miejsce ma napis „Reklama”.',
      en: 'Open now first, then matching your interests and near you. A paid place says “Reklama” (advertisement).',
      it: 'Prima i locali aperti, poi quelli vicini e adatti ai tuoi interessi. Un posto a pagamento ha la scritta “Reklama” (pubblicità).',
    },
  },
};
