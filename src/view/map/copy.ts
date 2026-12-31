import type { Locale } from '../api/contract';

/** All that the map kept in the app needs to say. */
export const CREDIT_OSM = [{ text: '© OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' }] as const;
/** Required by the licences of the live map; shown at all times, the same in every language. */
export const CREDIT = [
  { text: 'OpenFreeMap', url: 'https://openfreemap.org' },
  { text: '© OpenMapTiles', url: 'https://www.openmaptiles.org' },
  { text: 'Data from OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' },
] as const;

const pl = {
  map: 'Mapa miasta',
  straight: 'w linii prostej',
  sketch: 'Bez sieci: sam środek miasta',
  waiting: 'Bez sieci. Mapa dorysuje się sama',
  unsupported: 'Ten telefon nie umie narysować mapy.',
  you: 'Tu jesteś',
  ad: 'Reklama',
  open: 'otwarte',
  closed: 'zamknięte',
  offer: 'ma ofertę',
  visited: 'byłeś tu',
  group: (n: number) => {
    const few = n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14);
    return `${n} ${few ? 'lokale' : 'lokali'} w tym miejscu`;
  },
  unfold: 'Otwórz mapę',
  fold: 'Zwiń mapę',
  pick: 'Przesuń mapę, żeby ustawić pinezkę',
};

export const copy: Record<Locale, typeof pl> = {
  pl,
  en: {
    map: 'City map',
    straight: 'as the crow flies',
    sketch: 'Offline: just the town centre',
    waiting: 'Offline. The map will finish itself',
    unsupported: 'This phone cannot draw the map.',
    you: 'You are here',
    ad: 'Ad',
    open: 'open',
    closed: 'closed',
    offer: 'has an offer',
    visited: 'you have been here',
    group: (n) => `${n} places here`,
    unfold: 'Open the map',
    fold: 'Fold the map',
    pick: 'Move the map to place the pin',
  },
  it: {
    map: 'Mappa della città',
    straight: "in linea d'aria",
    sketch: 'Offline: solo il centro',
    waiting: 'Offline. La mappa si completerà da sola',
    unsupported: 'Questo telefono non riesce a disegnare la mappa.',
    you: 'Sei qui',
    ad: 'Pubblicità',
    open: 'aperto',
    closed: 'chiuso',
    offer: "ha un'offerta",
    visited: 'ci sei già stato',
    group: (n) => `${n} locali in questo punto`,
    unfold: 'Apri la mappa',
    fold: 'Chiudi la mappa',
    pick: 'Sposta la mappa per posizionare il segnaposto',
  },
};
