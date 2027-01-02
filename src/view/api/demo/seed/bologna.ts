/**
 * Bologna of the demo: ten invented places with eight events, four stories and ten guests. Prices are in euro.
 * It is read only by somebody who goes to Italy (`engine.ts`), so a phone in Kraków never carries it.
 * Streets and districts are real, the house numbers stand beyond the last real door. The words were written in Italian first.
 */
import type { BaseRows } from '../store';
import { addDays, instant, iso } from '../time';
import { eventRows, spotRows, storyRows, venueId, venueRows, type Calendar, type SampleEvent, type SampleStory } from './city';
import { history, person, type Visit } from './people';
import { BOLOGNA, BOLOGNA_SPOTS } from './spots-bologna';
import { ONE, daily, dish, l, veg, vegan, type SampleVenue } from './venues';

const PLACES: SampleVenue[] = [
  {
    key: 'bruciapelo', name: 'A Bruciapelo', kind: 'restaurant', plan: 'pro', street: 'Via del Pratello 211', district: 'Pratello', lat: 44.4955, lng: 11.33213, price: 1,
    moods: ['foodie', 'party'], photos: ['pizza-1', 'pizza-2', 'oferta-lemoniada', 'ogrod-2'], hue: 32, code: 'BRVCP222', seats: 40, week: daily('12:00', '00:00'),
    tagline: l('Dziewięćdziesiąt sekund i jeszcze parzy', 'Ninety seconds and still too hot', 'Novanta secondi e scotta ancora'),
    about: l(
      'Piec na bukowe drewno, ciasto, które odpoczywa dwa dni, i stoliki jeden przy drugim. Je się rękami i gada z sąsiadami, bo i tak ich słychać.',
      'A beech-wood oven, dough that rests for two days and tables pushed together. You eat with your hands and talk to your neighbours; you’ll hear them anyway.',
      'Forno a legna di faggio, impasto che riposa due giorni, tavoli attaccati. Si mangia con le mani e si parla con i vicini, tanto li senti comunque.',
    ),
    menu: [
      { name: l('Pizze', 'Pizzas', 'Pizze'), items: [
        dish(l('Margherita', 'Margherita', 'Margherita'), 8, ['gluten', 'milk'], { diet: veg }),
        dish(l('Marinara ze świeżym oregano', 'Marinara with fresh oregano', 'Marinara con origano fresco'), 6.5, ['gluten'], { diet: vegan }),
        dish(l('Pikantne salami i miód', 'Spicy salami and honey', 'Salame piccante e miele'), 11, ['gluten', 'milk'], { diet: ['spicy'] }),
        dish(l('Mortadela, stracciatella i pistacje', 'Mortadella, stracciatella and pistachio', 'Mortadella, stracciatella e pistacchio'), 13, ['gluten', 'milk', 'nuts']),
      ] },
      { name: l('Do picia', 'Thirsty?', 'Da bere'), items: [
        dish(l('Lemoniada z miętą', 'Lemonade with mint', 'Limonata con menta'), 4, [], { diet: vegan }),
        dish(l('Woda z dzbanka', 'Jug of water', 'Acqua in caraffa'), 1, []),
      ] },
    ],
    offers: [
      { id: 'bruciapelo-1', title: l('Lemoniada do pizzy gratis', 'Free lemonade with your pizza', 'Limonata gratis con la pizza'), terms: ONE, reward: { type: 'gift' }, cost: 200, daily: 5 },
    ],
  },
  {
    key: 'lume', name: 'A Lume di Naso', kind: 'restaurant', plan: 'pro', street: 'Via Mirasole 87', district: 'Santo Stefano', lat: 44.48716, lng: 11.3414, price: 3,
    moods: ['romantic', 'foodie'], photos: ['wieczor-1', 'ogrod-2', 'oferta-ciasto'], hue: 348, code: 'KVMEE333', seats: 40, week: daily('19:00', '23:30'),
    tagline: l('Je się przy świecach, gotuje na oko', 'We dine by candle and cook by eye', 'Si cena a candela, si cucina a occhio'),
    about: l(
      'Ciasto wałkujemy rano, ragù stawiamy jeszcze wcześniej. Na sali nie ma prądu: czterdzieści świec i krótka karta, która zmienia się razem z targiem.',
      'The pasta is rolled in the morning and the ragù starts even earlier. No electric light in the room: forty candles and a short menu that follows the market.',
      'La sfoglia si tira la mattina, il ragù parte prima ancora. Niente luce elettrica in sala: quaranta candele e un menù corto, che cambia con il mercato.',
    ),
    menu: [
      { name: l('Pierwsze dania', 'Pasta and soup', 'Primi'), items: [
        dish(l('Tagliatelle z ragù', 'Tagliatelle with ragù', 'Tagliatelle al ragù'), 13, ['gluten', 'eggs', 'celery', 'milk']),
        dish(l('Tortellini w rosole', 'Tortellini in broth', 'Tortellini in brodo'), 15, ['gluten', 'eggs', 'milk', 'celery']),
        dish(l('Gramigna z białą kiełbasą', 'Gramigna pasta with sausage', 'Gramigna con la salsiccia'), 12, ['gluten', 'eggs', 'milk']),
      ] },
      { name: l('Drugie dania', 'Mains', 'Secondi'), items: [
        dish(l('Kotlet po bolońsku, z szynką i parmezanem', 'Bolognese cutlet with ham and parmesan', 'Cotoletta alla bolognese'), 18, ['gluten', 'eggs', 'milk']),
        dish(l('Pieczony bakłażan z pomidorem', 'Baked aubergine with tomato', 'Melanzana al forno e pomodoro'), 13, [], { diet: vegan }),
      ] },
      { name: l('Desery', 'Desserts', 'Dolci'), items: [
        dish(l('Zuppa inglese, deser z kremem i biszkoptem', 'Zuppa inglese, a custard trifle', 'Zuppa inglese'), 7, ['gluten', 'eggs', 'milk'], { diet: veg }),
      ] },
    ],
    offers: [
      { id: 'lume-1', title: l('Deser od nas', 'Dessert on us', 'Il dolce lo offriamo noi'), terms: l('Do pierwszego albo drugiego dania.', 'With a pasta or a main.', 'Con un primo o un secondo.'), reward: { type: 'gift' }, cost: 400 },
    ],
  },
  {
    key: 'sveglio', name: 'Quasi Sveglio', kind: 'cafe', plan: 'pro', street: 'Via delle Moline 73', district: 'Zona universitaria', lat: 44.4982, lng: 11.34729, price: 1,
    moods: ['calm', 'foodie'], photos: ['kawiarnia-2', 'kawiarnia-1', 'oferta-ciasto', 'piekarnia-1'], hue: 165, code: 'SVEGK444', seats: 6, week: daily('07:00', '20:00'),
    tagline: l('Najpierw kawa, potem pytania', 'Coffee first, questions later', 'Prima il caffè, poi le domande'),
    about: l(
      'Lada, sześć stołków i nikt nie pyta, co słychać, przed drugim łykiem. Palimy jasno, a w sesji otwieramy godzinę wcześniej.',
      'One counter, six stools and nobody asks how you are before the second sip. We roast light and open an hour earlier during exams.',
      'Un bancone, sei sgabelli e nessuno che ti chiede come va prima del secondo sorso. Tostiamo chiaro e in sessione d’esami apriamo un’ora prima.',
    ),
    menu: [
      { name: l('Kawa', 'Coffee', 'Caffè'), items: [
        dish(l('Espresso', 'Espresso', 'Espresso'), 1.4, [], { diet: vegan }),
        dish(l('Cappuccino', 'Cappuccino', 'Cappuccino'), 1.8, ['milk'], { diet: veg }),
        dish(l('Flat white na owsianym', 'Oat flat white', 'Flat white all’avena'), 3.2, ['gluten'], { diet: vegan }),
        dish(l('Przelew dnia', 'Filter of the day', 'Filtro del giorno'), 3.5, [], { diet: vegan, note: l('Zapytaj, co dziś w młynku', 'Ask what is in the grinder today', 'Chiedi cosa c’è oggi nel macinino') }),
      ] },
      { name: l('Do maczania', 'For dunking', 'Da inzuppare'), items: [
        dish(l('Bolońskie ciasto ryżowe', 'Bolognese rice cake', 'Torta di riso'), 4, ['eggs', 'milk', 'nuts'], { diet: veg }),
        dish(l('Kruche ciastko z konfiturą mostarda', 'Shortcrust pocket with fruit mostarda', 'Raviola con la mostarda'), 2.5, ['gluten', 'eggs', 'milk', 'mustard'], { diet: veg }),
      ] },
    ],
    offers: [
      { id: 'sveglio-1', title: l('Przelew gratis', 'A free filter coffee', 'Un filtro gratis'), terms: ONE, reward: { type: 'gift' }, cost: 300 },
    ],
  },
  {
    key: 'ondina', name: 'Il Portico della Zia Ondina', kind: 'cafe', plan: 'pro', street: 'Via Broccaindosso 134', district: 'Santo Stefano', lat: 44.49258, lng: 11.35509, price: 2,
    moods: ['romantic', 'outdoors', 'calm'], photos: ['ogrod-1', 'ogrod-2', 'wieczor-1', 'oferta-lemoniada'], hue: 132, code: 'NDNAA555', seats: 30, week: daily('15:00', '00:00'),
    tagline: l('Podwórze, hortensje i sto żarówek', 'A courtyard, hydrangeas and a hundred bulbs', 'Cortile, ortensie e cento lampadine'),
    about: l(
      'Spod arkad tego nie widać: pchnij zieloną bramę i idź w stronę hortensji. Latem leżaki, zimą koce i rozpalony piec. Psy wchodzą pierwsze.',
      'You can’t see it from the portico: push the green door and head for the hydrangeas. Deckchairs in summer, blankets and a lit stove in winter. Dogs go in first.',
      'Dal portico non si vede: spingi il portone verde e vai verso le ortensie. D’estate le sdraio, d’inverno coperte e stufa accesa. I cani entrano per primi.',
    ),
    menu: [
      { name: l('Z kuchni ciotki', 'From auntie’s kitchen', 'Dalla cucina della zia'), items: [
        dish(l('Krucha tarta z jeżynami', 'Blackberry tart', 'Crostata di more'), 5, ['gluten', 'eggs', 'milk'], { diet: veg }),
        dish(l('Crescentine z serkiem squacquerone', 'Crescentine with squacquerone cheese', 'Crescentine con squacquerone'), 9, ['gluten', 'milk'], { diet: veg }),
        dish(l('Deska z mortadelą', 'Mortadella board', 'Tagliere con la mortadella'), 11, ['nuts']),
      ] },
      { name: l('Do picia', 'Thirsty?', 'Da bere'), items: [
        dish(l('Lemoniada cioci', 'Auntie’s lemonade', 'Limonata della zia'), 4.5, [], { diet: vegan }),
        dish(l('Mrożona herbata z brzoskwinią', 'Iced peach tea', 'Tè freddo alla pesca'), 4, [], { diet: vegan }),
      ] },
    ],
    offers: [
      { id: 'ondina-1', title: l('Lemoniada na leżaku gratis', 'A free deckchair lemonade', 'Una limonata sulla sdraio'), terms: ONE, reward: { type: 'gift' }, cost: 250 },
    ],
  },
  {
    key: 'sbrodolo', name: 'Sbrodolo', kind: 'sweets', plan: 'base', street: 'Via San Felice 196', district: 'San Felice', lat: 44.49745, lng: 11.33224, price: 1,
    moods: ['foodie', 'outdoors'], photos: ['lody-1', 'oferta-ciasto', 'oferta-lemoniada', 'ogrod-1'], hue: 225, code: 'SBRDD666', week: daily('12:00', '23:30'),
    tagline: l('Bez plam się nie liczy', 'No stains, doesn’t count', 'Se non ti sporchi, non vale'),
    about: l(
      'Dwanaście smaków dziennie, kręconych rano. Dwa są tajemnicą, dopóki nie spróbujesz. Serwetki są gratis i wszystkie się przydadzą.',
      'Twelve flavours a day, churned in the morning. Two stay secret until you taste them. Napkins are free and you’ll need them all.',
      'Dodici gusti al giorno, mantecati la mattina. Due restano segreti finché non li assaggi. I tovaglioli sono gratis e servono tutti.',
    ),
    menu: [
      { name: l('Rożki i kubeczki', 'Cones and cups', 'Coni e coppette'), items: [
        dish(l('Dwa smaki', 'Two flavours', 'Due gusti'), 3, ['milk', 'nuts'], { diet: veg }),
        dish(l('Trzy smaki', 'Three flavours', 'Tre gusti'), 3.8, ['milk', 'nuts'], { diet: veg }),
        dish(l('Gorzka czekolada na wodzie', 'Dark chocolate sorbet', 'Fondente all’acqua'), 3, [], { diet: vegan }),
        dish(l('Smak-niespodzianka', 'Mystery flavour', 'Gusto a sorpresa'), 3, ['milk', 'nuts', 'eggs'], { note: l('Alergeny powiemy Ci na ucho', 'We’ll whisper the allergens to you', 'Gli allergeni te li diciamo all’orecchio') }),
      ] },
    ],
    offers: [
      { id: 'sbrodolo-1', title: l('Drugi smak dorzucamy my', 'The second flavour is on us', 'Il secondo gusto lo mettiamo noi'), terms: ONE, reward: { type: 'gift' }, cost: 150 },
    ],
  },
  {
    key: 'buonora', name: 'Buonora', kind: 'sweets', plan: 'pro', street: 'Via Augusto Righi 58', district: 'Zona universitaria', lat: 44.49894, lng: 11.34507, price: 1,
    moods: ['foodie', 'calm'], photos: ['piekarnia-1', 'oferta-ciasto', 'kawiarnia-2', 'wydarzenie-targ'], hue: 74, code: 'BVNRA777', week: daily('06:00', '19:30'),
    tagline: l('Kiedy wstajesz, my już skończyliśmy', 'By the time you’re up, we’re done', 'Quando ti alzi, noi abbiamo già finito'),
    about: l(
      'Piec rozpalamy o trzeciej, pierwsza blacha wychodzi o szóstej. W południe zostają okruszki i crescenta, którą na szczęście pieczemy drugi raz.',
      'The oven goes on at three and the first batch is out at six. By noon there are crumbs left and crescenta, which luckily we bake again.',
      'Il forno si accende alle tre, la prima infornata esce alle sei. A mezzogiorno restano le briciole e la crescenta, che per fortuna rifacciamo.',
    ),
    menu: [
      { name: l('Z pieca', 'From the oven', 'Dal forno'), items: [
        dish(l('Croissant maślany', 'Butter croissant', 'Croissant al burro'), 1.6, ['gluten', 'milk', 'eggs'], { diet: veg }),
        dish(l('Bułka z cynamonem', 'Cinnamon bun', 'Girella alla cannella'), 2.2, ['gluten', 'milk', 'eggs'], { diet: veg }),
        dish(l('Crescenta ze skwarkami', 'Crescenta with pork crackling', 'Crescenta con i ciccioli'), 2.5, ['gluten']),
        dish(l('Chleb na zakwasie, bochenek', 'Sourdough loaf', 'Pagnotta a lievito madre'), 5.5, ['gluten'], { diet: vegan }),
      ] },
      { name: l('Na ladzie', 'On the counter', 'Al banco'), items: [
        dish(l('Cappuccino', 'Cappuccino', 'Cappuccino'), 1.7, ['milk'], { diet: veg }),
      ] },
    ],
    offers: [
      { id: 'buonora-1', title: l('Croissant do kawy gratis', 'Free croissant with coffee', 'Croissant gratis con il caffè'), terms: l('Do jedenastej, póki są na ladzie.', 'Until eleven, while they last.', 'Fino alle undici, finché ce n’è.'), reward: { type: 'gift' }, cost: 200 },
    ],
  },
  {
    key: 'fracasso', name: 'Fracasso', kind: 'club', plan: 'vip', street: 'Via Mascarella 163', district: 'Zona universitaria', lat: 44.50064, lng: 11.35125, price: 2,
    moods: ['party', 'culture'], photos: ['scena-1', 'scena-2', 'oferta-lemoniada', 'winyle-1'], hue: 322, code: 'FRCSS888', week: daily('20:00', '03:00'),
    tagline: l('Mała piwnica, wielki hałas', 'Small cellar, big noise', 'Cantina piccola, rumore grande'),
    about: l(
      'Sklepiona piwnica na osiemdziesiąt osób z nagłośnieniem na trzysta. W czwartki jazz, w piątki garaż, w soboty nie wiadomo. Zatyczki daje bar.',
      'A vaulted cellar for eighty with a sound system for three hundred. Jazz on Thursdays, garage on Fridays, Saturdays nobody knows. The bar has earplugs.',
      'Una cantina a volta per ottanta persone e un impianto per trecento. Jazz il giovedì, garage il venerdì, il sabato non si sa. I tappi li dà il bar.',
    ),
    menu: [
      { name: l('Przy barze', 'At the bar', 'Al bar'), items: [
        dish(l('Lemoniada imbirowa', 'Ginger lemonade', 'Limonata allo zenzero'), 5, [], { diet: vegan }),
        dish(l('Tonik z rozmarynem', 'Tonic with rosemary', 'Tonica al rosmarino'), 5, [], { diet: vegan }),
        dish(l('Bułka z mortadelą po koncercie', 'After-show mortadella roll', 'Panino con la mortadella, dopo il concerto'), 6, ['gluten']),
      ] },
    ],
    offers: [
      { id: 'fracasso-1', title: l('Lemoniada imbirowa gratis', 'Free ginger lemonade', 'Limonata allo zenzero gratis'), terms: l('Do północy.', 'Until midnight.', 'Fino a mezzanotte.'), reward: { type: 'gift' }, cost: 200 },
    ],
  },
  {
    key: 'fruscio', name: 'Fruscio', kind: 'shop', plan: 'base', street: 'Via Nosadella 92', district: 'Saragozza', lat: 44.49201, lng: 11.33523, price: 2,
    moods: ['culture', 'calm'], photos: ['winyle-1', 'scena-2', 'ksiazki-2'], hue: 195, code: 'FRSCE999', week: daily('10:30', '19:30'),
    tagline: l('Płyty, które już coś przeżyły', 'Records that have lived a little', 'Dischi che hanno già vissuto'),
    about: l(
      'Kilka tysięcy winyli, dwa gramofony do odsłuchu i fotel, z którego nikt nie chce wstać. Kupujemy też całe kolekcje, ale najpierw kawa.',
      'A few thousand records, two turntables to listen on and an armchair nobody wants to leave. We buy whole collections too, but coffee first.',
      'Qualche migliaio di vinili, due giradischi per l’ascolto e una poltrona che nessuno lascia volentieri. Compriamo anche collezioni intere, ma prima un caffè.',
    ),
    menu: [
      { name: l('Na ladzie', 'On the counter', 'Al banco'), items: [
        dish(l('Płyta z pudła „bierz w ciemno”', 'A blind pick from the crate', 'Un disco a scatola chiusa'), 5, []),
        dish(l('Czyszczenie płyty', 'Record cleaning', 'Lavaggio di un disco'), 2.5, []),
        dish(l('Kawa z kawiarki', 'Moka pot coffee', 'Caffè della moka'), 1, [], { diet: vegan }),
      ] },
    ],
    offers: [
      { id: 'fruscio-1', title: l('Płyta z pudła „bierz w ciemno”', 'A blind pick from the crate', 'Un disco a scatola chiusa'), terms: l('Z pudła przy drzwiach.', 'From the crate by the door.', 'Dalla cassa vicino alla porta.'), reward: { type: 'gift' }, cost: 350 },
    ],
  },
  {
    key: 'segnalibro', name: 'Libreria al Segnalibro Perduto', kind: 'shop', plan: 'pro', street: 'Via Marsala 79', district: 'Centro', lat: 44.49725, lng: 11.34571, price: 1,
    moods: ['calm', 'culture'], photos: ['ksiazki-1', 'ksiazki-2', 'kawiarnia-2'], hue: 300, code: 'SGNBR234', seats: 12, week: daily('10:00', '21:00'),
    tagline: l('Kanapa, herbata i jeszcze jeden rozdział', 'A sofa, a tea and one more chapter', 'Un divano, un tè e ancora un capitolo'),
    about: l(
      'Książki używane i nowe, ułożone według nastroju. W pudełku przy wejściu leżą zakładki znalezione w książkach: bilety, zdjęcia, jeden przepis. Jeśli któraś jest twoja, zabierz ją.',
      'Books old and new, sorted by mood. The box by the door holds bookmarks we found inside them: train tickets, photos, one recipe. If it’s yours, take it back.',
      'Libri usati e nuovi, in ordine di umore. Nella scatola all’ingresso ci sono i segnalibri trovati nei libri: biglietti del treno, foto, una ricetta. Se è tuo, riprendilo.',
    ),
    menu: [
      { name: l('Do czytania', 'While you read', 'Mentre leggi'), items: [
        dish(l('Dzbanek herbaty na dwoje', 'Pot of tea for two', 'Teiera per due'), 5, [], { diet: vegan }),
        dish(l('Gorąca czekolada', 'Hot chocolate', 'Cioccolata calda'), 4, ['milk'], { diet: veg }),
        dish(l('Szarlotka', 'Apple pie', 'Torta di mele'), 4, ['gluten', 'eggs', 'milk'], { diet: veg }),
      ] },
    ],
    offers: [
      { id: 'segnalibro-1', title: l('Dzbanek herbaty do książki', 'Pot of tea with your book', 'Una teiera con il tuo libro'), terms: l('Przy zakupie dowolnej książki.', 'When you buy any book.', 'Con l’acquisto di un libro.'), reward: { type: 'gift' }, cost: 150 },
    ],
  },
  {
    key: 'gomiti', name: 'Teatrino dei Gomiti', kind: 'culture', plan: 'pro', street: 'Via Santo Stefano 241', district: 'Santo Stefano', lat: 44.48832, lng: 11.35193, price: 1,
    moods: ['culture', 'romantic'], photos: ['scena-2', 'wydarzenie-film', 'scena-1'], hue: 354, code: 'GMTEE567', week: daily('17:00', '23:00'),
    tagline: l('Trzydzieści osiem miejsc, siedemdziesiąt sześć łokci', 'Thirty-eight seats, seventy-six elbows', 'Trentotto posti, settantasei gomiti'),
    about: l(
      'Scena szeroka na trzy metry i widownia, na której chcąc nie chcąc wszyscy się poznają. Komedie, kino nieme z pianinem, a w niedziele marionetki.',
      'A stage three metres wide and stalls where you get to know everyone, like it or not. Comedies, silent films with a piano and puppets on Sundays.',
      'Un palco largo tre metri e una platea dove ci si conosce per forza. Commedie, cinema muto con il pianoforte e la domenica le marionette.',
    ),
    menu: [
      { name: l('Bilety', 'Tickets', 'Biglietti'), items: [
        dish(l('Normalny', 'Full price', 'Intero'), 10, []),
        dish(l('Do 14 lat', 'Under 14', 'Sotto i 14 anni'), 5, []),
      ] },
      { name: l('W przerwie', 'In the interval', 'Nell’intervallo'), items: [
        dish(l('Popcorn z rozmarynem', 'Rosemary popcorn', 'Popcorn al rosmarino'), 2.5, [], { diet: vegan }),
        dish(l('Gorąca herbata', 'Hot tea', 'Tè caldo'), 2, [], { diet: vegan }),
      ] },
    ],
    offers: [
      { id: 'gomiti-1', title: l('Popcorn do biletu gratis', 'Free popcorn with your ticket', 'Popcorn gratis con il biglietto'), terms: l('Zanim zgasną światła.', 'Before the lights go down.', 'Prima che si spengano le luci.'), reward: { type: 'gift' }, cost: 120 },
    ],
  },
];

