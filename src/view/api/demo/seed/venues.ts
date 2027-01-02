/** Twelve invented places. The streets are real, the house numbers and the places are not. */
import type { Allergen, DietTag, HoursRange, L10n, Mood, OfferReward, OfferWindow, PlanId, VenueKind, WeekHours } from '../../contract';
import type { SampleId } from './photos';

export const l = (pl: string, en: string, it: string): L10n => ({ pl, en, it });

export interface SampleDish {
  name: L10n;
  zl: number;
  allergens: Allergen[];
  diet?: DietTag[];
  note?: L10n;
  /** Lower price: what it cost before, the lowest in 30 days. */
  was?: { zl: number; lowest: number };
  soldOut?: true;
  photo?: SampleId;
}
export interface SampleOffer {
  id: string;
  title: L10n;
  terms: L10n;
  reward: OfferReward;
  cost: number;
  stock?: number;
  perGuest?: number;
  /** Pieces a day in the scratch card. */
  daily?: number;
  window?: OfferWindow;
  photo?: SampleId;
}
export interface SampleVenue {
  /** The rows are called `v-<key>`, `stand-<key>`. */
  key: string;
  name: string;
  kind: VenueKind;
  plan: PlanId;
  street: string;
  district: string;
  lat: number;
  lng: number;
  price: 1 | 2 | 3;
  moods: Mood[];
  photos: SampleId[];
  /** The colour its owner chose. Left out = that of the first photo. */
  hue?: number;
  tagline: L10n;
  about: L10n;
  week: WeekHours;
  code: string;
  /** Seats for guests with a booking; left out = no bookings. */
  seats?: number;
  menu: { name: L10n; items: SampleDish[] }[];
  offers: SampleOffer[];
}

const h = (open: string, close: string): HoursRange[] => [{ open, close }];
const week = (mon: HoursRange[], thu: HoursRange[], fri: HoursRange[], sat: HoursRange[], sun: HoursRange[]): WeekHours =>
  ({ 1: mon, 2: thu, 3: thu, 4: thu, 5: fri, 6: sat, 7: sun });
export const daily = (open: string, close: string): WeekHours => week(h(open, close), h(open, close), h(open, close), h(open, close), h(open, close));

export const dish = (name: L10n, zl: number, allergens: Allergen[], more: Omit<SampleDish, 'name' | 'zl' | 'allergens'> = {}): SampleDish => ({ name, zl, allergens, ...more });
export const veg: DietTag[] = ['vegetarian'];
export const vegan: DietTag[] = ['vegetarian', 'vegan'];
export const ONE = l('Jeden kupon na osobę.', 'One coupon per person.', 'Un coupon a persona.');
const DRINKS = l('Do picia', 'Thirsty?', 'Da bere');
const LEMONADE = l('Lemoniada z cytryną i miętą', 'Lemon and mint lemonade', 'Limonata con menta');
const ESPRESSO = l('Espresso', 'Espresso', 'Espresso');

