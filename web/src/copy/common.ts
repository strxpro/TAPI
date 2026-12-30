import type { Locale } from '@tapi/api/contract';

const pl = {
  skip: 'Przejdź do treści',
  menu: 'Menu strony',
  language: 'Język',
  nav: { guests: 'Dla gości', venues: 'Dla lokali', help: 'Pomoc', download: 'Pobierz' },
  footer: {
    label: 'Stopka',
    terms: 'Regulamin',
    privacy: 'Prywatność',
    biz: 'Umowa dla lokali',
    remove: 'Usuń konto',
    contact: 'Kontakt i zgłoszenia',
    cookies: 'Ta strona nie zapisuje ciasteczek i nikogo nie śledzi.',
  },
  sample: 'Pokaz: te lokale są wymyślone. Prawdziwe pojawią się po podłączeniu bazy.',
  open: {
    open: 'Otwarte',
    openUntil: 'Otwarte do {time}',
    openAllDay: 'Otwarte całą dobę',
    closed: 'Zamknięte',
    closedOpens: 'Zamknięte, otwiera dziś o {time}',
    closedOpensOn: 'Zamknięte, otwiera: {day}, {time}',
    noHours: 'Godziny nieznane',
  },
  sponsored: 'Reklama',
  points: ['punkt', 'punkty', 'punktów'] as [string, string, string],
  notFound: { title: 'Tu nic nie ma', body: 'Adres jest błędny albo tej strony już nie ma.', back: 'Strona główna' },
  error: { title: 'Coś się zacięło po naszej stronie', body: 'Odśwież stronę za chwilę.', retry: 'Spróbuj jeszcze raz' },
};

const en: typeof pl = {
  skip: 'Skip to content',
  menu: 'Site menu',
  language: 'Language',
  nav: { guests: 'For guests', venues: 'For venues', help: 'Help', download: 'Get the app' },
  footer: {
    label: 'Footer',
    terms: 'Terms',
    privacy: 'Privacy',
    biz: 'Terms for venues',
    remove: 'Delete account',
    contact: 'Contact and reports',
    cookies: 'This site stores no cookies and tracks nobody.',
  },
  sample: 'Demo: these places are made up. Real ones appear once the database is connected.',
  open: {
    open: 'Open',
    openUntil: 'Open until {time}',
    openAllDay: 'Open 24 hours',
    closed: 'Closed',
    closedOpens: 'Closed, opens today at {time}',
    closedOpensOn: 'Closed, opens {day} at {time}',
    noHours: 'Opening hours unknown',
  },
  sponsored: 'Ad',
  points: ['point', 'points', 'points'],
  notFound: { title: 'Nothing here', body: 'The address is wrong, or this page is gone.', back: 'Home page' },
  error: { title: 'Something broke on our side', body: 'Refresh the page in a moment.', retry: 'Try again' },
};

const it: typeof pl = {
  skip: 'Vai al contenuto',
  menu: 'Menu del sito',
  language: 'Lingua',
  nav: { guests: 'Per i clienti', venues: 'Per i locali', help: 'Aiuto', download: 'Scarica' },
  footer: {
    label: 'Piè di pagina',
    terms: 'Condizioni d’uso',
    privacy: 'Privacy',
    biz: 'Condizioni per i locali',
    remove: 'Elimina account',
    contact: 'Contatti e segnalazioni',
    cookies: 'Questo sito non salva cookie e non traccia nessuno.',
  },
  sample: 'Demo: questi locali sono inventati. Quelli veri arriveranno quando sarà collegato il database.',
  open: {
    open: 'Aperto',
    openUntil: 'Aperto fino alle {time}',
    openAllDay: 'Aperto 24 ore su 24',
    closed: 'Chiuso',
    closedOpens: 'Chiuso, apre oggi alle {time}',
    closedOpensOn: 'Chiuso, apre {day} alle {time}',
    noHours: 'Orari non disponibili',
  },
  sponsored: 'Pubblicità',
  points: ['punto', 'punti', 'punti'],
  notFound: { title: 'Qui non c’è niente', body: 'L’indirizzo è sbagliato o la pagina non esiste più.', back: 'Pagina iniziale' },
  error: { title: 'Qualcosa si è inceppato da noi', body: 'Ricarica la pagina tra un momento.', retry: 'Riprova' },
};

export const common: Record<Locale, typeof pl> = { pl, en, it };
