import { defineCopy } from '../../i18n/core';

/**
 * The parts of the two panels, by name and by the other words people look for them with. `say_…`: beginnings of words are enough.
 * The names are the ones the panels write over those screens; the tabs take theirs from the glossary.
 */
export const here = defineCopy({
  pl: {
    titleBiz: 'Szukaj w firmie', titleAdmin: 'Szukaj w TAPI', fieldBiz: 'Nazwisko, danie, menu', fieldAdmin: 'Lokal, osoba, dziennik', all: 'Wszystkie działy',
    unknown: 'Nie ma tu „{q}”', unknownText: 'Spróbuj krócej albo poszukaj w aplikacji dla gości.', town: 'Szukaj na mieście',
    booking: 'Rezerwacja, {when}', dish: 'Menu, {section}', off: 'dziś nie ma', offer: 'Nagroda', event: 'Wydarzenie, {when}', member: 'Zespół', venue: 'Lokal', person: 'Osoba',
    say_today: 'dziś start skróty', say_bookings: 'stoliki goście kalendarz telefon', say_redeem: 'kupon kod skanuj gościa kasa wydaj',
    say_offers: 'nagrody oferty promocje rabaty gratis kupony niespodzianka', say_venueTab: 'lokal wizytówka firma',
    card: 'Dane lokalu', say_card: 'nazwa adres telefon linki opis strona instagram', photos: 'Zdjęcia', say_photos: 'galeria fotki obraz', menu: 'Menu', say_menu: 'dania ceny karta jedzenie napoje',
    hours: 'Godziny otwarcia', say_hours: 'otwarte zamknięte święta urlop wolne', reviews: 'Opinie gości', say_reviews: 'oceny gwiazdki google komentarze', letters: 'Wiadomości', say_letters: 'pytania listy napisz odpowiedz czat',
    team: 'Zespół', say_team: 'pracownicy kelner obsługa dostęp zaproś', stands: 'Kod QR i stojak', say_stands: 'naklejka druk znaczek nfc tabliczka zamów', results: 'Wyniki', say_results: 'statystyki liczby skany raport',
    plan: 'Pakiet i płatności', say_plan: 'plan vip pro cena faktura subskrypcja', settings: 'Ustawienia', say_settings: 'powiadomienia bezpieczeństwo pomoc', rules: 'Zasady rezerwacji', say_rules: 'miejsca liczba gości potwierdzanie',
    story: 'Nowa relacja', say_story: 'relacje stories film zdjęcie dnia', eventNew: 'Nowe wydarzenie', say_eventNew: 'wydarzenia koncert impreza dodaj', recommend: 'Zaprzyjaźnione lokale', say_recommend: 'polecane polecam sąsiedzi', preview: 'Podgląd gościa', say_preview: 'jak widzi gość wizytówka',
    say_queue: 'zgłoszenia kolejka decyzje czeka sprawy', say_venues: 'firmy restauracje', say_send: 'wiadomość powiadomienie push kampania', say_people: 'użytkownicy konta goście zablokuj', say_business: 'liczby przychód plany statystyki',
    past: 'Wysłane wiadomości', say_past: 'historia kampanie powiadomienia', events: 'Wydarzenia', say_events: 'koncerty imprezy', spots: 'Miejsca', say_spots: 'parki punkty zabytki plan dnia', standsOut: 'Stojaki', say_standsOut: 'zamówienia kod qr wysyłka', flags: 'Funkcje', say_flags: 'przełączniki włącz wyłącz',
    log: 'Dziennik', say_log: 'historia kto co zrobił audyt', invoices: 'Faktury', say_invoices: 'przelewy płatności pieniądze', wishes: 'Prośby', say_wishes: 'miasta języki życzenia', catalog: 'Katalog', say_catalog: 'lista lokali sprawdzone', venueNew: 'Dodaj lokal', say_venueNew: 'nowy firma', venueFile: 'Lokale z pliku', say_venueFile: 'import csv wgraj',
  },
  en: {
    titleBiz: 'Search the business', titleAdmin: 'Search TAPI', fieldBiz: 'Guest, dish, menu', fieldAdmin: 'Venue, person, log', all: 'Every section',
    unknown: 'Nothing here for “{q}”', unknownText: 'Try something shorter, or look in the guest app.', town: 'Search the town',
    booking: 'Booking, {when}', dish: 'Menu, {section}', off: 'not today', offer: 'Reward', event: 'Event, {when}', member: 'Team', venue: 'Venue', person: 'Person',
    say_today: 'today home start shortcuts', say_bookings: 'tables guests reservations calendar phone', say_redeem: 'coupon code scan guest till hand over',
    say_offers: 'rewards offers deals discounts free coupons surprise', say_venueTab: 'venue card page business',
    card: 'Venue details', say_card: 'name address phone links about website instagram', photos: 'Photos', say_photos: 'gallery pictures images', menu: 'Menu', say_menu: 'dishes prices food drinks',
    hours: 'Opening hours', say_hours: 'open closed holidays time', reviews: 'Guest reviews', say_reviews: 'ratings stars google comments', letters: 'Messages', say_letters: 'questions letters answer reply chat',
    team: 'Team', say_team: 'staff waiter people access invite', stands: 'QR code and stand', say_stands: 'sticker print nfc tag order', results: 'Results', say_results: 'statistics numbers scans report',
    plan: 'Plan and billing', say_plan: 'vip pro price invoice subscription', settings: 'Settings', say_settings: 'notifications security help', rules: 'Booking rules', say_rules: 'seats party size confirm',
    story: 'New story', say_story: 'stories film photo of the day', eventNew: 'New event', say_eventNew: 'events concert party add', recommend: 'Friendly venues', say_recommend: 'recommended neighbours', preview: 'Guest preview', say_preview: 'how guests see card',
    say_queue: 'requests queue decisions waiting reports', say_venues: 'businesses restaurants', say_send: 'message notification push campaign', say_people: 'users accounts guests block', say_business: 'numbers revenue plans statistics',
    past: 'Sent messages', say_past: 'history campaigns notifications', events: 'Events', say_events: 'concerts parties', spots: 'Places', say_spots: 'parks sights day plan', standsOut: 'Stands', say_standsOut: 'orders qr code shipping', flags: 'Features', say_flags: 'switches turn on off',
    log: 'Log', say_log: 'history who did what audit', invoices: 'Invoices', say_invoices: 'transfers payments money', wishes: 'Wishes', say_wishes: 'cities languages', catalog: 'Catalogue', say_catalog: 'list of venues checked', venueNew: 'Add a venue', say_venueNew: 'new business', venueFile: 'Venues from a file', say_venueFile: 'import csv upload',
  },
  it: {
    titleBiz: 'Cerca nell’azienda', titleAdmin: 'Cerca in TAPI', fieldBiz: 'Ospite, piatto, menù', fieldAdmin: 'Locale, persona, registro', all: 'Tutte le sezioni',
    unknown: 'Qui non c’è “{q}”', unknownText: 'Prova con meno lettere, o cerca nell’app degli ospiti.', town: 'Cerca in città',
    booking: 'Prenotazione, {when}', dish: 'Menù, {section}', off: 'oggi non c’è', offer: 'Premio', event: 'Evento, {when}', member: 'Team', venue: 'Locale', person: 'Persona',
    say_today: 'oggi inizio scorciatoie', say_bookings: 'tavoli ospiti calendario telefono', say_redeem: 'riscatta coupon codice scansiona cassa consegna',
    say_offers: 'premi offerte promozioni sconti gratis buoni sorpresa', say_venueTab: 'locale scheda azienda',
    card: 'Dati del locale', say_card: 'nome indirizzo telefono link descrizione sito instagram', photos: 'Foto', say_photos: 'galleria immagini', menu: 'Menù', say_menu: 'piatti prezzi cibo bevande',
    hours: 'Orari di apertura', say_hours: 'aperto chiuso ferie festivi', reviews: 'Recensioni', say_reviews: 'voti stelle google commenti', letters: 'Messaggi', say_letters: 'domande lettere rispondi chat',
    team: 'Team', say_team: 'personale cameriere accesso invita squadra', stands: 'Codice QR ed espositore', say_stands: 'adesivo stampa nfc targhetta ordina', results: 'Risultati', say_results: 'statistiche numeri scansioni report',
    plan: 'Piano e pagamenti', say_plan: 'vip pro prezzo fattura abbonamento', settings: 'Impostazioni', say_settings: 'notifiche sicurezza aiuto', rules: 'Regole di prenotazione', say_rules: 'posti numero ospiti conferma',
    story: 'Nuova storia', say_story: 'storie film foto del giorno', eventNew: 'Nuovo evento', say_eventNew: 'eventi concerto festa aggiungi', recommend: 'Locali amici', say_recommend: 'consigliati vicini', preview: 'Anteprima ospite', say_preview: 'come vede la scheda',
    say_queue: 'richieste coda decisioni attesa segnalazioni', say_venues: 'aziende ristoranti', say_send: 'messaggio notifica push campagna', say_people: 'utenti account ospiti blocca', say_business: 'numeri ricavi piani statistiche',
    past: 'Messaggi inviati', say_past: 'storico campagne notifiche', events: 'Eventi', say_events: 'concerti feste', spots: 'Luoghi', say_spots: 'parchi monumenti piano giornata', standsOut: 'Espositori', say_standsOut: 'ordini codice qr spedizione', flags: 'Funzioni', say_flags: 'interruttori accendi spegni',
    log: 'Registro', say_log: 'storico chi ha fatto cosa audit', invoices: 'Fatture', say_invoices: 'bonifici pagamenti soldi', wishes: 'Desideri', say_wishes: 'città lingue', catalog: 'Catalogo', say_catalog: 'elenco locali verificati', venueNew: 'Aggiungi un locale', say_venueNew: 'nuovo azienda', venueFile: 'Locali da un file', say_venueFile: 'importa csv carica',
  },
});
