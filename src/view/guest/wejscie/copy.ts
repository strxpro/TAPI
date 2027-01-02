import { defineCopy } from '../../i18n/core';

/** The headline says what the account is for: the thing the person has just touched. */
export const reasons = defineCopy({
  pl: { points: 'Zbieraj punkty', coupon: 'Weź kupon', booking: 'Twój stolik', save: 'Zapisz na potem', crew: 'Twoi znajomi', review: 'Twoja opinia', plan: 'Twój plan', venue: 'Twój lokal', panel: 'Panel TAPI', account: 'Twoje konto', new: 'Twoje konto' },
  en: { points: 'Collect points', coupon: 'Take the coupon', booking: 'Your table', save: 'Save for later', crew: 'Your crew', review: 'Your review', plan: 'Your plan', venue: 'Your venue', panel: 'TAPI panel', account: 'Your account', new: 'Your account' },
  it: { points: 'Raccogli punti', coupon: 'Prendi il coupon', booking: 'Il tuo tavolo', save: 'Salva per dopo', crew: 'I tuoi amici', review: 'La tua recensione', plan: 'Il tuo itinerario', venue: 'Il tuo locale', panel: 'Pannello TAPI', account: 'Il tuo account', new: 'Il tuo account' },
});

export const copy = defineCopy({
  pl: {
    google: 'Google', apple: 'Apple', by: 'Wejdź przez {name}', or: 'albo jednym dotknięciem', sampleWays: 'To pokaz: Google i Apple zakładają tu konto na próbę.', away: 'Okno {name} jest otwarte. Wróć tu, gdy skończysz.', coming: 'Już jesteś, jeszcze chwila…', cancel: 'Anuluj',
    wayOffline: 'Nie ma sieci. Połącz się i spróbuj jeszcze raz.', wayTaken: 'Ten adres ma już konto. Wejdź kodem z e-maila.', wayUnconfirmed: '{name} nie potwierdza, że to Twój adres. Wejdź kodem z e-maila.', wayLate: 'To trwało za długo. Spróbuj jeszcze raz.', wayLimit: 'Za dużo prób naraz. Odczekaj chwilę.', wayBlocked: 'To konto jest zablokowane. Napisz do nas.', wayOff: '{name} teraz nie działa. Wejdź kodem z e-maila.', wayFailed: 'Nie udało się. Spróbuj jeszcze raz albo wejdź kodem z e-maila.',
    later: 'Może później', bizAsk: 'Masz lokal?', bizGo: 'Wejdź jako firma', welcome: 'Cześć, {name}. Punkty i kupony są już zapisywane.',
    why: 'Wystarczy e-mail i 6 cyfr. Potem wrócisz dokładnie tutaj.', email: 'Twój e-mail', emailWrong: 'Sprawdź adres, na przykład ola@poczta.pl', send: 'Wyślij kod',
    sixDigits: 'Wpisz kod z maila', sentTo: 'Kod poszedł na {email}', change: 'Inny adres', codeLabel: 'Kod z e-maila, 6 cyfr',
    demoCode: 'Pokaz: Twój kod {code}', demoUse: 'Wpisz za mnie', codeWrong: 'To nie ten kod. Wpisz go jeszcze raz.', codeOld: 'Ten kod już wygasł. Poproś o nowy.',
    resend: 'Wyślij nowy kod', resendIn: 'Nowy kod za {time}', resent: 'Nowy kod już leci',
    hello: 'Twoje konto', name: 'Imię', nameHint: 'Tak zobaczą Cię znajomi i obsługa.', nameWrong: 'Wpisz imię, najwyżej {max} znaków.', read: 'Czytaj', privacy: 'Polityka prywatności',
    ageMissed: 'Zaznacz, że masz skończone {age} lat.', termsMissed: 'Zaznacz, że akceptujesz regulamin.', offersShort: 'Najwyżej {count} w tygodniu, nigdy w nocy. Bez tego też wszystko działa.', offersHow: 'Jak dobieramy oferty', enter: 'Wchodzę',
    newTerms: 'Nowy regulamin', newTermsText: 'Zmienił się od Twojej ostatniej wizyty. Zajrzyj i zdecyduj.', accept: 'Akceptuję', changed: 'Regulamin właśnie się zmienił. Przeczytaj nową wersję.',
    inShort: 'W skrócie', polishOnly: 'Ten dokument jest tylko po polsku.', back: 'Wróć',
  },
  en: {
    google: 'Google', apple: 'Apple', by: 'Continue with {name}', or: 'or with one touch', sampleWays: 'This is a demo: Google and Apple open a trial account here.', away: 'The {name} window is open. Come back here when you are done.', coming: 'You are back, one moment…', cancel: 'Cancel',
    wayOffline: 'No connection. Get online and try again.', wayTaken: 'This address already has an account. Use the code from the e-mail.', wayUnconfirmed: '{name} does not confirm that this address is yours. Use the code from the e-mail.', wayLate: 'That took too long. Try again.', wayLimit: 'Too many tries at once. Wait a moment.', wayBlocked: 'This account is blocked. Write to us.', wayOff: '{name} is not working right now. Use the code from the e-mail.', wayFailed: 'It did not work. Try again or use the code from the e-mail.',
    later: 'Maybe later', bizAsk: 'Own a venue?', bizGo: 'Sign in as a business', welcome: 'Hi, {name}. Your points and coupons are being kept from now on.',
    why: 'An e-mail and 6 digits will do. Then you come right back here.', email: 'Your e-mail', emailWrong: 'Check the address, for example kate@mail.com', send: 'Send the code',
    sixDigits: 'Enter the code', sentTo: 'The code went to {email}', change: 'Other address', codeLabel: 'The code from the e-mail, 6 digits',
    demoCode: 'Demo: your code is {code}', demoUse: 'Fill it in', codeWrong: 'That is not the code. Type it again.', codeOld: 'This code has expired. Ask for a new one.',
    resend: 'Send a new code', resendIn: 'New code in {time}', resent: 'A new code is on its way',
    hello: 'Your account', name: 'First name', nameHint: 'Your friends and the staff will see it.', nameWrong: 'Enter your name, at most {max} characters.', read: 'Read', privacy: 'Privacy policy',
    ageMissed: 'Tick that you are {age} or older.', termsMissed: 'Tick that you accept the terms.', offersShort: 'At most {count} a week, never at night. Everything works without it too.', offersHow: 'How we choose offers', enter: 'Let me in',
    newTerms: 'New terms', newTermsText: 'They have changed since your last visit. Have a look and decide.', accept: 'I accept', changed: 'The terms have just changed. Read the new version.',
    inShort: 'In short', polishOnly: 'This document is in Polish only.', back: 'Back',
  },
  it: {
    google: 'Google', apple: 'Apple', by: 'Continua con {name}', or: 'o con un solo tocco', sampleWays: 'Questa è una demo: qui Google e Apple aprono un account di prova.', away: 'La finestra di {name} è aperta. Torna qui quando hai finito.', coming: 'Rieccoti, un attimo…', cancel: 'Annulla',
    wayOffline: 'Sei offline. Connettiti e riprova.', wayTaken: 'Questo indirizzo ha già un account. Usa il codice dell’e-mail.', wayUnconfirmed: '{name} non conferma che l’indirizzo sia tuo. Usa il codice dell’e-mail.', wayLate: 'Ci è voluto troppo. Riprova.', wayLimit: 'Troppi tentativi insieme. Aspetta un momento.', wayBlocked: 'Questo account è bloccato. Scrivici.', wayOff: '{name} ora non funziona. Usa il codice dell’e-mail.', wayFailed: 'Non ha funzionato. Riprova o usa il codice dell’e-mail.',
    later: 'Magari dopo', bizAsk: 'Hai un locale?', bizGo: 'Accedi come azienda', welcome: 'Ciao, {name}. Da ora punti e coupon restano salvati.',
    why: 'Bastano un’e-mail e 6 cifre. Poi torni esattamente qui.', email: 'La tua e-mail', emailWrong: 'Controlla l’indirizzo, per esempio anna@posta.it', send: 'Invia il codice',
    sixDigits: 'Inserisci il codice', sentTo: 'Il codice è partito per {email}', change: 'Altro indirizzo', codeLabel: 'Il codice dell’e-mail, 6 cifre',
    demoCode: 'Demo: il tuo codice è {code}', demoUse: 'Inseriscilo', codeWrong: 'Il codice non è questo. Riscrivilo.', codeOld: 'Questo codice è scaduto. Chiedine uno nuovo.',
    resend: 'Invia un nuovo codice', resendIn: 'Nuovo codice tra {time}', resent: 'Il nuovo codice è in arrivo',
    hello: 'Il tuo account', name: 'Nome', nameHint: 'Lo vedranno gli amici e il personale.', nameWrong: 'Scrivi il tuo nome, al massimo {max} caratteri.', read: 'Leggi', privacy: 'Informativa sulla privacy',
    ageMissed: 'Spunta che hai compiuto {age} anni.', termsMissed: 'Spunta che accetti le condizioni.', offersShort: 'Al massimo {count} a settimana, mai di notte. Tutto funziona anche senza.', offersHow: 'Come scegliamo le offerte', enter: 'Entro',
    newTerms: 'Nuove condizioni', newTermsText: 'Sono cambiate dalla tua ultima visita. Dai un’occhiata e decidi.', accept: 'Accetto', changed: 'Le condizioni sono appena cambiate. Leggi la nuova versione.',
    inShort: 'In breve', polishOnly: 'Questo documento è solo in polacco.', back: 'Indietro',
  },
});
