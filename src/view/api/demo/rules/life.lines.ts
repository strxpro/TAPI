/**
 * What the sample friends say. They are four invented people from Kraków and write Polish, like the rest of the sample.
 * They know nothing of what they cannot know: nobody comments on what was in a recording or in a photo.
 */
import type { Id, ReactionKey, StickerKey } from '../../contract';

export const CAST = ['ola', 'kuba', 'mati', 'zosia'] as const;
export type Key = (typeof CAST)[number];
export const castOf = (personId: Id): Key | undefined => CAST.find((key) => personId === `p-${key}`);

export type Topic =
  | 'hello' | 'thanks' | 'night' | 'bye' | 'laugh' | 'late' | 'cannot' | 'where' | 'when' | 'who' | 'coffee' | 'food' | 'mood' | 'propose' | 'agree' | 'question' | 'other'
  | 'photo' | 'voice' | 'known' | 'unknown' | 'plan' | 'poll' | 'eta' | 'arrived' | 'here' | 'point' | 'won' | 'drawn' | 'crew';

type Lines = Record<Key, readonly string[]>;
/** What each of them puts into a capsule. Read months later, so nothing about „today”. */
export const CAPSULE_LINES: Lines = {
  ola: ['Jeśli to czytasz, to znaczy, że wytrzymaliśmy i nikt nie podejrzał. Jestem z nas dumna.', 'Zostawiam tu jedno zdanie: dobrze mi się z Wami siedzi.'],
  kuba: ['Kto to otwiera, ten stawia pierogi. Zapisałem, żeby nie było.', 'Mam nadzieję, że dalej jesteśmy głodni.'],
  mati: ['Zakładam, że rower dalej jeździ. Jeśli nie, proszę o chwilę ciszy.', 'Fajnie, że jesteśmy. Tyle.'],
  zosia: ['Piszę to ołówkiem w głowie. Mam nadzieję, że będzie wtedy ciepło.', 'Pamiętaj, żeby mi oddać szalik.'],
};
export const LINES: Partial<Record<Topic, Lines>> = {
  hello: { ola: ['Cześć. Właśnie opowiadałam o Tobie mojej roślinie.', 'No cześć!'], kuba: ['Siema. Jest już jakiś głód?', 'Elo!'], mati: ['No hej! Gdzie dziś?', 'Hej!'], zosia: ['Hejka! Siedzę pod kocem, mów.', 'Hej hej!'] },
  thanks: { ola: ['Do usług.'], kuba: ['Spoko, odbiorę w pierogach.'], mati: ['Luz.'], zosia: ['Drobiazg!'] },
  bye: { ola: ['Na razie!'], kuba: ['Nara, idę coś zjeść.'], mati: ['Trzymaj się!'], zosia: ['Pa! Odezwij się.'] },
  late: {
    ola: ['Kto się spóźnia, ten wybiera deser. Zasady to zasady.', 'Spokojnie, czekam.'], kuba: ['To zamawiam przystawkę. Dla siebie.', 'Luz, też mi się zdarza.'],
    mati: ['Daj znać, jak będziesz blisko.', 'Nie pędź, nic nie ucieka.'], zosia: ['Dobra, trzymam Ci krzesło.', 'Nie ma sprawy, siedzę w cieple.'],
  },
  cannot: {
    ola: ['Szkoda! Przełożymy?', 'Ech. To następnym razem bez wymówek.'], kuba: ['Zjem Twoją porcję. Z żalem.', 'Szkoda, ale rozumiem.'],
    mati: ['Dobra, nic na siłę. Odezwij się, jak będzie luźniej.'], zosia: ['Nie ma sprawy. Odpoczywaj.', 'Szkoda. To innym razem.'],
  },
  where: { ola: ['Tu ostatnio posiedziałam dłużej, niż planowałam.', 'Mój głos idzie na to.'], kuba: ['Ja bym poszedł tu.', 'Tu już byłem i mam niedosyt.'], mati: ['Może tu? Byłem, chętnie wrócę.', 'Rzucam to do puli.'], zosia: ['Tu mi było dobrze.', 'A może tutaj?'] },
  when: {
    ola: ['W tygodniu po osiemnastej, w weekend kiedy chcesz.', 'Mnie pasuje wieczór.'], kuba: ['Byle nie przed dziesiątą.', 'Po siedemnastej nie mam już żadnych wymówek.'],
    mati: ['Dopasuję się. Rowerem wszędzie mam kwadrans.', 'Mnie pasuje po pracy, tak od siedemnastej.'], zosia: ['Najchętniej po południu.', 'Kiedy chcesz, byle nie bladym świtem.'],
  },
  who: { ola: ['Ja idę.', 'Mnie nie trzeba namawiać.'], kuba: ['Ja, jeśli będzie coś do jedzenia.', 'Jestem.'], mati: ['Zapisz mnie.', 'Ja!'], zosia: ['Ja też!', 'Chętnie.'] },
  coffee: { ola: ['Kawa zawsze. To nawet nie było pytanie.'], kuba: ['Dla mnie herbata, ale ciasto traktuję poważnie.'], mati: ['Pasuje. Byle było gdzie przypiąć rower.'], zosia: ['Tak! I coś z cynamonem.'] },
  food: {
    ola: ['Nie pytaj mnie o jedzenie, kiedy jestem głodna. Czyli nigdy.', 'O tak. Prowadź.'], kuba: ['Jestem za. Nawet nie wiem za czym, ale jestem.', 'Teraz mówimy tym samym językiem.'],
    mati: ['Zjadłbym teraz wszystko, co ma na sobie ser.', 'Dobra, przekonujące.'], zosia: ['Tylko coś ciepłego, proszę.', 'Mniam. Wchodzę.'],
  },
  mood: { ola: ['Czytam instrukcję do szafki. Zwrot akcji na każdej stronie.'], kuba: ['Gotuję. Sąsiedzi już wiedzą.'], mati: ['Grzebię przy rowerze, jak zawsze. A u Ciebie?'], zosia: ['Rysuję kota. Kot protestuje.'] },
  propose: {
    ola: ['Wchodzę w to.', 'Dobra, tylko się przebiorę.'], kuba: ['Dobra, ale najpierw coś zjedzmy.', 'Mnie dwa razy nie trzeba powtarzać.'],
    mati: ['Jestem za. Mów tylko, gdzie.', 'Dawaj!'], zosia: ['Chętnie! O której?', 'Dobra, biorę szalik.'],
  },
  question: {
    ola: ['Dobre pytanie. Daj mi chwilę, muszę wyglądać na kogoś, kto wie.', 'Raczej tak. Ale nie trzymaj mnie za słowo.'], kuba: ['Nie wiem, ale trzeba to sprawdzić.', 'Pomyślę i dam znać.'],
    mati: ['Zastanowię się i dam znać.', 'Hm, a jak Ty wolisz?'], zosia: ['Hmm. A Ty jak wolisz?', 'Muszę to przemyśleć przy herbacie.'],
  },
  other: {
    ola: ['Zapisuję, żeby Ci to kiedyś wypomnieć.', 'I ja to szanuję.'], kuba: ['Brzmi rozsądnie, aż dziwne.', 'Zgoda.'],
    mati: ['Słusznie.', 'No i dobrze.'], zosia: ['O, opowiadaj dalej.', 'Podoba mi się to.'],
  },
  photo: { ola: ['Ładne. Gdzie to?', 'To idzie do albumu.'], kuba: ['Zapisuję. Masz więcej?', 'No proszę!'], mati: ['Dobre światło!', 'Ładny kadr.'], zosia: ['O, jakie ładne.', 'Podoba mi się to zdjęcie.'] },
  voice: { ola: ['Odsłucham, jak wysiądę z tramwaju.'], kuba: ['Czekaj, szukam słuchawek.'], mati: ['Zaraz odsłucham, mam całe ręce w smarze.'], zosia: ['Głosówka! Zaraz słucham.'] },
  known: { ola: ['Byłam. Mogę iść jeszcze raz, nawet teraz.', 'Znam, lubię, idę.'], kuba: ['Byłem. Wchodzę w to.', 'O, znam. Dobry wybór.'], mati: ['Byłem, chętnie wrócę.', 'Znam drogę na pamięć.'], zosia: ['Znam! Dobrze mi tam było.', 'O tak, tam mogę siedzieć godzinami.'] },
  unknown: {
    ola: ['Jeszcze tam nie byłam. Kiedy idziemy?', 'Nowe miejsce? Wchodzę.'], kuba: ['Nie byłem. Trzeba to naprawić.', 'Nie znam, więc idę.'],
    mati: ['Jeszcze tam nie dotarłem. Daleko?', 'Nowe dla mnie. Można sprawdzić.'], zosia: ['Nie znam, a wygląda dobrze.', 'Tam mnie jeszcze nie było.'],
  },
  plan: { ola: ['Podoba mi się. Zwłaszcza że nie ja to układałam.'], kuba: ['Szukam w tym planie przerwy na jedzenie.'], mati: ['Dobry plan. Biorę rower.'], zosia: ['Ładnie to ułożone!'] },
  poll: { ola: ['Mój głos jest, liczę na uczciwe wybory.'], kuba: ['Kliknąłem. Sumienie czyste.'], mati: ['Klik i po sprawie.'], zosia: ['Trudny wybór, ale mam.'] },
  eta: { ola: ['Dobra, czekam.', 'Zapisane. Mam świadków.'], kuba: ['To zdążę jeszcze coś zamówić.', 'Okej, idealnie.'], mati: ['Super. Jedź spokojnie.', 'Dobra, to widzimy się.'], zosia: ['Super, zajmuję Ci miejsce.', 'Dobrze, nie spiesz się.'] },
  arrived: { ola: ['No i elegancko.'], kuba: ['Zamawiaj, nie czekaj na resztę.'], mati: ['Brawo!'], zosia: ['Hurra!'] },
  here: { ola: ['Zazdroszczę. Napisz, czy jest gdzie usiąść.'], kuba: ['I co tam jest dobre?'], mati: ['Kusisz.'], zosia: ['Zrób zdjęcie!'] },
  point: { ola: ['Mam Cię na mapie.'], kuba: ['Widzę. Stój tam.'], mati: ['Widzę punkt, znam skrót.'], zosia: ['Mam! Nie ruszaj się.'] },
  won: { ola: ['Wiedziałam, że tak będzie.'], kuba: ['Wiedziałem. Zawsze ja.'], mati: ['No dobra, los tak chciał.'], zosia: ['Ja? Ojej. Dobra!'] },
  drawn: { ola: ['Z losem się nie dyskutuje.', 'Losujemy jeszcze raz? Żartuję.'], kuba: ['Los wie, co robi.', 'Przyjmuję wyrok.'], mati: ['Może być!', 'Uczciwie. Klepnięte.'], zosia: ['Po cichu na to liczyłam.', 'O, fajnie wyszło.'] },
  crew: { ola: ['O, nowa grupa. Kto spisuje zasady?'], kuba: ['Jestem. Kiedy pierwsze jedzenie?'], mati: ['Melduję się.'], zosia: ['Hej! Ładnie tu.'] },
};

