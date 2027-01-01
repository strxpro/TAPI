import type { FlagKey } from '../../api/contract';
import { defineCopy } from '../../i18n/core';

type Lost = `${FlagKey}Off`;
const pl = {
  title: 'Funkcje', on: 'Włączone', off: 'Wyłączone', turnOn: 'Włącz', turnOff: 'Wyłącz', hold: 'Przytrzymaj', holdOff: 'żeby wyłączyć', offLabel: 'Wyłączyć: {name}',
  count: 'działa z {all}', minute: 'Goście zobaczą zmianę najpóźniej po minucie.', changed: 'Zmiana: {when}',
  bookings: 'Rezerwacje', bookingsOff: 'Goście nie zarezerwują stolika. Przyjęte rezerwacje zostają.',
  planner: 'Plan dnia', plannerOff: 'Znika układanie trasy. Zapisane plany zostają.',
  stories: 'Relacje', storiesOff: 'Lokale niczego nie dodadzą, a goście nie zobaczą relacji.',
  friends: 'Znajomi', friendsOff: 'Znikają zaproszenia, znajomi i ranking.',
  rooms: 'Wspólny wieczór', roomsOff: 'Znikają czat i głosowanie, także w trwających wieczorach.',
  room_photos: 'Wspólne zdjęcia', room_photosOff: 'W wieczorach nie dodasz zdjęć. Czat działa dalej.',
  reviews: 'Opinie', reviewsOff: 'Nikt nie napisze nowej opinii.',
  menu_scan: 'Menu ze zdjęcia', menu_scanOff: 'Lokal wpisuje menu ręcznie.',
  vip: 'Plan VIP', vipOff: 'Nikt nie poprosi o VIP, a reklamy znikają z miasta.',
  biz_signup: 'Nowe lokale', biz_signupOff: 'Nikt nie doda ani nie przejmie lokalu.',
  google: 'Karta Google', googleOff: 'Guzik „Oceny i zdjęcia w Google” otwiera Google Maps. Zanim włączysz: docs/GOOGLE.md.',
} as const satisfies Record<FlagKey | Lost, string> & Record<string, string>;

export const copy = defineCopy({
  pl,
  en: {
    title: 'Features', on: 'On', off: 'Off', turnOn: 'Switch on', turnOff: 'Switch off', hold: 'Hold', holdOff: 'to switch off', offLabel: 'Switch off: {name}',
    count: 'of {all} on', minute: 'Guests see the change within a minute.', changed: 'Changed {when}',
    bookings: 'Bookings', bookingsOff: 'Guests cannot book a table. Confirmed bookings stay.',
    planner: 'Day plan', plannerOff: 'No new routes. Saved plans stay.',
    stories: 'Stories', storiesOff: 'Venues cannot add stories and guests do not see them.',
    friends: 'Friends', friendsOff: 'Invitations, friends and the ranking disappear.',
    rooms: 'Night out', roomsOff: 'Chat and voting disappear, also in nights already going on.',
    room_photos: 'Shared photos', room_photosOff: 'No photos in nights out. The chat still works.',
    reviews: 'Reviews', reviewsOff: 'Nobody can write a new review.',
    menu_scan: 'Menu from a photo', menu_scanOff: 'Venues type the menu by hand.',
    vip: 'VIP plan', vipOff: 'Nobody can ask for VIP and ads leave the city.',
    biz_signup: 'New venues', biz_signupOff: 'Nobody can add or claim a venue.',
    google: 'Google card', googleOff: '“Ratings and photos on Google” opens Google Maps. Before you turn it on: docs/GOOGLE.md.',
  },
  it: {
    title: 'Funzioni', on: 'Attiva', off: 'Spenta', turnOn: 'Attiva', turnOff: 'Spegni', hold: 'Tieni premuto', holdOff: 'per spegnere', offLabel: 'Spegnere: {name}',
    count: 'attive su {all}', minute: 'Gli ospiti vedono la modifica entro un minuto.', changed: 'Modifica: {when}',
    bookings: 'Prenotazioni', bookingsOff: 'Gli ospiti non possono prenotare. Le prenotazioni accettate restano.',
    planner: 'Itinerario', plannerOff: 'Niente nuovi itinerari. Quelli salvati restano.',
    stories: 'Storie', storiesOff: 'I locali non aggiungono storie e gli ospiti non le vedono.',
    friends: 'Amici', friendsOff: 'Spariscono inviti, amici e classifica.',
    rooms: 'Serata', roomsOff: 'Spariscono chat e votazioni, anche nelle serate in corso.',
    room_photos: 'Foto insieme', room_photosOff: 'Niente foto nelle serate. La chat funziona ancora.',
    reviews: 'Recensioni', reviewsOff: 'Nessuno può scrivere una nuova recensione.',
    menu_scan: 'Menu da foto', menu_scanOff: 'Il locale scrive il menu a mano.',
    vip: 'Piano VIP', vipOff: 'Nessuno può chiedere il VIP e le pubblicità spariscono.',
    biz_signup: 'Nuovi locali', biz_signupOff: 'Nessuno può aggiungere o rivendicare un locale.',
    google: 'Scheda Google', googleOff: '«Voti e foto su Google» apre Google Maps. Prima di attivare: docs/GOOGLE.md.',
  },
});