const events = ({ today, next }: Calendar): SampleEvent[] => [
  ['portici', null, 'other', today, '18:00', '20:00', 0, null, l('Arkadami aż na San Luca', 'Under the porticoes to San Luca', 'Sotto i portici fino a San Luca'),
    l('Idziemy powoli, 666 łuków i ani kropli deszczu na głowę. Na górze patrzymy na miasto i łapiemy oddech.', 'We climb slowly: 666 arches and not a drop of rain on you. At the top we look at the city and catch our breath.', 'Si sale piano, 666 archi e neanche una goccia d’acqua. In cima si guarda la città e si riprende fiato.'),
    { name: 'Porta Saragozza', address: 'Porta Saragozza, Bologna', lat: 44.4904, lng: 11.3305 }],
  ['mercatino', null, 'market', next([6, 7], 1), '09:00', '14:00', 0, 'wydarzenie-targ', l('Targ sąsiedzki', 'Neighbours’ market', 'Mercatino dei vicini'),
    l('Warzywa, sery, miód i jeden pan, który za darmo udziela rad, o które nikt nie prosił.', 'Vegetables, cheese, honey and a gentleman who gives free advice nobody asked for.', 'Verdure, formaggi, miele e un signore che regala consigli non richiesti.'),
    { name: 'Piazza San Francesco', address: 'Piazza San Francesco, Bologna', lat: 44.4952, lng: 11.3358 }],
  ['cuore', 'sveglio', 'workshop', next([6, 7], 1), '10:00', '12:00', 18, 'kawiarnia-2', l('Warsztat: serduszko w mleku', 'Workshop: a heart in the milk', 'Laboratorio: un cuore nel latte'),
    l('Uczymy się rysować mlekiem. Nieudane wypijamy.', 'We learn to draw with milk. The failures get drunk.', 'Impariamo a disegnare con il latte. Quelli venuti male li beviamo.')],
  ['sfoglia', 'lume', 'workshop', next([6, 7], 1), '15:00', '18:00', 35, 'wieczor-1', l('Wszyscy wałkujemy makaron', 'Everyone rolls pasta', 'Tutti a tirare la sfoglia'),
    l('Każdy dostaje wałek i mistrzynię, która nie wybacza. Co zrobisz, to zjesz.', 'A rolling pin each and a teacher who forgives nothing. You eat what you make.', 'Un mattarello a testa e una sfoglina che non perdona. Quello che fai, lo mangi.')],
  ['giuggiole', 'fracasso', 'music', next([5, 6], 1), '21:00', '23:30', 12, 'scena-2', l('Quartetto Brodo di Giuggiole', 'Quartetto Brodo di Giuggiole', 'Quartetto Brodo di Giuggiole'),
    l('Czworo ludzi, jeden kontrabas i żadnych planów na bis. Jazz, przy którym da się tupać.', 'Four people, one double bass and no plan for an encore. Jazz you can stamp your feet to.', 'Quattro persone, un contrabbasso e nessun piano per il bis. Jazz da battere il piede.')],
  ['muto', 'gomiti', 'film', next([5, 6, 7], 2), '19:30', '21:45', 8, 'wydarzenie-film', l('Kino nieme z pianinem', 'Silent film with live piano', 'Cinema muto con pianoforte'),
    l('Stara komedia, pianino na żywo i kawałek ciasta w cenie biletu.', 'An old comedy, a live piano and a slice of cake included in the ticket.', 'Una vecchia comica, il pianoforte dal vivo e una fetta di torta compresa nel biglietto.')],
  ['pagina', 'segnalibro', 'art', next([2, 3, 4], 1), '18:00', '19:30', 0, 'ksiazki-2', l('Każdy po stronie', 'A page each', 'Una pagina a testa'),
    l('Czytamy na głos, każdy jedną stronę. Można też tylko słuchać.', 'We read aloud, one page each. Just listening is fine too.', 'Si legge ad alta voce, una pagina ciascuno. Va bene anche solo ascoltare.')],
  ['comando', 'gomiti', 'party', next([4, 5], 2), '21:00', '22:30', 10, 'scena-1', l('Komedia na życzenie', 'Comedy to order', 'Commedia a comando'),
    l('Widownia zamawia, aktorzy kombinują. Pomidorów prosimy nie rzucać.', 'The audience orders, the actors cope. No tomatoes, please.', 'Il pubblico ordina, gli attori si arrangiano. Niente pomodori, grazie.')],
];

