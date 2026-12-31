/**
 * Sights of Bologna for the planner: real places, the same in the demo and in the database (`supabase/tests/atrakcje.mjs`
 * writes the migration from this file). Positions come from OpenStreetMap. As in Kraków, what opens and closes says `check`
 * instead of giving hours nobody confirmed.
 */
import type { InterestId, Mood, SpotCheck, SpotKind, TownRef } from '../../contract';
import type { CitySpot } from './spots';

export const BOLOGNA: TownRef = { id: 'it-bologna', name: { pl: 'Bolonia', en: 'Bologna', it: 'Bologna' }, country: 'IT' };

const spot = (
  id: string, kind: SpotKind, [pl, en, it]: [string, string, string], [notePl, noteEn, noteIt]: [string, string, string], lat: number, lng: number, address: string, district: string,
  stayMin: number, moods: Mood[], interests: InterestId[], check: SpotCheck[],
): CitySpot => ({
  id: `spot-bo-${id}`, kind, name: { pl, en, it }, note: { pl: notePl, en: noteEn, it: noteIt }, lat, lng, address: `${address}, Bologna`, district, stayMin, moods, interests, check,
  link: null, cover: null, town: BOLOGNA,
});

export const BOLOGNA_SPOTS: readonly CitySpot[] = [
  spot('maggiore', 'landmark', ['Piazza Maggiore', 'Piazza Maggiore', 'Piazza Maggiore'], ['Usiądź na schodach bazyliki i patrz, jak miasto przechodzi', 'Sit on the basilica steps and watch the city walk by', 'Siediti sui gradini della basilica e guarda la città che passa'],
    44.49365, 11.34305, 'Piazza Maggiore', 'Centro', 30, ['culture', 'outdoors'], ['art'], []),
  spot('nettuno', 'landmark', ['Fontanna Neptuna', 'Fountain of Neptune', 'Fontana del Nettuno'], ['Bolończycy mówią na niego po prostu olbrzym', 'Locals simply call him the Giant', 'Per i bolognesi è solo “il Gigante”'],
    44.49427, 11.34266, 'Piazza del Nettuno', 'Centro', 15, ['culture', 'romantic', 'outdoors'], ['art'], []),
  spot('petronio', 'church', ['Bazylika San Petronio', 'Basilica of San Petronio', 'Basilica di San Petronio'], ['Fasada, której nigdy nie dokończono, i linia słońca na posadzce', 'A front nobody ever finished and a line of sunlight across the floor', 'Una facciata mai finita e una linea di sole sul pavimento'],
    44.49274, 11.34303, 'Piazza Maggiore', 'Centro', 40, ['culture', 'calm'], ['art'], ['hours']),
  spot('torri', 'landmark', ['Dwie Wieże', 'The Two Towers', 'Le Due Torri'], ['Asinelli i Garisenda. Obie krzywe, jedna bardzo', 'Asinelli and Garisenda. Both lean, one a lot', 'Asinelli e Garisenda. Pendono tutte e due, una parecchio'],
    44.4942, 11.34677, 'Piazza di Porta Ravegnana', 'Centro', 15, ['culture', 'outdoors'], [], []),
  spot('archiginnasio', 'museum', ['Archiginnasio', 'The Archiginnasio', 'Archiginnasio'], ['Stary uniwersytet i drewniana sala, w której uczono anatomii', 'The old university and a wooden hall where anatomy was taught', 'L’antica università e la sala di legno dove si insegnava anatomia'],
    44.49198, 11.34352, 'Piazza Galvani 1', 'Centro', 50, ['culture', 'calm'], ['art', 'books'], ['hours', 'price']),
  spot('stefano', 'walk', ['Piazza Santo Stefano', 'Piazza Santo Stefano', 'Piazza Santo Stefano'], ['Plac w kształcie klina i kilka kościołów w jednym', 'A wedge-shaped square and several churches in one', 'Una piazza a cuneo e più chiese in una'],
    44.49215, 11.34829, 'Piazza Santo Stefano', 'Santo Stefano', 30, ['calm', 'romantic', 'culture'], ['art'], []),
  spot('pinacoteca', 'museum', ['Pinakoteka Narodowa', 'National Picture Gallery', 'Pinacoteca Nazionale'], ['Malarze z Bolonii od średniowiecza po barok', 'The painters of Bologna from the Middle Ages to the Baroque', 'I pittori di Bologna dal Medioevo al Barocco'],
    44.49791, 11.35362, 'Via delle Belle Arti 56', 'Zona universitaria', 90, ['culture', 'calm'], ['art'], ['hours', 'price']),
  spot('mambo', 'museum', ['MAMbo', 'MAMbo', 'MAMbo'], ['Sztuka współczesna w dawnej miejskiej piekarni', 'Modern art in what used to be the city bakery', 'Arte moderna nell’ex forno del pane'],
    44.50255, 11.33696, 'Via Don Giovanni Minzoni 14', 'Porto', 75, ['culture', 'calm'], ['art'], ['hours', 'price']),
  spot('montagnola', 'park', ['Park Montagnola', 'Montagnola Park', 'Parco della Montagnola'], ['Schody jak z opery, a na górze ławki w cieniu', 'A staircase fit for an opera and shady benches on top', 'Una scalinata da opera e, in cima, panchine all’ombra'],
    44.50233, 11.3466, 'Via Irnerio', 'Centro', 30, ['outdoors', 'calm'], [], []),
  spot('margherita', 'park', ['Giardini Margherita', 'Margherita Gardens', 'Giardini Margherita'], ['Największy park w mieście. Weź koc', 'The biggest park in the city. Bring a blanket', 'Il parco più grande della città. Porta una coperta'],
    44.48221, 11.35267, 'Viale Giovanni Gozzadini', 'Santo Stefano', 50, ['outdoors', 'calm', 'romantic'], [], []),
];
