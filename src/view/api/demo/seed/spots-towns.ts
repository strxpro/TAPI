/**
 * Free, public places of the towns in `assets/lokale`, for the planner: squares, parks, a well, a walk by the water. The same in the
 * demo and in the database (`supabase/tests/atrakcje.mjs` writes the migration from this file). Names and positions come from
 * OpenStreetMap (ODbL, credited on every map and in `assets/lokale/README.md`). None of them opens, closes or sells a ticket; the one
 * that does in summer says `check`.
 */
import type { InterestId, Mood, SpotCheck, SpotKind } from '../../contract';
import type { CitySpot } from './spots';

type Text = readonly [pl: string, en: string, it: string];
type Line = readonly [
  id: string, kind: SpotKind, name: Text, note: Text, lat: number, lng: number, address: string, district: string | null, stayMin: number,
  moods: Mood[], interests: InterestId[], check?: SpotCheck[], link?: string,
];

/** As in `assets/lokale/spis.ts`, told again: Node reads this file alone to write the migration. */
const NAMES: Readonly<Record<string, string>> = { 'pl-skoczow': 'Skoczów', 'pl-cieszyn': 'Cieszyn', 'pl-pszczyna': 'Pszczyna', 'it-santa-teresa-gallura': 'Santa Teresa Gallura' };