/** What a friend may put under such a message. Left out = nothing. */
export const FEELS: Partial<Record<Topic, readonly ReactionKey[]>> = {
  hello: ['heart'], thanks: ['heart'], night: ['heart'], laugh: ['haha'], late: ['yes'], cannot: ['sad'], who: ['yes'], coffee: ['heart', 'yes'], food: ['fire', 'yes'], propose: ['yes', 'fire'], agree: ['yes', 'heart'],
  other: ['heart', 'haha', 'yes'], photo: ['fire', 'heart', 'wow'], voice: ['heart'], point: ['yes'], won: ['wow'], known: ['yes', 'heart'], unknown: ['wow', 'yes'], plan: ['clap', 'yes'], eta: ['yes'], arrived: ['clap'], here: ['fire'], drawn: ['clap', 'haha'], crew: ['clap'],
};
/** Answers that are a sticker. */
export const STICKER_FOR: Partial<Record<Topic, StickerKey>> = { night: 'goodnight', hello: 'hello', eta: 'hungry' };
export const TOPIC_OF_STICKER: Record<StickerKey, Topic> = {
  hello: 'hello', coming: 'eta', hungry: 'food', coffee: 'coffee', dance: 'agree', goodnight: 'night', thanks: 'thanks', where: 'mood',
};

