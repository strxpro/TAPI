import { defineCopy } from '../../i18n/core';

export const copy = defineCopy({
  pl: {
    title: 'Prośby', unit: { one: 'prośba', few: 'prośby', many: 'próśb' }, note: 'O co ludzie proszą TAPI.',
    city: 'Miasta', language: 'Języki', venue: 'Lokale', people: { one: '{count} osoba', few: '{count} osoby', many: '{count} osób' }, last: 'ostatnio {when}',
    empty: 'Na razie cisza', emptyText: 'Gdy ktoś poprosi o miasto, język albo lokal, zobaczysz to tutaj.', fill: 'Dopisz lokale z pliku', fillText: 'Miasto rusza, gdy ma pierwsze miejsca',
  },
  en: {
    title: 'Wishes', unit: { one: 'wish', other: 'wishes' }, note: 'What people ask TAPI for.',
    city: 'Cities', language: 'Languages', venue: 'Venues', people: { one: '{count} person', other: '{count} people' }, last: 'latest {when}',
    empty: 'Quiet so far', emptyText: 'When someone asks for a city, a language or a venue, it shows up here.', fill: 'Add venues from a file', fillText: 'A city starts with its first places',
  },
  it: {
    title: 'Richieste', unit: { one: 'richiesta', other: 'richieste' }, note: 'Che cosa chiedono a TAPI.',
    city: 'Città', language: 'Lingue', venue: 'Locali', people: { one: '{count} persona', other: '{count} persone' }, last: 'l’ultima {when}',
    empty: 'Per ora silenzio', emptyText: 'Quando qualcuno chiede una città, una lingua o un locale, lo vedi qui.', fill: 'Aggiungi locali da un file', fillText: 'Una città parte con i primi posti',
  },
});