const LINES: Readonly<Record<string, readonly Line[]>> = {
  'pl-skoczow': [
    ['rynek', 'landmark', ['Rynek w Skoczowie', 'Skoczów Market Square', 'Piazza del Mercato di Skoczów'], ['Ratusz z wieżą i fontanna z Trytonem, na którego mówią tu Jonasz', 'A town hall with a tower and a Triton fountain that locals call Jonah', 'Il municipio con la torre e la fontana del Tritone, che qui chiamano Giona'],
      49.80055, 18.78834, 'Rynek', null, 25, ['culture', 'outdoors'], []],
    ['kaplicowka', 'view', ['Kaplicówka', 'Kaplicówka Hill', 'Collina Kaplicówka'], ['Kaplica, wysoki krzyż i widok na miasto i Beskidy', 'A chapel, a tall cross and a view of the town and the Beskid hills', 'Una cappella, un’alta croce e la vista sulla città e sui Beschidi'],
      49.80334, 18.78049, 'Aleja Jana Pawła II', null, 40, ['outdoors', 'romantic', 'calm'], []],
    ['tendery', 'park', ['Park Pawła Tendery', 'Paweł Tendera Park', 'Parco Paweł Tendera'], ['Zieleń kilka minut od rynku', 'Greenery a few minutes from the square', 'Verde a pochi minuti dalla piazza'],
      49.80247, 18.78923, 'ul. Bielska', null, 25, ['outdoors', 'calm'], []],
    ['biszorskiego', 'park', ['Park Edwarda Biszorskiego', 'Edward Biszorski Park', 'Parco Edward Biszorski'], ['Mały park na południe od rynku', 'A small park south of the square', 'Un piccolo parco a sud della piazza'],
      49.79824, 18.78902, 'ul. Ustrońska', null, 20, ['outdoors', 'calm'], []],
    ['stawy', 'walk', ['Stawy w Skoczowie', 'The Skoczów ponds', 'Gli stagni di Skoczów'], ['Staw Farski i Morcinkowy, a nad wodą miejsca na piknik', 'Two ponds, with picnic spots by the water', 'Due stagni, con posti per un picnic sull’acqua'],
      49.79163, 18.78039, 'Staw Farski', null, 45, ['outdoors', 'calm', 'romantic'], []],
  ],
  'pl-cieszyn': [
    ['rynek', 'landmark', ['Rynek w Cieszynie', 'Cieszyn Market Square', 'Piazza del Mercato di Cieszyn'], ['Ratusz i fontanna ze świętym Florianem', 'The town hall and a fountain with Saint Florian', 'Il municipio e la fontana di San Floriano'],
      49.74877, 18.63331, 'Rynek', null, 25, ['culture', 'outdoors'], ['art']],
    ['studnia', 'landmark', ['Studnia Trzech Braci', 'Three Brothers’ Well', 'Pozzo dei Tre Fratelli'], ['Legenda mówi, że tu spotkali się trzej bracia i założyli miasto', 'Legend says three brothers met here and founded the town', 'La leggenda dice che qui si ritrovarono tre fratelli e fondarono la città'],
      49.74838, 18.6309, 'ul. Trzech Braci', null, 15, ['culture', 'outdoors'], ['books']],
    ['wenecja', 'walk', ['Cieszyńska Wenecja', 'Cieszyn’s Little Venice', 'La Venezia di Cieszyn'], ['Domy dawnych rzemieślników i mostki nad Młynówką', 'Old craftsmen’s houses and footbridges over the mill stream', 'Case di antichi artigiani e ponticelli sul canale del mulino'],
      49.74764, 18.63022, 'ul. Przykopa', null, 30, ['romantic', 'outdoors', 'calm'], ['art']],
    ['zamkowe', 'park', ['Wzgórze Zamkowe', 'Castle Hill', 'Collina del Castello'], ['Park z XIX wieku i widok na czeski brzeg. Wieża i rotunda są z biletem', 'A 19th-century park and a view of the Czech side. The tower and the rotunda need a ticket', 'Un parco dell’Ottocento e la vista sulla riva ceca. Torre e rotonda sono a pagamento'],
      49.75112, 18.6261, 'ul. Zamkowa 3', null, 45, ['culture', 'romantic', 'outdoors'], ['art']],
    ['pokoju', 'park', ['Park Pokoju', 'Peace Park', 'Parco della Pace'], ['Zieleń tuż przy Muzeum Śląska Cieszyńskiego', 'Greenery right beside the Museum of Cieszyn Silesia', 'Verde proprio accanto al Museo della Slesia di Cieszyn'],
      49.74757, 18.63411, 'ul. Limanowskiego', 'Śródmieście', 20, ['calm', 'outdoors'], []],
  ],
  'pl-pszczyna': [
    ['rynek', 'landmark', ['Rynek w Pszczynie', 'Pszczyna Market Square', 'Piazza del Mercato di Pszczyna'], ['Drzewa pośrodku, a dookoła kamienice z XVIII i XIX wieku', 'Trees in the middle and town houses from the 18th and 19th centuries around', 'Alberi al centro e intorno case del Sette e dell’Ottocento'],
      49.97779, 18.94236, 'Rynek', null, 25, ['culture', 'outdoors'], []],
    ['brama', 'landmark', ['Brama Wybrańców', 'Gate of the Chosen', 'Porta degli Eletti'], ['Stoi od 1687 roku, mieszkała w niej straż zamku', 'Here since 1687, it housed the guards of the castle', 'È qui dal 1687 e ospitava le guardie del castello'],
      49.97795, 18.94128, 'ul. Brama Wybrańców', 'Rynek', 15, ['culture', 'outdoors'], ['art']],
    ['zamkowy', 'park', ['Park Zamkowy', 'Castle Park', 'Parco del Castello'], ['Stare drzewa, woda i wyspa z herbaciarnią', 'Old trees, water and an island with a tea pavilion', 'Alberi antichi, acqua e un’isola con il padiglione del tè'],
      49.98068, 18.94066, 'Park Zamkowy', null, 60, ['outdoors', 'romantic', 'calm'], []],
    ['aktywnosci', 'park', ['Park Aktywności', 'Activity Park', 'Parco delle Attività'], ['Trochę ruchu, kilka minut od zamku', 'Some exercise, a few minutes from the castle', 'Un po’ di movimento, a pochi minuti dal castello'],
      49.97617, 18.94043, 'ul. Garncarska', null, 30, ['outdoors'], []],
    ['kopiec', 'landmark', ['Kopiec Kościuszki', 'Kościuszko Mound', 'Tumulo di Kościuszko'], ['Na północ od centrum, w sam raz na dłuższy spacer', 'North of the centre, just right for a longer walk', 'A nord del centro, giusto per una passeggiata più lunga'],
      49.99393, 18.95069, 'ul. Górnośląska', null, 20, ['outdoors', 'calm'], []],
  ],
  'it-santa-teresa-gallura': [
    ['piazza', 'landmark', ['Piazza Vittorio Emanuele', 'Piazza Vittorio Emanuele', 'Piazza Vittorio Emanuele'], ['Główny plac miasteczka. Usiądź i popatrz na ludzi', 'The main square of the town. Sit down and watch people', 'La piazza principale del paese. Siediti e guarda la gente'],
      41.24236, 9.19048, 'Piazza Vittorio Emanuele', null, 25, ['outdoors', 'calm'], []],
    ['belvedere', 'view', ['Taras z widokiem na Korsykę', 'Belvedere, facing Corsica', 'Belvedere sulla Corsica'], ['Morze pod nogami, a po drugiej stronie cieśniny Korsyka', 'The sea below and Corsica across the strait', 'Il mare sotto i piedi e, oltre lo stretto, la Corsica'],
      41.24467, 9.19194, 'Via Belvedere', null, 25, ['outdoors', 'romantic', 'calm'], []],
    ['madonnina', 'walk', ['Ścieżka do Madonniny', 'The path to La Madonnina', 'Il sentiero della Madonnina'], ['Spod wieży Longonsardo na sam koniec przylądka', 'From the Longonsardo tower to the very end of the headland', 'Dalla torre di Longonsardo fino alla punta'],
      41.24621, 9.19261, 'Punta Becchi', null, 30, ['outdoors', 'romantic', 'calm'], []],
    ['porto', 'walk', ['Port jachtowy', 'The marina', 'Porto turistico'], ['Łodzie i spacer przy wodzie w głębi zatoki', 'Boats and a walk by the water, deep in the inlet', 'Barche e una passeggiata sull’acqua in fondo all’insenatura'],
      41.2359, 9.1943, 'Viale di La Marina', null, 35, ['outdoors', 'calm'], []],
    ['rena', 'view', ['Plaża Rena Bianca', 'Rena Bianca beach', 'Spiaggia Rena Bianca'], ['Plaża w samym miasteczku. Latem wejście bywa na zapisy i z biletem', 'A beach right in the town. In summer it may need a booking and a ticket', 'Una spiaggia in pieno paese. D’estate può servire la prenotazione e il biglietto'],
      41.24512, 9.189, 'Via La Rena Bianca', null, 90, ['outdoors', 'romantic', 'calm'], [], ['hours', 'price'], 'https://www.lovesantateresa.it'],
  ],
};

export function townSpots(id: string): readonly CitySpot[] {
  const name = NAMES[id] ?? '';
  return (LINES[id] ?? []).map(([key, kind, [pl, en, it], [notePl, noteEn, noteIt], lat, lng, address, district, stayMin, moods, interests, check = [], link = null]) => ({
    id: `spot-${id.slice(3, 5)}-${key}`, kind, name: { pl, en, it }, note: { pl: notePl, en: noteEn, it: noteIt }, lat, lng, address: `${address}, ${name}`, district, stayMin, moods, interests, check, link, cover: null,
    town: { id, name: { pl: name, en: name, it: name }, country: id.startsWith('it') ? 'IT' as const : 'PL' as const },
  }));
}
/** All of them, for the migration and the tests. */
export const TOWN_SPOTS: readonly CitySpot[] = Object.keys(LINES).flatMap(townSpots);