/** The first that fits. The words come without Polish accents and in small letters. */
const TOPICS: readonly [Topic, RegExp][] = [
  ['night', /\b(dobranoc|kolorowych|good ?night|buonanotte)\b/],
  ['late', /\b(spozni\w*|spoznien\w*|bede pozniej|korek|korku|korki|uciekl mi|late)\b/],
  ['cannot', /\b(nie moge|nie dam rady|nie wyrobie|odpadam|nie ide|nie bedzie mnie|chor[ya]|can ?not|can.?t|non ce la faccio)\b/],
  ['thanks', /\b(dzieki|dziekuje|dzieks|dzienks|thx|thanks|grazie)\b/],
  ['where', /\b(gdzie|dokad|jakie miejsce|jakis lokal|where|dove)\b/],
  ['when', /\b(kiedy|o ktorej|ktorego|ktory dzien|when|quando)\b/],
  ['who', /\b(kto|ktos|who|chi)\b/],
  ['mood', /\b(co tam|co robi\w+|co slychac|jak leci|jak tam|jak sie masz|co u (ciebie|was)|what.?s up)\b/],
  ['coffee', /\b(kaw[aeyk]\w*|herbat\w*|ciast\w*|sernik\w*|coffee|caffe)\b/],
  ['food', /\b(glod\w*|jedzeni\w*|zjesc|zjemy|zjadl\w*|pizz\w*|ramen\w*|burger\w*|lod(y|ow|ami)|obiad\w*|kolacj\w*|sniadani\w*|food|hungry)\b/],
  ['propose', /\b(idziemy|chodz(my|cie)?|wpada(sz|cie|my)|wpadnij\w*|spotka(jmy|my)|widzimy sie|robimy cos|jedziemy|idziesz|idziecie|wyskoczymy|let.?s)\b/],
  ['laugh', /\b(ha(ha)+h?|he(he)+|xd+|lol|hihi)\b/],
  ['hello', /^(hej\w*|czesc|siem\w*|elo|dzien dobry|dobry wieczor|yo|hi|hello|hey|ciao)\b/],
  ['bye', /\b(pa pa|papa|na razie|nara|do jutra|do zobaczenia|bye)\b|^pa\b/],
  ['agree', /^(ok\w*|dobra|dobrze|jasne|spoko|super|pewnie|git|pasuje|tak|no tak|swietnie|zgoda)\b/],
];
export function topicOf(words: string): Topic {
  return TOPICS.find(([, pattern]) => pattern.test(words))?.[0] ?? (words.includes('?') ? 'question' : 'other');
}
