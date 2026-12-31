/**
 * Sights and walks of Kraków for the planner: real places, the same in the demo and in the database (`supabase/tests/atrakcje.mjs`
 * writes the migration from this file). Hours and prices are here only when there is nothing to open and nothing to pay: the
 * rest says `check`, and `link` leads to the page of the place. The owner fills them in the panel.
 *
 * Positions were held against Wikipedia. Not found there, so put by hand and good to about 100 m: Planty, Rynek with
 * Sukiennice, Ratusz and Podziemia, Wawel with Katedra, Smok and Bulwary, Krzysztofory, Hipolici, Kanonicza, Teatr,
 * Szczepański, Kleparz, Błonia, both parks at the Aleje, Szeroka, the engineering museum, Skałka, Kładka, Rynek Podgórski,
 * Hala Targowa, Łąki. Every one lies in the district it names.
 */
import type { InterestId, L10n, Mood, SpotCheck, SpotKind, TownRef } from '../../contract';
import type { SampleId } from './photos';

export interface CitySpot {
  id: string;
  kind: SpotKind;
  name: L10n;
  note: L10n;
  lat: number;
  lng: number;
  address: string;
  district: string;
  stayMin: number;
  moods: Mood[];
  interests: InterestId[];
  check: SpotCheck[];
  link: string | null;
  cover: SampleId | null;
  /** Left out = Kraków. The database works it out from the pin. */
  town?: TownRef;
}

const ASK: SpotCheck[] = ['hours', 'price'];
/** Free, but it opens and closes. */
const HOURS: SpotCheck[] = ['hours'];
const FREE: SpotCheck[] = [];
const MK = 'https://muzeumkrakowa.pl';
const MNK = 'https://mnk.pl';

type Text = readonly [pl: string, en: string, it: string];
type Line = readonly [
  id: string, kind: SpotKind, name: Text, note: Text, lat: number, lng: number, address: string, district: string, stayMin: number,
  moods: Mood[], interests: InterestId[], check: SpotCheck[], link?: string | null, cover?: SampleId | null,
];

