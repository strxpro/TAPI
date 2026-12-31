import type { Locale } from '../api/contract';

/** Required by the licences of the data; shown at all times, the same in every language. */
export const CREDIT = [
  { text: 'OpenFreeMap', url: 'https://openfreemap.org' },
  { text: '© OpenMapTiles', url: 'https://www.openmaptiles.org' },
  { text: 'Data from OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' },
] as const;

const pl = {
  map: 'Mapa miasta',
  straight: 'w linii prostej',
  sketch: 'Szkic mapy, nie do nawigacji',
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
  pick: 'Przesuń mapę, żeby ustawić pinezkę',
};

export const copy: Record<Locale, typeof pl> = {
  pl,
  en: {
    map: 'City map',
    straight: 'as the crow flies',
    sketch: 'A sketch, not for navigation',
    unsupported: 'This phone cannot draw the map.',
    you: 'You are here',
    ad: 'Ad',
    open: 'open',
    closed: 'closed',
    offer: 'has an offer',
    visited: 'you have been here',
    group: (n) => `${n} places here`,
    pick: 'Move the map to place the pin',
  },
  it: {
    map: 'Mappa della città',
    straight: "in linea d'aria",
    sketch: 'Uno schizzo, non per navigare',
    unsupported: 'Questo telefono non riesce a disegnare la mappa.',
    you: 'Sei qui',
    ad: 'Pubblicità',
    open: 'aperto',
    closed: 'chiuso',
    offer: "ha un'offerta",
    visited: 'ci sei già stato',
    group: (n) => `${n} locali in questo punto`,
    pick: 'Sposta la mappa per posizionare il segnaposto',
  },
};