export const VENUES: SampleVenue[] = [
  {
    key: 'zorzyk', name: 'Zorzyk', kind: 'cafe', plan: 'pro', street: 'ul. Józefa 98', district: 'Kazimierz', lat: 50.05093, lng: 19.94655, price: 2,
    moods: ['calm', 'foodie'], photos: ['kawiarnia-2', 'oferta-ciasto', 'piekarnia-1'], code: 'ZRZYK222', seats: 18, week: week(h('07:30', '19:00'), h('07:30', '19:00'), h('07:30', '21:00'), h('08:00', '21:00'), h('08:30', '18:00')),
    tagline: l('Kawa, zanim miasto się obudzi', 'Coffee before the city wakes up', 'Il caffè prima che la città si svegli'),
    about: l(
      'Mały bar z dużym oknem od wschodu. Palimy jasno, mielimy na miejscu i chętnie opowiemy, skąd jest dzisiejsze ziarno. Laptop możesz zabrać, ale przy oknie szkoda patrzeć w ekran.',
      'A small bar with a big east-facing window. We roast light, grind to order and love to tell you where today’s beans come from. Laptops are welcome, though the window seat deserves better.',
      'Un piccolo bar con una grande finestra a est. Tostiamo chiaro, maciniamo al momento e ti raccontiamo volentieri da dove arriva il caffè di oggi. Il portatile va bene, ma alla finestra è un peccato.',
    ),
    menu: [
      { name: l('Kawa', 'Coffee', 'Caffè'), items: [
        dish(ESPRESSO, 11, [], { diet: vegan }),
        dish(l('Cappuccino', 'Cappuccino', 'Cappuccino'), 16, ['milk'], { diet: veg, photo: 'kawiarnia-2' }),
        dish(l('Flat white na owsianym', 'Oat flat white', 'Flat white all’avena'), 19, ['gluten'], { diet: vegan }),
        dish(l('Przelew dnia', 'Filter of the day', 'Filtro del giorno'), 18, [], { diet: vegan, note: l('Zapytaj, co dziś w młynku', 'Ask what is in the grinder today', 'Chiedi cosa c’è oggi nel macinino') }),
      ] },
      { name: l('Do kawy', 'With your coffee', 'Con il caffè'), items: [
        dish(l('Sernik z palonym masłem', 'Brown butter cheesecake', 'Cheesecake al burro nocciola'), 22, ['milk', 'eggs', 'gluten'], { diet: veg, photo: 'oferta-ciasto' }),
        dish(l('Bananowy chlebek z orzechami', 'Banana bread with walnuts', 'Banana bread alle noci'), 16, ['gluten', 'nuts', 'eggs'], { diet: veg, was: { zl: 19, lowest: 17 } }),
        dish(l('Tost z twarogiem i rzodkiewką', 'Toast with curd cheese and radish', 'Toast con formaggio fresco e ravanelli'), 24, ['gluten', 'milk'], { diet: veg }),
      ] },
    ],
    offers: [
      { id: 'zorzyk-kawa', title: l('Przelew za darmo', 'Free filter coffee', 'Caffè filtro gratis'), terms: ONE, reward: { type: 'gift' }, cost: 300, stock: 40, daily: 5 },
      { id: 'zorzyk-sernik', title: l('Sernik za pół ceny', 'Half-price cheesecake', 'Cheesecake a metà prezzo'), terms: l('Do każdej kawy.', 'With any coffee.', 'Con qualsiasi caffè.'), reward: { type: 'percent', percent: 50 }, cost: 200, photo: 'oferta-ciasto' },
    ],
  },
  {
    key: 'kromus', name: 'Kromuś', kind: 'sweets', plan: 'pro', street: 'ul. Kalwaryjska 193', district: 'Podgórze', lat: 50.04087, lng: 19.94262, price: 1,
    moods: ['calm', 'foodie'], photos: ['piekarnia-1', 'oferta-ciasto', 'kawiarnia-2', 'wydarzenie-targ'], hue: 74, code: 'KRMUS333', week: week(h('06:00', '18:00'), h('06:00', '18:00'), h('06:00', '18:00'), h('07:00', '16:00'), h('07:00', '14:00')),
    tagline: l('Chleb jeszcze parzy w palce', 'Bread still too hot to hold', 'Il pane che scotta ancora'),
    about: l(
      'Pierwszy bochenek wychodzi o szóstej, ostatni croissant znika zwykle przed południem. Zakwas ma dziewięć lat i własne imię. Przy dwóch stolikach podajemy śniadania.',
      'The first loaf is out at six and the last croissant is usually gone by noon. Our sourdough starter is nine years old and has a name. Breakfast is served at our two tables.',
      'La prima pagnotta esce alle sei, l’ultimo croissant di solito sparisce prima di mezzogiorno. Il lievito madre ha nove anni e un nome tutto suo. Ai due tavolini serviamo la colazione.',
    ),
    menu: [
      { name: l('Z pieca', 'From the oven', 'Dal forno'), items: [
        dish(l('Croissant maślany', 'Butter croissant', 'Croissant al burro'), 9, ['gluten', 'milk', 'eggs'], { diet: veg }),
        dish(l('Bułka z cynamonem', 'Cinnamon bun', 'Girella alla cannella'), 12, ['gluten', 'milk', 'eggs'], { diet: veg, photo: 'piekarnia-1' }),
        dish(l('Chleb na zakwasie, bochenek', 'Sourdough loaf', 'Pagnotta a lievito madre'), 19, ['gluten'], { diet: vegan }),
        dish(l('Drożdżówka ze śliwką', 'Plum sweet roll', 'Brioche alle prugne'), 10, ['gluten', 'milk', 'eggs'], { diet: veg, soldOut: true }),
      ] },
      { name: l('Śniadania', 'Breakfast', 'Colazione'), items: [
        dish(l('Tost z jajkiem i szczypiorkiem', 'Toast with egg and chives', 'Toast con uovo ed erba cipollina'), 23, ['gluten', 'eggs', 'milk'], { diet: veg }),
        dish(l('Kawa z mlekiem', 'Coffee with milk', 'Caffè con latte'), 12, ['milk'], { diet: veg }),
      ] },
    ],
    offers: [{ id: 'kromus-croissant', title: l('Croissant do kawy gratis', 'Free croissant with coffee', 'Croissant gratis con il caffè'), terms: l('Do jedenastej, póki są na ladzie.', 'Until eleven, while they last.', 'Fino alle undici, finché ce n’è.'), reward: { type: 'gift' }, cost: 200, stock: 20, window: { days: [1, 2, 3, 4, 5, 6, 7], from: '07:00', to: '11:00' } }],
  },
  {
    key: 'knotek', name: 'Knotek', kind: 'restaurant', plan: 'pro', street: 'ul. Szeroka 77', district: 'Kazimierz', lat: 50.05228, lng: 19.94874, price: 3,
    moods: ['romantic', 'foodie'], photos: ['wieczor-1', 'ogrod-2', 'oferta-ciasto', 'oferta-lemoniada'], hue: 348, code: 'KNTEK444', seats: 24, week: week([], h('16:00', '22:30'), h('16:00', '23:30'), h('13:00', '23:30'), h('13:00', '21:00')),
    tagline: l('Kolacja przy świecach, bez okazji', 'Candlelit dinner, no occasion needed', 'Cena a lume di candela, senza motivo'),
    about: l(
      'Jeden długi stół, czterdzieści świec i karta, która mieści się na pocztówce. Gotujemy z tego, co rano przyjechało z targu. W poniedziałki odpoczywamy.',
      'One long table, forty candles and a menu that fits on a postcard. We cook what came from the market this morning. On Mondays we rest.',
      'Un tavolo lungo, quaranta candele e un menù che sta su una cartolina. Cuciniamo quello che stamattina è arrivato dal mercato. Il lunedì riposiamo.',
    ),
    menu: [
      { name: l('Na początek', 'To start', 'Per iniziare'), items: [
        dish(l('Burak pieczony w popiele, kozi ser', 'Ash-baked beetroot, goat’s cheese', 'Barbabietola al cartoccio, caprino'), 34, ['milk', 'nuts'], { diet: ['vegetarian', 'gluten_free'] }),
        dish(l('Śledź, jabłko, kwaśna śmietana', 'Herring, apple, sour cream', 'Aringa, mela, panna acida'), 36, ['fish', 'milk']),
      ] },
      { name: l('Główne', 'Mains', 'Secondi'), items: [
        dish(l('Kaczka z wiśnią i kaszą', 'Duck with cherry and buckwheat', 'Anatra con ciliegie e grano saraceno'), 78, ['celery']),
        dish(l('Pstrąg z masłem koperkowym', 'Trout with dill butter', 'Trota al burro e aneto'), 69, ['fish', 'milk'], { diet: ['gluten_free'] }),
        dish(l('Pierogi z dynią i szałwią', 'Pumpkin and sage pierogi', 'Pierogi con zucca e salvia'), 48, ['gluten', 'milk', 'eggs'], { diet: veg }),
      ] },
      { name: l('Na koniec', 'To finish', 'Per finire'), items: [dish(l('Krem z białej czekolady', 'White chocolate cream', 'Crema al cioccolato bianco'), 29, ['milk', 'eggs'], { diet: ['vegetarian', 'gluten_free'] })] },
    ],
    offers: [{ id: 'knotek-deser', title: l('Deser od nas', 'Dessert on us', 'Il dolce lo offriamo noi'), terms: l('Do dania głównego.', 'With a main course.', 'Con un secondo.'), reward: { type: 'gift' }, cost: 400, stock: 30, photo: 'oferta-ciasto' }],
  },
  {
    key: 'siorb', name: 'Siorb', kind: 'restaurant', plan: 'pro', street: 'ul. Starowiślna 197', district: 'Kazimierz', lat: 50.05369, lng: 19.94796, price: 2,
    moods: ['foodie', 'party'], photos: ['ramen-1', 'wydarzenie-targ', 'oferta-lemoniada'], code: 'SRBSRB55', week: daily('00:00', '00:00'),
    tagline: l('Ramen całą dobę. Siorbanie obowiązkowe', 'Ramen around the clock. Slurping required', 'Ramen a tutte le ore. Risucchiare è d’obbligo'),
    about: l(
      'Bulion gotuje się osiemnaście godzin, makaron dwie minuty. Zamawiasz przy ladzie, siadasz ramię w ramię i siorbiesz. Czynne w dzień i w nocy, także w święta.',
      'The broth takes eighteen hours, the noodles two minutes. Order at the counter, sit shoulder to shoulder and slurp. Open day and night, holidays too.',
      'Il brodo cuoce diciotto ore, i noodle due minuti. Ordini al banco, ti siedi gomito a gomito e risucchi. Aperto giorno e notte, anche nei festivi.',
    ),
    menu: [
      { name: l('Miski', 'Bowls', 'Ciotole'), items: [
        dish(l('Shoyu z kurczakiem', 'Chicken shoyu', 'Shoyu al pollo'), 39, ['gluten', 'soy', 'eggs', 'sesame'], { photo: 'ramen-1' }),
        dish(l('Tantanmen na ostro', 'Spicy tantanmen', 'Tantanmen piccante'), 43, ['gluten', 'soy', 'sesame', 'peanuts'], { diet: ['spicy'] }),
        dish(l('Miso z pieczonym kalafiorem', 'Miso with roasted cauliflower', 'Miso con cavolfiore arrosto'), 37, ['gluten', 'soy', 'sesame'], { diet: vegan }),
        dish(l('Dodatkowe jajko', 'Extra egg', 'Uovo in più'), 6, ['eggs', 'soy'], { diet: veg }),
      ] },
      { name: DRINKS, items: [
        dish(l('Mrożona herbata z yuzu', 'Iced yuzu tea', 'Tè freddo allo yuzu'), 15, [], { diet: vegan }),
        dish(l('Herbata genmaicha', 'Genmaicha tea', 'Tè genmaicha'), 12, [], { diet: vegan }),
      ] },
    ],
    offers: [
      { id: 'siorb-jajko', title: l('Jajko do miski gratis', 'Free egg in your bowl', 'Un uovo gratis nella ciotola'), terms: l('Kupon odbierzesz po stuknięciu tego samego dnia.', 'Tap here first, then take the coupon the same day.', 'Prima fai tap qui, poi prendi il coupon in giornata.'), reward: { type: 'gift' }, cost: 0 },
      { id: 'siorb-shoyu', title: l('Shoyu za 29 zł', 'Shoyu for PLN 29', 'Shoyu a 29 zł'), terms: ONE, reward: { type: 'price', regularGrosze: 3_900, priceGrosze: 2_900, lowest30Grosze: 3_900 }, cost: 250, perGuest: 1 },
    ],
  },
  {
    key: 'zarko', name: 'Żarko', kind: 'restaurant', plan: 'pro', street: 'ul. Dajwór 88', district: 'Kazimierz', lat: 50.05042, lng: 19.95018, price: 2,
    moods: ['foodie', 'party'], photos: ['pizza-1', 'pizza-2', 'oferta-lemoniada', 'ogrod-2', 'oferta-ciasto'], hue: 32, code: 'ZARKS666', seats: 32, week: week(h('12:00', '22:00'), h('12:00', '22:00'), h('12:00', '00:00'), h('12:00', '00:00'), h('12:00', '22:00')),
    tagline: l('Dziewięćdziesiąt sekund w ogniu', 'Ninety seconds in the fire', 'Novanta secondi nel fuoco'),
    about: l(
      'Piec opalany bukiem, ciasto dojrzewające dwa dni i ani jednej pizzy na telefon. Je się rękami, przy piecu jest najcieplej.',
      'A beech-fired oven, dough that rests for two days and not a single phone order. Eat with your hands; it is warmest by the oven.',
      'Forno a legna di faggio, impasto che riposa due giorni e nessun asporto al telefono. Si mangia con le mani; vicino al forno si sta al caldo.',
    ),
    menu: [
      { name: l('Pizza', 'Pizza', 'Pizza'), items: [
        dish(l('Margherita', 'Margherita', 'Margherita'), 34, ['gluten', 'milk'], { diet: veg, photo: 'pizza-2' }),
        dish(l('Marinara z czosnkiem', 'Marinara with garlic', 'Marinara all’aglio'), 29, ['gluten'], { diet: vegan }),
        dish(l('Pikantne salami i miód', 'Spicy salami and honey', 'Salame piccante e miele'), 44, ['gluten', 'milk'], { diet: ['spicy'] }),
        dish(l('Ziemniak, rozmaryn, scamorza', 'Potato, rosemary, scamorza', 'Patate, rosmarino, scamorza'), 41, ['gluten', 'milk'], { diet: veg }),
      ] },
      { name: DRINKS, items: [dish(LEMONADE, 14, [], { diet: vegan, photo: 'oferta-lemoniada' }), dish(l('Woda z dzbanka', 'Jug of water', 'Acqua in caraffa'), 6, [], { diet: vegan })] },
    ],
    offers: [{ id: 'zarko-lemoniada', title: l('Lemoniada do pizzy gratis', 'Free lemonade with your pizza', 'Limonata gratis con la pizza'), terms: ONE, reward: { type: 'gift' }, cost: 200, daily: 5, photo: 'oferta-lemoniada' }],
  },
  {
    key: 'galgan', name: 'Gałgan', kind: 'sweets', plan: 'base', street: 'ul. Brodzińskiego 41', district: 'Podgórze', lat: 50.04581, lng: 19.94838, price: 1,
    moods: ['outdoors', 'calm'], photos: ['lody-1', 'oferta-ciasto', 'ogrod-1', 'oferta-lemoniada'], code: 'GAGAN777', week: daily('11:00', '21:00'),
    tagline: l('Lody, które psocą', 'Ice cream that misbehaves', 'Gelato un po’ birichino'),
    about: l(
      'Dwanaście smaków, z czego dwa zawsze nieznane aż do pierwszego liźnięcia. Kręcimy rano, na mleku i na owocach. Zimą też, bo kto nam zabroni.',
      'Twelve flavours, two of them always a mystery until the first lick. We churn every morning, on milk and on fruit. In winter too, because who is going to stop us.',
      'Dodici gusti, due sempre misteriosi fino alla prima leccata. Mantechiamo ogni mattina, con latte e con frutta. Anche d’inverno: chi ce lo vieta?',
    ),
    menu: [{ name: l('Gałki', 'Scoops', 'Palline'), items: [
      dish(l('Słony karmel', 'Salted caramel', 'Caramello salato'), 8, ['milk', 'eggs'], { diet: veg }),
      dish(l('Malina i bazylia', 'Raspberry and basil', 'Lampone e basilico'), 8, [], { diet: ['vegetarian', 'vegan', 'gluten_free'] }),
      dish(l('Orzech laskowy', 'Hazelnut', 'Nocciola'), 9, ['milk', 'nuts'], { diet: veg }),
      dish(l('Smak-niespodzianka', 'Mystery flavour', 'Gusto a sorpresa'), 9, ['milk', 'eggs', 'nuts'], { note: l('Alergeny powiemy na ucho', 'We will whisper the allergens', 'Gli allergeni te li diciamo all’orecchio'), diet: veg }),
    ] }],
    offers: [{ id: 'galgan-galka', title: l('Druga gałka gratis', 'Second scoop free', 'Seconda pallina gratis'), terms: ONE, reward: { type: 'gift' }, cost: 150, daily: 5 }],
  },
  {
    key: 'trzask', name: 'Trzask', kind: 'shop', plan: 'base', street: 'ul. Krakowska 141', district: 'Kazimierz', lat: 50.04912, lng: 19.94403, price: 2,
    moods: ['culture', 'calm'], photos: ['winyle-1', 'scena-2', 'ksiazki-2', 'scena-1'], hue: 195, code: 'TRZASK88', week: week(h('11:00', '19:00'), h('11:00', '19:00'), h('11:00', '20:00'), h('10:00', '20:00'), []),
    tagline: l('Płyty, które już coś przeżyły', 'Records that have lived a little', 'Dischi che ne hanno viste tante'),
    about: l(
      'Kilka tysięcy winyli, trzy gramofony do odsłuchu i kot, który nie lubi jazz-rocka. Kupujemy też całe kolekcje, najpierw parzymy kawę.',
      'A few thousand records, three turntables to listen on and a cat who dislikes jazz-rock. We buy whole collections too; coffee comes first.',
      'Qualche migliaio di vinili, tre giradischi per l’ascolto e un gatto che non ama il jazz-rock. Compriamo anche intere collezioni: prima però un caffè.',
    ),
    menu: [{ name: l('Na ladzie', 'On the counter', 'Al banco'), items: [
      dish(l('Płyta z pudła „bierz w ciemno”', 'Blind-pick record from the crate', 'Disco a sorpresa dalla cassa'), 15, []),
      dish(l('Czyszczenie płyty', 'Record cleaning', 'Pulizia di un disco'), 8, []),
      dish(l('Kawa z kawiarki', 'Moka pot coffee', 'Caffè della moka'), 9, [], { diet: vegan }),
    ] }],
    offers: [{ id: 'trzask-plyta', title: l('Płyta w ciemno za darmo', 'Free blind-pick record', 'Disco a sorpresa gratis'), terms: l('Z pudła przy drzwiach.', 'From the crate by the door.', 'Dalla cassa vicino alla porta.'), reward: { type: 'gift' }, cost: 350, stock: 15 }],
  },
  {
    key: 'wieloryb', name: 'Księgarnia pod Zaczytanym Wielorybem', kind: 'shop', plan: 'pro', street: 'ul. św. Tomasza 87', district: 'Stare Miasto', lat: 50.06268, lng: 19.93985, price: 1,
    moods: ['calm', 'culture'], photos: ['ksiazki-1', 'ksiazki-2', 'kawiarnia-2', 'oferta-ciasto'], hue: 300, code: 'WERYB999', seats: 10, week: week(h('10:00', '20:00'), h('10:00', '20:00'), h('10:00', '21:00'), h('10:00', '21:00'), h('11:00', '18:00')),
    tagline: l('Kanapa, herbata i jeszcze jeden rozdział', 'A sofa, a tea and one more chapter', 'Un divano, un tè e ancora un capitolo'),
    about: l(
      'Książki używane i nowe, ułożone według nastroju, nie alfabetu. Skórzana kanapa jest dla czytających, nie dla czekających. Wieloryb wisi nad kasą.',
      'Books old and new, sorted by mood rather than by letter. The leather sofa is for readers, not for waiting. The whale hangs above the till.',
      'Libri usati e nuovi, in ordine di umore e non di alfabeto. Il divano di pelle è per chi legge, non per chi aspetta. La balena è appesa sopra la cassa.',
    ),
    menu: [{ name: l('Do czytania', 'While you read', 'Per leggere'), items: [
      dish(l('Dzbanek herbaty', 'Pot of tea', 'Teiera di tè'), 16, [], { diet: vegan }),
      dish(l('Gorąca czekolada', 'Hot chocolate', 'Cioccolata calda'), 17, ['milk'], { diet: veg }),
      dish(l('Szarlotka', 'Apple pie', 'Torta di mele'), 18, ['gluten', 'milk', 'eggs'], { diet: veg }),
    ] }],
    offers: [{ id: 'wieloryb-herbata', title: l('Dzbanek herbaty do książki', 'Pot of tea with any book', 'Una teiera con ogni libro'), terms: l('Przy zakupie dowolnej książki.', 'When you buy any book.', 'Con l’acquisto di un libro.'), reward: { type: 'gift' }, cost: 150, daily: 3, photo: 'ksiazki-2' }],
  },
  {
    key: 'mlask', name: 'Mlask', kind: 'restaurant', plan: 'pro', street: 'ul. Limanowskiego 119', district: 'Podgórze', lat: 50.04437, lng: 19.95312, price: 2,
    moods: ['foodie', 'party'], photos: ['burger-1', 'burger-2', 'oferta-lemoniada', 'ogrod-2'], code: 'MASKM222', seats: 20, week: week(h('12:00', '22:00'), h('12:00', '22:00'), h('12:00', '01:00'), h('12:00', '01:00'), h('12:00', '21:00')),
    tagline: l('Burger na dwie ręce i pięć serwetek', 'A two-hand, five-napkin burger', 'Un burger da due mani e cinque tovaglioli'),
    about: l(
      'Krótka karta, gruba blacha, bułka od sąsiadów. Smażymy jeden rodzaj wołowiny i jeden kotlet z ciecierzycy, za to porządnie.',
      'A short menu, a thick griddle and buns from the neighbours. One kind of beef, one chickpea patty, both done properly.',
      'Menù corto, piastra spessa, panini dei vicini. Un solo tipo di manzo e una polpetta di ceci, ma fatti come si deve.',
    ),
    menu: [
      { name: l('Burgery', 'Burgers', 'Burger'), items: [
        dish(l('Klasyk z cheddarem', 'Classic with cheddar', 'Classico con cheddar'), 36, ['gluten', 'milk', 'eggs', 'mustard'], { photo: 'burger-1' }),
        dish(l('Podwójny z ogórkiem', 'Double with pickles', 'Doppio con cetriolini'), 45, ['gluten', 'milk', 'eggs', 'mustard'], { photo: 'burger-2' }),
        dish(l('Ciecierzyca i kolendra', 'Chickpea and coriander', 'Ceci e coriandolo'), 33, ['gluten', 'sesame'], { diet: vegan }),
      ] },
      { name: l('Obok', 'On the side', 'Contorni'), items: [
        dish(l('Frytki z majonezem', 'Fries with mayo', 'Patatine con maionese'), 14, ['eggs', 'mustard'], { diet: veg }),
        dish(l('Krążki cebulowe', 'Onion rings', 'Anelli di cipolla'), 16, ['gluten'], { diet: vegan }),
        dish(LEMONADE, 14, [], { diet: vegan, photo: 'oferta-lemoniada' }),
      ] },
    ],
    offers: [{ id: 'mlask-frytki', title: l('Frytki do burgera gratis', 'Free fries with your burger', 'Patatine gratis con il burger'), terms: l('Od poniedziałku do czwartku.', 'Monday to Thursday.', 'Dal lunedì al giovedì.'), reward: { type: 'gift' }, cost: 200, window: { days: [1, 2, 3, 4], from: '12:00', to: '22:00' } }],
  },
  {
    key: 'hortensja', name: 'Podwórko u Ciotki Hortensji', kind: 'cafe', plan: 'pro', street: 'ul. Józefińska 91', district: 'Podgórze', lat: 50.04634, lng: 19.95104, price: 2,
    moods: ['outdoors', 'romantic', 'calm'], photos: ['ogrod-1', 'ogrod-2', 'oferta-lemoniada', 'wieczor-1', 'oferta-ciasto'], hue: 132, code: 'HRTEN333', seats: 28, week: week(h('14:00', '22:00'), h('14:00', '22:00'), h('14:00', '23:30'), h('12:00', '23:30'), h('12:00', '21:00')),
    tagline: l('Leżak, bluszcz i sto żarówek', 'A deckchair, ivy and a hundred bulbs', 'Una sdraio, l’edera e cento lampadine'),
    about: l(
      'Podwórko, którego nie widać z ulicy: wejdź w bramę i skręć przy hortensjach. Latem leżaki, zimą koce i ogień w kozie. Psy mają pierwszeństwo.',
      'A courtyard you cannot see from the street: go through the gate and turn at the hydrangeas. Deckchairs in summer, blankets and a stove in winter. Dogs go first.',
      'Un cortile che dalla strada non si vede: entra nel portone e gira alle ortensie. D’estate le sdraio, d’inverno coperte e stufa accesa. I cani hanno la precedenza.',
    ),
    menu: [
      { name: l('Z kuchni ciotki', 'From auntie’s kitchen', 'Dalla cucina della zia'), items: [
        dish(l('Kompot z rabarbaru', 'Rhubarb kompot', 'Composta di rabarbaro da bere'), 10, [], { diet: vegan }),
        dish(l('Naleśniki z twarogiem', 'Curd cheese pancakes', 'Crêpes con formaggio fresco'), 26, ['gluten', 'milk', 'eggs'], { diet: veg }),
        dish(l('Tarta z tym, co urosło', 'Tart with whatever has grown', 'Torta salata con quello che è cresciuto'), 28, ['gluten', 'milk', 'eggs'], { diet: veg }),
      ] },
      { name: DRINKS, items: [dish(LEMONADE, 15, [], { diet: vegan, photo: 'oferta-lemoniada' }), dish(ESPRESSO, 10, [], { diet: vegan })] },
    ],
    offers: [{ id: 'hortensja-lemoniada', title: l('Lemoniada na leżaku', 'Lemonade on a deckchair', 'Limonata sulla sdraio'), terms: ONE, reward: { type: 'gift' }, cost: 250, stock: 25, photo: 'oferta-lemoniada' }],
  },
  {
    key: 'lomot', name: 'Łomot', kind: 'club', plan: 'vip', street: 'ul. Floriańska 97', district: 'Stare Miasto', lat: 50.06412, lng: 19.94096, price: 2,
    moods: ['party', 'culture'], photos: ['scena-1', 'scena-2', 'oferta-lemoniada', 'winyle-1'], hue: 322, code: 'TMTMT444', week: { 1: [], 2: [], 3: h('19:00', '01:00'), 4: h('19:00', '02:00'), 5: h('19:00', '04:00'), 6: h('19:00', '04:00'), 7: h('18:00', '00:00') },
    tagline: l('Mała scena, dużo hałasu', 'Small stage, big noise', 'Palco piccolo, tanto rumore'),
    about: l(
      'Piwnica na sto osób z nagłośnieniem na trzysta. Od środy do niedzieli ktoś tu gra: jazz, garaż, czasem orkiestra dęta. Zatyczki do uszu daje bar.',
      'A cellar for a hundred with a sound system for three hundred. Someone plays from Wednesday to Sunday: jazz, garage, now and then a brass band. Earplugs are at the bar.',
      'Una cantina per cento persone con un impianto per trecento. Da mercoledì a domenica qualcuno suona: jazz, garage, a volte una banda di ottoni. I tappi per le orecchie sono al bar.',
    ),
    menu: [{ name: l('Przy barze', 'At the bar', 'Al bar'), items: [
      dish(l('Lemoniada imbirowa', 'Ginger lemonade', 'Limonata allo zenzero'), 16, [], { diet: vegan }),
      dish(l('Tonik z rozmarynem', 'Tonic with rosemary', 'Tonica al rosmarino'), 15, [], { diet: vegan }),
      dish(l('Zapiekanka po koncercie', 'After-show zapiekanka', 'Zapiekanka del dopo concerto'), 22, ['gluten', 'milk'], { diet: veg }),
    ] }],
    offers: [{ id: 'lomot-lemoniada', title: l('Lemoniada imbirowa gratis', 'Free ginger lemonade', 'Limonata allo zenzero gratis'), terms: l('Do północy.', 'Until midnight.', 'Fino a mezzanotte.'), reward: { type: 'gift' }, cost: 200, photo: 'oferta-lemoniada', window: { days: [3, 4, 5, 6, 7], from: '18:00', to: '00:00' } }],
  },
  {
    key: 'ulep', name: 'Ulep', kind: 'shop', plan: 'base', street: 'ul. Węgierska 83', district: 'Podgórze', lat: 50.04312, lng: 19.94955, price: 2,
    moods: ['calm', 'culture'], photos: [], hue: 262, code: 'UEPUE555', week: week([], h('11:00', '19:00'), h('11:00', '19:00'), h('10:00', '17:00'), h('10:00', '15:00')),
    tagline: l('Krzywy kubek też jest twój', 'A wonky mug is still yours', 'Anche la tazza storta è tua'),
    about: l(
      'Pracownia z sześcioma kołami i wielkim stołem. Możesz kupić gotowe albo ulepić swoje; wypalamy, szkliwimy i dzwonimy, gdy ostygnie.',
      'A studio with six wheels and one huge table. Buy something finished or make your own; we fire it, glaze it and call you when it has cooled.',
      'Un laboratorio con sei torni e un tavolo enorme. Compra un pezzo finito o fanne uno tuo: noi lo cuociamo, lo smaltiamo e ti chiamiamo quando è freddo.',
    ),
    menu: [{ name: l('Z półki', 'From the shelf', 'Dallo scaffale'), items: [
      dish(l('Kubek szkliwiony', 'Glazed mug', 'Tazza smaltata'), 65, []),
      dish(l('Miska śniadaniowa', 'Breakfast bowl', 'Ciotola da colazione'), 78, []),
      dish(l('Godzina przy kole', 'An hour at the wheel', 'Un’ora al tornio'), 90, []),
    ] }],
    offers: [{ id: 'ulep-kubek', title: l('Kubek 20% taniej', '20% off a mug', 'Tazza scontata del 20%'), terms: ONE, reward: { type: 'percent', percent: 20 }, cost: 300 }],
  },
];