const LINES: readonly Line[] = [
  /* ─── Stare Miasto ─── */
  ['planty', 'walk', ['Planty', 'Planty park ring', 'I giardini Planty'], ['Zielony pierścień wokół Starego Miasta', 'The green ring around the Old Town', 'L’anello verde intorno alla Città Vecchia'],
    50.0594, 19.9331, 'Planty', 'Stare Miasto', 30, ['calm', 'outdoors', 'romantic'], [], FREE],
  ['rynek', 'landmark', ['Rynek Główny', 'Main Square', 'Piazza del Mercato'], ['Usiądź pod pomnikiem i popatrz na ludzi', 'Sit by the monument and watch people', 'Siediti sotto il monumento e guarda la gente'],
    50.0617, 19.9373, 'Rynek Główny', 'Stare Miasto', 40, ['culture', 'outdoors'], ['art'], FREE, null, 'miasto-mariacki'],
  ['wawel', 'landmark', ['Wzgórze Wawelskie', 'Wawel Hill', 'Collina del Wawel'], ['Dziedzińce i widok na zakole Wisły. Komnaty są z biletem', 'Courtyards and a view of the river bend. The chambers need a ticket', 'Cortili e vista sull’ansa della Vistola. Per le sale serve il biglietto'],
    50.0541, 19.9354, 'Wawel', 'Stare Miasto', 60, ['culture', 'romantic', 'outdoors'], ['art'], HOURS, 'https://wawel.krakow.pl', 'miasto-wawel'],
  ['katedra', 'church', ['Katedra na Wawelu', 'Wawel Cathedral', 'Cattedrale del Wawel'], ['Groby królów i dzwon Zygmunt', 'Royal tombs and the Sigismund Bell', 'Le tombe dei re e la campana di Sigismondo'],
    50.0547, 19.9354, 'Wawel 3', 'Stare Miasto', 60, ['culture', 'calm'], ['art'], ASK, 'https://www.katedra-wawelska.pl'],
  ['smok', 'fun', ['Smok Wawelski', 'The Wawel Dragon', 'Il drago del Wawel'], ['Stoi nad Wisłą pod wzgórzem i zieje ogniem', 'It stands by the river below the hill and breathes real fire', 'È sul fiume sotto la collina e sputa fuoco vero'],
    50.053, 19.9337, 'Bulwar Czerwieński', 'Stare Miasto', 20, ['outdoors'], [], FREE],
  ['bulwary', 'walk', ['Bulwary wiślane', 'Vistula Boulevards', 'Lungofiume della Vistola'], ['Ławki, barki i Wawel nad głową', 'Benches, barges and Wawel overhead', 'Panchine, chiatte e il Wawel sopra la testa'],
    50.0541, 19.9317, 'Bulwar Czerwieński', 'Stare Miasto', 40, ['outdoors', 'romantic', 'calm'], [], FREE],
  ['sukiennice', 'museum', ['Galeria w Sukiennicach', 'Gallery in the Cloth Hall', 'Galleria nel Mercato dei Tessuti'], ['Polskie malarstwo XIX wieku nad kupieckimi kramami', '19th-century Polish painting above the market stalls', 'Pittura polacca dell’Ottocento sopra le bancarelle'],
    50.0617, 19.9373, 'Rynek Główny 1', 'Stare Miasto', 75, ['culture', 'calm'], ['art'], ASK, MNK],
  ['mariacki', 'church', ['Kościół Mariacki', 'St Mary’s Basilica', 'Basilica di Santa Maria'], ['Ołtarz Wita Stwosza i hejnał z wieży o każdej pełnej godzinie', 'The altar by Veit Stoss and a bugle call from the tower every hour', 'L’altare di Veit Stoss e lo squillo di tromba dalla torre a ogni ora'],
    50.0617, 19.9393, 'plac Mariacki 5', 'Stare Miasto', 45, ['culture', 'calm'], ['art'], ASK, 'https://mariacki.com'],
  ['ratusz', 'view', ['Wieża Ratuszowa', 'Town Hall Tower', 'Torre del Municipio'], ['Strome schody i Rynek z góry', 'Steep stairs and the square from above', 'Scale ripide e la piazza dall’alto'],
    50.0614, 19.9363, 'Rynek Główny 1', 'Stare Miasto', 40, ['culture', 'romantic'], [], ASK, MK],
  ['podziemia', 'museum', ['Podziemia Rynku', 'Rynek Underground', 'Il sottosuolo della piazza'], ['Średniowieczne miasto pod płytą Rynku', 'The medieval town under the square', 'La città medievale sotto la piazza'],
    50.0619, 19.9377, 'Rynek Główny 1', 'Stare Miasto', 90, ['culture'], ['art'], ASK, MK],
  ['barbakan', 'landmark', ['Barbakan i Brama Floriańska', 'Barbican and St Florian’s Gate', 'Barbacane e Porta di San Floriano'], ['Stąd królowie wjeżdżali do miasta', 'Where the kings rode into town', 'Da qui i re entravano in città'],
    50.0655, 19.9417, 'ul. Basztowa', 'Stare Miasto', 20, ['culture', 'outdoors'], [], FREE],
  ['czartoryscy', 'museum', ['Muzeum Czartoryskich', 'Czartoryski Museum', 'Museo Czartoryski'], ['Dom „Damy z gronostajem” Leonarda', 'Home of Leonardo’s Lady with an Ermine', 'La casa della Dama con l’ermellino di Leonardo'],
    50.0646, 19.94, 'ul. Pijarska 15', 'Stare Miasto', 90, ['culture', 'romantic'], ['art'], ASK, MNK],
  ['maius', 'museum', ['Collegium Maius', 'Collegium Maius', 'Collegium Maius'], ['Najstarszy dom uniwersytetu i dziedziniec z krużgankami', 'The oldest house of the university and its arcaded courtyard', 'L’edificio più antico dell’università e il suo cortile porticato'],
    50.0617, 19.9338, 'ul. Jagiellońska 15', 'Stare Miasto', 45, ['culture', 'calm'], ['art', 'books'], ASK, 'https://maius.uj.edu.pl'],
  ['krzysztofory', 'museum', ['Pałac Krzysztofory', 'Krzysztofory Palace', 'Palazzo Krzysztofory'], ['Historia Krakowa od początku, a zimą szopki', 'The story of Kraków from the beginning, and nativity scenes in winter', 'La storia di Cracovia dall’inizio e, d’inverno, i presepi'],
    50.0627, 19.9364, 'Rynek Główny 35', 'Stare Miasto', 75, ['culture'], ['art'], ASK, MK],
  ['hipolici', 'museum', ['Kamienica Hipolitów', 'Hipolit House', 'Casa Hipolit'], ['Mieszkania krakowskich mieszczan sprzed lat', 'How townspeople lived centuries ago', 'Come vivevano i borghesi di un tempo'],
    50.0613, 19.9397, 'plac Mariacki 3', 'Stare Miasto', 45, ['culture', 'calm'], ['art'], ASK, MK],
  ['franciszkanie', 'church', ['Bazylika Franciszkanów', 'Franciscan Basilica', 'Basilica dei Francescani'], ['Witraże i polichromie Wyspiańskiego', 'Stained glass and murals by Wyspiański', 'Vetrate e affreschi di Wyspiański'],
    50.0592, 19.9361, 'plac Wszystkich Świętych 5', 'Stare Miasto', 30, ['culture', 'calm'], ['art'], HOURS],
  ['piotr-pawel', 'church', ['Kościół św. Piotra i Pawła', 'Church of Saints Peter and Paul', 'Chiesa dei Santi Pietro e Paolo'], ['Dwunastu apostołów stoi przed wejściem', 'Twelve apostles stand at the door', 'Dodici apostoli davanti all’ingresso'],
    50.0569, 19.9389, 'ul. Grodzka 52a', 'Stare Miasto', 25, ['culture', 'calm'], ['art'], HOURS],
  ['kanonicza', 'walk', ['Ulica Kanonicza', 'Kanonicza Street', 'Via Kanonicza'], ['Najładniejsza droga na Wawel', 'The prettiest way up to Wawel', 'La via più bella verso il Wawel'],
    50.0563, 19.9376, 'ul. Kanonicza', 'Stare Miasto', 20, ['calm', 'romantic', 'culture'], [], FREE],
  ['teatr', 'landmark', ['Teatr im. Słowackiego', 'Słowacki Theatre', 'Teatro Słowacki'], ['Fasada, przy której każdy robi zdjęcie', 'The front everybody takes a picture of', 'La facciata che tutti fotografano'],
    50.0639, 19.943, 'plac Świętego Ducha 1', 'Stare Miasto', 15, ['culture', 'romantic'], [], FREE],
  ['szczepanski', 'landmark', ['Plac Szczepański', 'Szczepański Square', 'Piazza Szczepański'], ['Fontanna, secesja i Pałac Sztuki', 'A fountain, Art Nouveau and the Palace of Art', 'Una fontana, il liberty e il Palazzo delle Arti'],
    50.0636, 19.9355, 'plac Szczepański', 'Stare Miasto', 20, ['calm', 'culture'], ['art'], FREE],
  ['mehoffer', 'museum', ['Dom Józefa Mehoffera', 'Józef Mehoffer House', 'Casa di Józef Mehoffer'], ['Mieszkanie malarza i cichy ogród za domem', 'A painter’s home with a quiet garden behind it', 'La casa di un pittore con un giardino tranquillo'],
    50.0633, 19.9284, 'ul. Krupnicza 26', 'Stare Miasto', 50, ['culture', 'calm', 'romantic'], ['art'], ASK, MNK],
  ['kleparz', 'market', ['Stary Kleparz', 'Stary Kleparz market', 'Mercato Stary Kleparz'], ['Sery, warzywa i kwiaty na najstarszym targu w mieście', 'Cheese, vegetables and flowers at the oldest market in town', 'Formaggi, verdure e fiori nel mercato più antico della città'],
    50.0672, 19.9414, 'Rynek Kleparski', 'Kleparz', 30, ['foodie', 'outdoors'], ['markets', 'breakfast'], HOURS],
  /* ─── na zachód: Zwierzyniec, Krowodrza, Las Wolski ─── */
  ['mnk', 'museum', ['Muzeum Narodowe, Gmach Główny', 'National Museum, Main Building', 'Museo Nazionale, sede principale'], ['Polska sztuka XX i XXI wieku', 'Polish art of the 20th and 21st centuries', 'Arte polacca del XX e XXI secolo'],
    50.0603, 19.9239, 'al. 3 Maja 1', 'Krowodrza', 100, ['culture', 'calm'], ['art'], ASK, MNK],
  ['blonia', 'park', ['Błonia', 'Błonia Meadow', 'Il prato Błonia'], ['Ogromna łąka prawie w środku miasta', 'A huge meadow almost in the centre', 'Un prato enorme quasi in centro'],
    50.0597, 19.9117, 'Błonia', 'Zwierzyniec', 40, ['outdoors', 'calm'], [], FREE],
  ['jordan', 'park', ['Park Jordana', 'Jordan Park', 'Parco Jordan'], ['Place zabaw i cień pod starymi drzewami', 'Playgrounds and shade under old trees', 'Parchi giochi e ombra sotto vecchi alberi'],
    50.0626, 19.9171, 'al. 3 Maja', 'Krowodrza', 45, ['outdoors', 'calm'], [], FREE],
  ['park-krakowski', 'park', ['Park Krakowski', 'Krakowski Park', 'Parco Krakowski'], ['Staw, leżaki i spokój przy Alejach', 'A pond, deckchairs and peace beside a busy avenue', 'Uno stagno, sdraio e quiete accanto al viale'],
    50.0669, 19.9236, 'ul. Czarnowiejska', 'Krowodrza', 30, ['outdoors', 'calm'], [], FREE],
  ['kosciuszko', 'view', ['Kopiec Kościuszki', 'Kościuszko Mound', 'Tumulo di Kościuszko'], ['Kopiec z fortem i widokiem na całe miasto', 'A mound with a fort and the whole city below', 'Un tumulo con un forte e tutta la città ai piedi'],
    50.0549, 19.8934, 'al. Waszyngtona 1', 'Zwierzyniec', 75, ['outdoors', 'romantic', 'culture'], [], ASK, 'https://kopieckosciuszki.pl'],
  ['pilsudski', 'view', ['Kopiec Piłsudskiego', 'Piłsudski Mound', 'Tumulo di Piłsudski'], ['Najwyższy z kopców, w środku Lasu Wolskiego', 'The tallest of the mounds, deep in Wolski Forest', 'Il più alto dei tumuli, nel bosco Wolski'],
    50.06, 19.8472, 'Las Wolski', 'Zwierzyniec', 60, ['outdoors', 'calm', 'romantic'], [], FREE],
  ['zoo', 'fun', ['Zoo w Lesie Wolskim', 'Kraków Zoo', 'Zoo di Cracovia'], ['Zwierzęta w środku lasu', 'Animals in the middle of a forest', 'Animali in mezzo al bosco'],
    50.0538, 19.8507, 'al. Kasy Oszczędności Miasta Krakowa 14', 'Zwierzyniec', 150, ['outdoors'], [], ASK, 'https://zoo-krakow.pl'],
  ['decjusz', 'park', ['Park Decjusza', 'Decius Park', 'Parco Decjusz'], ['Renesansowa willa, stare drzewa i plac zabaw', 'A Renaissance villa, old trees and a playground', 'Una villa rinascimentale, vecchi alberi e un parco giochi'],
    50.0653, 19.8722, 'ul. 28 Lipca 1943 17a', 'Zwierzyniec', 45, ['outdoors', 'calm', 'romantic'], [], FREE],
  /* ─── Kazimierz ─── */
  ['szeroka', 'walk', ['Ulica Szeroka', 'Szeroka Street', 'Via Szeroka'], ['Serce dawnego żydowskiego miasta', 'The heart of the old Jewish town', 'Il cuore dell’antica città ebraica'],
    50.052, 19.9479, 'ul. Szeroka', 'Kazimierz', 30, ['culture', 'romantic', 'calm'], [], FREE],
  ['stara-synagoga', 'museum', ['Stara Synagoga', 'Old Synagogue', 'Sinagoga Vecchia'], ['Dziś muzeum o życiu krakowskich Żydów', 'Now a museum of the life of Kraków’s Jews', 'Oggi museo della vita degli ebrei di Cracovia'],
    50.0514, 19.9486, 'ul. Szeroka 24', 'Kazimierz', 50, ['culture', 'calm'], ['art'], ASK, MK],
  ['remuh', 'church', ['Synagoga Remuh i stary cmentarz', 'Remuh Synagogue and the old cemetery', 'Sinagoga Remuh e il vecchio cimitero'], ['Synagoga, w której wciąż ktoś się modli', 'A synagogue where people still pray', 'Una sinagoga dove si prega ancora'],
    50.0527, 19.9473, 'ul. Szeroka 40', 'Kazimierz', 40, ['culture', 'calm'], [], ASK],
  ['galicja', 'museum', ['Żydowskie Muzeum Galicja', 'Galicia Jewish Museum', 'Museo Ebraico Galizia'], ['Fotografie śladów, które zostały', 'Photographs of the traces that remain', 'Fotografie delle tracce rimaste'],
    50.0509, 19.9497, 'ul. Dajwór 18', 'Kazimierz', 60, ['culture', 'calm'], ['art', 'books'], ASK, 'https://galiciajewishmuseum.org'],
  ['plac-nowy', 'market', ['Plac Nowy', 'Plac Nowy', 'Plac Nowy'], ['Okrąglak, zapiekanki i stragany', 'The round market hall, zapiekanka and stalls', 'Il mercato rotondo, le zapiekanki e le bancarelle'],
    50.0517, 19.9449, 'plac Nowy', 'Kazimierz', 30, ['foodie', 'outdoors', 'party'], ['street_food', 'markets'], FREE],
  ['mit', 'museum', ['Muzeum Inżynierii i Techniki', 'Museum of Engineering and Technology', 'Museo di Ingegneria e Tecnica'], ['Stare tramwaje w dawnej zajezdni', 'Old trams in a former depot', 'Vecchi tram in un ex deposito'],
    50.0497, 19.9461, 'ul. św. Wawrzyńca 15', 'Kazimierz', 75, ['culture'], [], ASK, 'https://mit.krakow.pl'],
  ['etno', 'museum', ['Muzeum Etnograficzne', 'Ethnographic Museum', 'Museo Etnografico'], ['Stroje, szopki i izby w dawnym ratuszu Kazimierza', 'Costumes, cribs and cottage rooms in the old town hall of Kazimierz', 'Costumi, presepi e stanze contadine nel vecchio municipio di Kazimierz'],
    50.0485, 19.9436, 'plac Wolnica 1', 'Kazimierz', 60, ['culture', 'calm'], ['art'], ASK, 'https://etnomuzeum.eu'],
  ['skalka', 'church', ['Kościół na Skałce', 'Church on the Rock', 'Chiesa sulla Roccia'], ['Sadzawka, krypta zasłużonych i cisza nad rzeką', 'A pool, a crypt of great Poles and quiet by the river', 'Una vasca, la cripta dei grandi polacchi e la quiete sul fiume'],
    50.0484, 19.9378, 'ul. Skałeczna 15', 'Kazimierz', 35, ['calm', 'culture'], ['art'], HOURS],
  ['kladka', 'walk', ['Kładka Bernatka', 'Bernatka Footbridge', 'Passerella Bernatka'], ['Akrobaci wiszący nad rzeką', 'Acrobats hanging over the river', 'Acrobati sospesi sul fiume'],
    50.0466, 19.9478, 'ul. Mostowa', 'Kazimierz', 20, ['romantic', 'outdoors', 'calm'], [], FREE, null, 'miasto-wisla'],
  /* ─── Podgórze, Zabłocie ─── */
  ['getto', 'landmark', ['Plac Bohaterów Getta', 'Ghetto Heroes Square', 'Piazza degli Eroi del Ghetto'], ['Puste krzesła na pamiątkę mieszkańców getta', 'Empty chairs in memory of the people of the ghetto', 'Sedie vuote in memoria della gente del ghetto'],
    50.0467, 19.9542, 'plac Bohaterów Getta', 'Podgórze', 20, ['culture', 'calm'], [], FREE],
  ['apteka', 'museum', ['Apteka pod Orłem', 'Eagle Pharmacy', 'Farmacia sotto l’Aquila'], ['Apteka, która działała w środku getta', 'The pharmacy that stayed open inside the ghetto', 'La farmacia rimasta aperta dentro il ghetto'],
    50.0463, 19.9541, 'plac Bohaterów Getta 18', 'Podgórze', 45, ['culture'], [], ASK, MK],
  ['schindler', 'museum', ['Fabryka Schindlera', 'Schindler’s Factory', 'La fabbrica di Schindler'], ['Kraków w czasie wojny. Bilety lepiej kupić wcześniej', 'Kraków during the war. Better to buy tickets ahead', 'Cracovia durante la guerra. Meglio prendere i biglietti prima'],
    50.0474, 19.9618, 'ul. Lipowa 4', 'Zabłocie', 110, ['culture'], ['art'], ASK, MK],
  ['mocak', 'museum', ['MOCAK', 'MOCAK', 'MOCAK'], ['Sztuka współczesna w halach dawnej fabryki', 'Contemporary art in old factory halls', 'Arte contemporanea negli spazi di una vecchia fabbrica'],
    50.0478, 19.9611, 'ul. Lipowa 4', 'Zabłocie', 90, ['culture', 'calm'], ['art', 'books'], ASK, 'https://www.mocak.pl'],
  ['cricoteka', 'museum', ['Cricoteka', 'Cricoteka', 'Cricoteka'], ['Teatr Tadeusza Kantora w rdzawym moście nad elektrownią', 'Tadeusz Kantor’s theatre in a rust-red bridge over a power plant', 'Il teatro di Tadeusz Kantor in un ponte color ruggine sopra una centrale'],
    50.0474, 19.9513, 'ul. Nadwiślańska 2-4', 'Podgórze', 60, ['culture'], ['art'], ASK, 'https://www.cricoteka.pl'],
  ['rynek-podgorski', 'landmark', ['Rynek Podgórski', 'Podgórze Square', 'Piazza di Podgórze'], ['Kościół św. Józefa jak z bajki i spokojne kamienice', 'A fairy-tale church and quiet old houses', 'Una chiesa da fiaba e vecchie case tranquille'],
    50.0442, 19.9497, 'Rynek Podgórski', 'Podgórze', 20, ['calm', 'romantic', 'culture'], [], FREE],
  ['bednarski', 'park', ['Park Bednarskiego', 'Bednarski Park', 'Parco Bednarski'], ['Park w dawnym kamieniołomie', 'A park in an old quarry', 'Un parco in una vecchia cava'],
    50.0417, 19.9489, 'ul. Parkowa', 'Podgórze', 35, ['outdoors', 'calm', 'romantic'], [], FREE],
  ['krakus', 'view', ['Kopiec Krakusa', 'Krakus Mound', 'Tumulo di Krakus'], ['Najlepszy zachód słońca w mieście', 'The best sunset in town', 'Il tramonto più bello della città'],
    50.0381, 19.9585, 'ul. Maryewskiego', 'Podgórze', 45, ['outdoors', 'romantic', 'calm'], [], FREE, null, 'miasto-panorama'],
  ['bagry', 'park', ['Zalew Bagry', 'Bagry Lake', 'Lago Bagry'], ['Plaża i woda w granicach miasta', 'A beach and a lake inside the city', 'Una spiaggia e un lago in città'],
    50.0328, 19.9906, 'ul. Kozia', 'Podgórze', 90, ['outdoors', 'calm'], [], FREE],
  /* ─── Dębniki ─── */
  ['manggha', 'museum', ['Manggha', 'Manggha', 'Manggha'], ['Sztuka Japonii i Wawel po drugiej stronie rzeki', 'Japanese art, with Wawel across the river', 'Arte giapponese, con il Wawel sull’altra riva'],
    50.0508, 19.9315, 'ul. Konopnickiej 26', 'Dębniki', 75, ['culture', 'calm', 'romantic'], ['art'], ASK, 'https://manggha.pl'],
  ['zakrzowek', 'park', ['Zakrzówek', 'Zakrzówek', 'Zakrzówek'], ['Turkusowa woda między białymi skałami', 'Turquoise water between white cliffs', 'Acqua turchese tra rocce bianche'],
    50.0364, 19.9106, 'ul. Twardowskiego', 'Dębniki', 75, ['outdoors', 'romantic', 'calm'], [], FREE],
  ['tyniec', 'church', ['Opactwo w Tyńcu', 'Tyniec Abbey', 'Abbazia di Tyniec'], ['Benedyktyni na skale nad Wisłą', 'Benedictines on a cliff above the Vistula', 'I benedettini su una rupe sopra la Vistola'],
    50.0194, 19.8019, 'ul. Benedyktyńska 37', 'Tyniec', 90, ['calm', 'culture', 'outdoors', 'romantic'], [], HOURS],
  /* ─── Grzegórzki ─── */
  ['botaniczny', 'park', ['Ogród Botaniczny', 'Botanic Garden', 'Orto Botanico'], ['Stare drzewa i palmiarnie uniwersytetu', 'Old trees and the palm houses of the university', 'Vecchi alberi e le serre delle palme dell’università'],
    50.0628, 19.958, 'ul. Kopernika 27', 'Grzegórzki', 75, ['outdoors', 'calm', 'romantic'], [], ASK, 'https://ogrod.uj.edu.pl'],
  ['hala-targowa', 'market', ['Hala Targowa', 'Hala Targowa market', 'Mercato Hala Targowa'], ['Warzywa na co dzień, w niedzielę rano starocie', 'Vegetables on weekdays, a flea market on Sunday morning', 'Verdure nei giorni feriali, mercatino delle pulci la domenica mattina'],
    50.0583, 19.9492, 'ul. Grzegórzecka 3', 'Grzegórzki', 45, ['foodie', 'outdoors'], ['markets', 'vinyl', 'books'], HOURS],
  /* ─── Nowa Huta, Czyżyny ─── */
  ['lotnictwo', 'museum', ['Muzeum Lotnictwa Polskiego', 'Polish Aviation Museum', 'Museo dell’Aviazione Polacca'], ['Samoloty na dawnym lotnisku', 'Planes on an old airfield', 'Aerei su un vecchio aeroporto'],
    50.0777, 19.9924, 'al. Jana Pawła II 39', 'Czyżyny', 120, ['culture', 'outdoors'], [], ASK, 'https://muzeumlotnictwa.pl'],
  ['plac-centralny', 'landmark', ['Plac Centralny', 'Plac Centralny', 'Plac Centralny'], ['Socrealistyczne serce Nowej Huty', 'The socialist-realist heart of Nowa Huta', 'Il cuore di Nowa Huta in stile realsocialista'],
    50.0722, 20.0372, 'plac Centralny', 'Nowa Huta', 30, ['culture', 'outdoors'], ['art'], FREE],
  ['laki', 'park', ['Łąki Nowohuckie', 'Nowa Huta Meadows', 'I prati di Nowa Huta'], ['Dzika łąka tuż za blokami', 'A wild meadow right behind the blocks', 'Un prato selvatico subito dietro i palazzi'],
    50.0675, 20.0345, 'al. Jana Pawła II', 'Nowa Huta', 40, ['outdoors', 'calm'], [], FREE],
  ['arka', 'church', ['Arka Pana', 'The Lord’s Ark', 'L’Arca del Signore'], ['Kościół, który mieszkańcy budowali latami', 'The church people here spent years building', 'La chiesa che la gente costruì per anni'],
    50.085, 20.0291, 'ul. Obrońców Krzyża 1', 'Nowa Huta', 30, ['culture', 'calm'], ['art'], HOURS],
  ['mogila', 'church', ['Opactwo Cystersów w Mogile', 'Mogiła Abbey', 'Abbazia di Mogiła'], ['Gotyk i freski z dala od tłumów', 'Gothic arches and frescoes far from the crowds', 'Gotico e affreschi lontano dalla folla'],
    50.0645, 20.0533, 'ul. Klasztorna 11', 'Nowa Huta', 40, ['culture', 'calm'], ['art'], HOURS],
  ['wanda', 'view', ['Kopiec Wandy', 'Wanda Mound', 'Tumulo di Wanda'], ['Prastary kopiec na skraju huty', 'An ancient mound at the edge of the steelworks', 'Un tumulo antichissimo ai margini dell’acciaieria'],
    50.0703, 20.0681, 'ul. Ujastek Mogilski', 'Nowa Huta', 30, ['outdoors', 'calm'], [], FREE],
  /* ─── za miastem ─── */
  ['wieliczka', 'museum', ['Kopalnia Soli „Wieliczka”', 'Wieliczka Salt Mine', 'Miniera di sale di Wieliczka'], ['Kaplica z soli głęboko pod ziemią', 'A chapel carved in salt, deep underground', 'Una cappella scolpita nel sale, nel profondo della terra'],
    49.9828, 20.0556, 'ul. Daniłowicza 10, Wieliczka', 'Wieliczka', 180, ['culture'], ['art'], ASK, 'https://www.kopalnia.pl'],
];

const text = ([pl, en, it]: Text): L10n => ({ pl, en, it });

/** Close enough for a day out, but by the pin they belong to the next town. */
const NEXT_DOOR: Readonly<Record<string, TownRef>> = {
  tyniec: { id: 'pl-raczna', name: { pl: 'Rączna', en: '', it: '' }, country: 'PL' },
  wieliczka: { id: 'pl-wieliczka', name: { pl: 'Wieliczka', en: '', it: '' }, country: 'PL' },
};

export const SPOTS: readonly CitySpot[] = LINES.map(([id, kind, name, note, lat, lng, address, district, stayMin, moods, interests, check, link = null, cover = null]) => ({
  id: `spot-${id}`, kind, name: text(name), note: text(note), lat, lng, address: address.includes('Wieliczka') ? address : `${address}, Kraków`, district, stayMin, moods, interests, check, link, cover,
  ...(NEXT_DOOR[id] && { town: NEXT_DOOR[id] }),
}));