const STORIES: SampleStory[] = [
  ['buonora', '16:30', 'piekarnia-1', l('Druga blacha bułek z cynamonem właśnie wyszła.', 'Second batch of cinnamon swirls, out now.', 'Seconda infornata di girelle, fuori adesso.'), { to: 'offer', id: 'o-buonora-1' }, 52],
  ['sveglio', '15:10', 'kawiarnia-2', l('Dziś w młynku Etiopia. Smakuje jak herbata z brzoskwinią.', 'Ethiopia in the grinder today. Tastes like peach tea.', 'Oggi nel macinino c’è un Etiopia. Sa di tè alla pesca.'), { to: 'event', id: 'e-cuore' }, 31],
  ['ondina', '16:05', 'ogrod-2', l('Żarówki policzone: sto jeden.', 'Bulbs counted: one hundred and one.', 'Lampadine contate: centouno.'), null, 24],
  ['fracasso', '17:00', 'scena-1', l('Próba dźwięku. Sąsiedzi już wiedzą.', 'Sound check. The neighbours already know.', 'Prova suono. I vicini lo sanno già.'), { to: 'event', id: 'e-giuggiole' }, 96],
];

const GUESTS = { marta: 'Marta', oreste: 'Oreste', nives: 'Nives', tullio: 'Tullio', ginevra: 'Ginevra', ivo: 'Ivo', dalila: 'Dalila', rocco: 'Rocco', pippo: 'Pippo', ilde: 'Ilde' };
const REVIEWS: [who: keyof typeof GUESTS, venue: string, daysAgo: number, stars: 1 | 2 | 3 | 4 | 5, text: string][] = [
  ['marta', 'bruciapelo', 5, 5, 'Il cornicione da solo vale la fila. E la fila c’è.'],
  ['oreste', 'bruciapelo', 16, 4, 'Mi sono bruciato la lingua. Colpa mia, c’era scritto fuori.'],
  ['nives', 'lume', 12, 5, 'Il ragù di mia nonna era più buono. Ma mia nonna non accendeva le candele.'],
  ['tullio', 'lume', 23, 4, 'Porzioni vere, luce poca. Il conto l’ho letto con il telefono.'],
  ['ginevra', 'sveglio', 19, 5, 'Ho dato tre esami grazie a questo sgabello.'],
  ['ivo', 'sveglio', 30, 5, 'Non mi hanno parlato fino al secondo caffè. Perfetto.'],
  ['dalila', 'ondina', 26, 5, 'Tre volte davanti al portone senza trovarlo. La quarta non volevo più uscire.'],
  ['rocco', 'ondina', 37, 4, 'Il cane si è preso la sdraio migliore. Giusto così.'],
  ['pippo', 'sbrodolo', 33, 5, 'La sorpresa era basilico e fragola. La camicia non si è salvata.'],
  ['marta', 'sbrodolo', 44, 4, 'Pistacchio serio. Coda lunga ma svelta.'],
  ['ilde', 'buonora', 40, 5, 'La crescenta è finita davanti a me. Sono tornata il giorno dopo alle sette.'],
  ['ivo', 'buonora', 11, 5, 'Esco di casa seguendo l’odore.'],
  ['rocco', 'fracasso', 7, 5, 'Il contrabbasso mi ha spostato la sedia.'],
  ['dalila', 'fracasso', 18, 4, 'Bello e fortissimo. Prendete i tappi.'],
  ['ginevra', 'segnalibro', 21, 5, 'Ho ritrovato il mio segnalibro del liceo. Giuro.'],
  ['tullio', 'segnalibro', 32, 4, 'Il divano inghiotte le persone. Portate un amico che vi tiri fuori.'],
  ['pippo', 'gomiti', 28, 5, 'Sono entrato da solo e uscito con due amici e un livido.'],
  ['nives', 'gomiti', 39, 5, 'Dalla prima fila puoi allacciare le scarpe agli attori.'],
];

