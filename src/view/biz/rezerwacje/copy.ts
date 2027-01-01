import { defineCopy } from '../../i18n/core';

export const copy = defineCopy({
  pl: {
    // the card with a question
    accept: 'Przyjmij', decline: 'Odmów', accepted: 'Przyjęta', accepting: 'Przyjmuję', declining: 'Odmawiam', declined: 'Odmowa', acceptAnyway: 'Przyjmij jednak',
    changed: 'Ktoś już odpowiedział', people: { one: '{count} osoba', few: '{count} osoby', many: '{count} osób' },
    // reasons
    whyDecline: 'Dlaczego nie?', whyCancel: 'Dlaczego odwołujesz?', whyText: 'Gość dostanie dokładnie te słowa.', whyUndo: 'Dlaczego cofasz?', undoText: 'Gość już wie, że ma stolik. Dostanie dokładnie te słowa.', noRoom: 'Brak miejsc', closing: 'Zamknięte', other: 'Inny powód', ownWords: 'Napisz gościowi', sendReason: 'Wyślij gościowi',
    reasonRoom: 'Nie mamy już wolnych miejsc o tej porze.', reasonClosed: 'O tej porze jesteśmy zamknięci.',
    // the day
    hoursOf: 'Kto o której', add: 'Dopisz', rules: 'Zasady rezerwacji', rulesWord: 'Zasady', day: 'Dzień', guests: { one: 'gość', few: 'goście', many: 'gości' }, 
    waits: { one: '{count} nowa', few: '{count} nowe', many: '{count} nowych' }, waitElsewhere: { one: '{count} nowa, {day}', few: '{count} nowe, {day}', many: '{count} nowych, {day}' }, andWait: { one: 'i {count} osoba czeka na odpowiedź', few: 'i {count} osoby czekają na odpowiedź', many: 'i {count} osób czeka na odpowiedź' }, waitPeople: { one: '{count} czeka', few: '{count} czekają', many: '{count} czeka' }, fullest: 'Najwięcej naraz o {time}: {taken} z {seats} miejsc', here: 'są', night: 'Po północy',
    freeDay: 'Pusty dzień', freeDayText: 'Ktoś dzwoni? Dopisz rezerwację.', closedDay: 'Zamknięte', closedDayText: 'Tego dnia lokal jest zamknięty.',
    proTitle: 'Stoliki z PRO', proText: 'Goście rezerwują w aplikacji. Bez prowizji.', example: 'Przykład: tak wygląda piątek', askOwner: 'Poproś właściciela o PRO', askOwnerText: 'Włączmy rezerwacje stolików w TAPI: {venue}. Goście rezerwują w aplikacji, bez prowizji. Plan PRO wybierasz w panelu, po stuknięciu w BASE u góry.', noPlan: 'Nowe tylko z PRO', noPlanText: 'Te, które już masz, prowadzisz dalej.', off: 'Goście nie rezerwują', offText: 'Włącz rezerwacje',
    // one booking
    call: 'Zadzwoń', came: 'Przyszli', missed: 'Nie przyszli', cancel: 'Odwołaj', note: 'Notatka dla zespołu', saveNote: 'Zapisz notatkę', noteSaved: 'Zapisane', manual: 'Wpis z telefonu',
    cameFrom: '„Przyszli” zaznaczysz od {time}.', gone: 'Nie ma już tej rezerwacji', byGuest: 'Odwołana przez gościa', cancelled: 'Odwołana', byVenue: 'Odwołana przez lokal', show: 'Pokaż rezerwację: {time}, {name}, {people}',
    // by hand
    newOne: 'Nowa rezerwacja', when: 'Kiedy', time: 'Godzina', earlier: 'Wcześniej', later: 'Później', party: 'Ile osób', name: 'Imię', phone: 'Telefon, jeśli jest', save: 'Dopisz', saved: 'Dopisane', missing: { one: 'Brakuje {count} miejsca', few: 'Brakuje {count} miejsc', many: 'Brakuje {count} miejsc' }, overbook: 'Wpisz mimo to',
    // rules
    rulesTitle: 'Zasady rezerwacji', title: 'Rezerwacje', onNow: 'Goście rezerwują sami', offNow: 'Wstrzymane, goście nie rezerwują', taking: 'Rezerwacje w aplikacji', seatsWord: { one: 'miejsce', few: 'miejsca', many: 'miejsc' },
    stay: 'Stolik na', maxParty: 'Największa grupa', lead: 'Z wyprzedzeniem', leadNone: 'do ostatniej chwili', auto: 'Bez pytania do', autoNone: 'zawsze pytaj', slot: 'Co ile godzina', slotText: '{count} min',
    hours: 'Kiedy można rezerwować', asVenue: 'Jak otwarte', own: 'Inne godziny', saveRules: 'Zapisz', rulesSaved: 'Zapisane', over: { one: '{count} rezerwacja nie mieści się w nowych miejscach. Zostaje, jak była.', few: '{count} rezerwacje nie mieszczą się w nowych miejscach. Zostają, jak były.', many: '{count} rezerwacji nie mieści się w nowych miejscach. Zostają, jak były.' },
    onlyOwner: 'Zasady zmienia właściciel.', plans: 'Zobacz plany', unsaved: 'Najpierw zapisz albo cofnij zmiany', drop: 'Porzuć',
  },
  en: {
    accept: 'Accept', decline: 'Decline', accepted: 'Accepted', accepting: 'Accepting', declining: 'Declining', declined: 'Declined', acceptAnyway: 'Accept after all',
    changed: 'Someone has already answered', people: { one: '{count} person', other: '{count} people' },
    whyDecline: 'Why not?', whyCancel: 'Why cancel?', whyText: 'The guest gets exactly these words.', whyUndo: 'Why take it back?', undoText: 'The guest already knows you said yes. They get exactly these words.', noRoom: 'No room', closing: 'Closed', other: 'Another reason', ownWords: 'Write to the guest', sendReason: 'Send to the guest',
    reasonRoom: 'We have no free tables at that time.', reasonClosed: 'We are closed at that time.',
    hoursOf: 'Who comes when', add: 'Add', rules: 'Booking rules', rulesWord: 'Rules', day: 'Day', guests: { one: 'guest', other: 'guests' }, 
    waits: { one: '{count} new', other: '{count} new' }, waitElsewhere: { one: '{count} new, {day}', other: '{count} new, {day}' }, andWait: { one: 'and {count} person waits for an answer', other: 'and {count} people wait for an answer' }, waitPeople: { one: '{count} waiting', other: '{count} waiting' }, fullest: 'Most at once at {time}: {taken} of {seats} seats', here: 'here', night: 'After midnight',
    freeDay: 'An empty day', freeDayText: 'Someone on the phone? Add the booking.', closedDay: 'Closed', closedDayText: 'The venue is shut that day.',
    proTitle: 'Tables with PRO', proText: 'Guests book in the app. No commission.', example: 'Example: this is a Friday', askOwner: 'Ask the owner for PRO', askOwnerText: 'Let’s turn on table bookings in TAPI: {venue}. Guests book in the app, no commission. You pick the PRO plan in the panel: tap BASE at the top.', noPlan: 'New ones need PRO', noPlanText: 'You keep running the ones you have.', off: 'Guests cannot book', offText: 'Turn bookings on',
    call: 'Call', came: 'Arrived', missed: 'No-show', cancel: 'Cancel', note: 'Note for the team', saveNote: 'Save the note', noteSaved: 'Saved', manual: 'Added by hand',
    cameFrom: 'You can mark “Arrived” from {time}.', gone: 'This booking is gone.', byGuest: 'Cancelled by the guest', cancelled: 'Cancelled', byVenue: 'Cancelled by the venue', show: 'Show the booking: {time}, {name}, {people}',
    newOne: 'New booking', when: 'When', time: 'Time', earlier: 'Earlier', later: 'Later', party: 'How many people', name: 'Name', phone: 'Phone, if any', save: 'Add it', saved: 'Added', missing: { one: '{count} seat short', other: '{count} seats short' }, overbook: 'Add it anyway',
    rulesTitle: 'Booking rules', title: 'Bookings', onNow: 'Guests book by themselves', offNow: 'Paused, guests cannot book', taking: 'Bookings in the app', seatsWord: { one: 'seat', other: 'seats' },
    stay: 'A table for', maxParty: 'Largest group', lead: 'Notice we need', leadNone: 'until the last moment', auto: 'Automatic up to', autoNone: 'always ask', slot: 'A slot every', slotText: '{count} min',
    hours: 'When guests can book', asVenue: 'While open', own: 'Other hours', saveRules: 'Save', rulesSaved: 'Saved', over: { one: '{count} booking does not fit the new number of seats. It stays as it was.', other: '{count} bookings do not fit the new number of seats. They stay as they were.' },
    onlyOwner: 'The owner changes the rules.', plans: 'See the plans', unsaved: 'Save or drop the changes first', drop: 'Drop',
  },
  it: {
    accept: 'Accetta', decline: 'Rifiuta', accepted: 'Accettata', accepting: 'Accetto', declining: 'Rifiuto', declined: 'Rifiutata', acceptAnyway: 'Accetta comunque',
    changed: 'Qualcuno ha già risposto', people: { one: '{count} persona', other: '{count} persone' },
    whyDecline: 'Perché no?', whyCancel: 'Perché disdici?', whyText: 'L’ospite riceve proprio queste parole.', whyUndo: 'Perché annulli?', undoText: 'L’ospite sa già che hai accettato. Riceve proprio queste parole.', noRoom: 'Pieno', closing: 'Chiuso', other: 'Altro motivo', ownWords: 'Scrivi all’ospite', sendReason: 'Invia all’ospite',
    reasonRoom: 'A quell’ora non abbiamo più posti.', reasonClosed: 'A quell’ora siamo chiusi.',
    hoursOf: 'Chi arriva e quando', add: 'Aggiungi', rules: 'Regole delle prenotazioni', rulesWord: 'Regole', day: 'Giorno', guests: { one: 'ospite', other: 'ospiti' }, 
    waits: { one: '{count} nuova', other: '{count} nuove' }, waitElsewhere: { one: '{count} nuova, {day}', other: '{count} nuove, {day}' }, andWait: { one: 'e {count} persona aspetta risposta', other: 'e {count} persone aspettano risposta' }, waitPeople: { one: '{count} in attesa', other: '{count} in attesa' }, fullest: 'Più persone insieme alle {time}: {taken} posti su {seats}', here: 'arrivati', night: 'Dopo mezzanotte',
    freeDay: 'Giornata vuota', freeDayText: 'Qualcuno al telefono? Aggiungi la prenotazione.', closedDay: 'Chiuso', closedDayText: 'Quel giorno il locale è chiuso.',
    proTitle: 'Tavoli con PRO', proText: 'Gli ospiti prenotano nell’app. Zero commissioni.', example: 'Esempio: ecco un venerdì', askOwner: 'Chiedi PRO al titolare', askOwnerText: 'Attiviamo le prenotazioni su TAPI: {venue}. Gli ospiti prenotano nell’app, zero commissioni. Il piano PRO si sceglie nel pannello, toccando BASE in alto.', noPlan: 'Le nuove solo con PRO', noPlanText: 'Quelle che hai restano tue.', off: 'Gli ospiti non prenotano', offText: 'Attiva le prenotazioni',
    call: 'Chiama', came: 'Arrivati', missed: 'Assenti', cancel: 'Disdici', note: 'Nota per il team', saveNote: 'Salva la nota', noteSaved: 'Salvata', manual: 'Inserita a mano',
    cameFrom: 'Potrai segnare “Arrivati” dalle {time}.', gone: 'Questa prenotazione non c’è più.', byGuest: 'Disdetta dall’ospite', cancelled: 'Disdetta', byVenue: 'Disdetta dal locale', show: 'Mostra la prenotazione: {time}, {name}, {people}',
    newOne: 'Nuova prenotazione', when: 'Quando', time: 'Ora', earlier: 'Prima', later: 'Dopo', party: 'Quante persone', name: 'Nome', phone: 'Telefono, se c’è', save: 'Aggiungi', saved: 'Aggiunta', missing: { one: 'Manca {count} posto', other: 'Mancano {count} posti' }, overbook: 'Aggiungi lo stesso',
    rulesTitle: 'Regole delle prenotazioni', title: 'Prenotazioni', onNow: 'Gli ospiti prenotano da soli', offNow: 'Sospese, gli ospiti non prenotano', taking: 'Prenotazioni nell’app', seatsWord: { one: 'posto', other: 'posti' },
    stay: 'Un tavolo per', maxParty: 'Gruppo più grande', lead: 'Con anticipo di', leadNone: 'fino all’ultimo', auto: 'Automatiche fino a', autoNone: 'chiedi sempre', slot: 'Un orario ogni', slotText: '{count} min',
    hours: 'Quando si può prenotare', asVenue: 'Se è aperto', own: 'Altri orari', saveRules: 'Salva', rulesSaved: 'Salvate', over: { one: '{count} prenotazione non entra nei nuovi posti. Resta com’era.', other: '{count} prenotazioni non entrano nei nuovi posti. Restano com’erano.' },
    onlyOwner: 'Le regole le cambia il titolare.', plans: 'Vedi i piani', unsaved: 'Prima salva o annulla le modifiche', drop: 'Lascia perdere',
  },
});