export function bolognaSeed(calendar: Calendar): BaseRows {
  const { today } = calendar;
  const at = (daysAgo: number, time: string) => iso(instant(addDays(today, -daysAgo), time));
  const visits = new Map<string, Visit[]>();
  for (const [who, venue, days] of REVIEWS) visits.set(who, [...(visits.get(who) ?? []), [days, venue, '19:30']]);
  const all = [...visits].map(([who, list]) => history(`p-${who}`, list, today, PLACES));
  return {
    ...venueRows(calendar, PLACES, BOLOGNA, 'Bologna', '+39 051 000 00'),
    events: eventRows(calendar, events(calendar), BOLOGNA), stories: storyRows(calendar, STORIES), spots: spotRows(BOLOGNA_SPOTS),
    people: Object.entries(GUESTS).map(([key, name], n) => ({ ...person(key, name, at(88 - n * 3, '12:00')), locale: 'it' })),
    taps: all.flatMap(({ taps }) => taps),
    ledger: all.flatMap(({ ledger }) => ledger),
    reviews: REVIEWS.map(([who, venue, days, stars, text], n) => ({
      id: `rv-bo-${n}`, demo: true, venueId: venueId(venue), personId: `p-${who}`, stars, text, visitedOn: addDays(today, -days), at: at(days - 1, '10:15'), reply: null,
    })),
  };
}
