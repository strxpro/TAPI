import { BOOKING, CAPSULE, COUPON, GROUP, LIMITS, MOMENT, POINTS, QUEUE_DUE_HOURS, ROOM, TAP } from '../config/business';
import type { Content, Filled } from './types';

export const termsPl = (o: Filled): Content => ({
  title: 'Regulamin dla gości',
  short: [
    'TAPI jest dla Ciebie za darmo. Konto możesz mieć od 16 lat i usunąć je w każdej chwili.',
    'Punkty dostajesz za wizytę w lokalu, nigdy za opinię. Nie mają terminu ważności, ale nie da się ich zamienić na pieniądze.',
    `Kupon działa ${COUPON.minutes} minut. Nagrodę wydaje lokal i to on odpowiada za to, co dostajesz.`,
    'Opinię może napisać tylko ktoś, kto stuknął w stojak w tym lokalu. Publikujemy dobre i złe.',
    'Gdy usuniemy Twoją treść albo zablokujemy konto, piszemy dlaczego. Możesz się odwołać.',
  ],
  sections: [
    {
      id: 'kto',
      title: 'Kto prowadzi TAPI',
      body: [
        `TAPI prowadzi ${o.name}, ${o.address}, NIP ${o.nip}, wpis do rejestru: ${o.register}. W tym regulaminie piszemy o sobie „my”.`,
        `Napisz do nas: ${o.email}. Zadzwoń: ${o.phone}.`,
        `Sprawy treści w TAPI (zgłoszenia, odwołania, pytania urzędów) kieruj na ${o.reportsEmail}. Możesz pisać po polsku albo po angielsku. To nasz punkt kontaktowy w rozumieniu aktu o usługach cyfrowych (rozporządzenie UE 2022/2065).`,
      ],
    },
    {
      id: 'uslugi',
      title: 'Co daje TAPI',
      body: [
        'TAPI to przewodnik po mieście w telefonie. Za jego pomocą możesz:',
        [
          'oglądać lokale, ich menu, godziny, oferty, relacje i wydarzenia, na liście i na mapie,',
          'stuknąć telefonem w stojak w lokalu albo zeskanować jego kod i dostać punkty,',
          'zamieniać punkty na kupony lokali,',
          'rezerwować stolik w lokalach, które przyjmują rezerwacje w TAPI,',
          'układać plan dnia i zapisywać miejsca,',
          'dodawać znajomych, pisać z nimi we dwoje i w grupie, umawiać wspólny wieczór z głosowaniem i zdjęciami,',
          'pokazywać znajomym relacje, zamykać kapsuły czasu i szukać otwartych grup w swojej miejscowości,',
          'pisać opinie i zgłaszać treści.',
        ],
        'Oglądać możesz bez konta. Konto jest potrzebne do punktów, kuponów, rezerwacji, zapisywania, znajomych i opinii.',
        'Korzystanie z TAPI jest dla gości bezpłatne. Płacisz tylko swojemu operatorowi za internet.',
        'Tryb „Pokaz” służy do obejrzenia aplikacji. Dane są w nim przykładowe, a punktów i kuponów z „Pokazu” nie da się wykorzystać w lokalu.',
      ],
    },
    {
      id: 'wymagania',
      title: 'Czego potrzebujesz',
      body: [
        [
          'telefonu z systemem iOS albo Android w wersji podanej na stronie TAPI w sklepie z aplikacjami,',
          'dostępu do internetu,',
          'do konta: działającego adresu e-mail,',
          'do kodu QR: aparatu. Do stuknięcia: telefonu z NFC. Bez nich wpiszesz kod ręcznie.',
        ],
        'O dostęp do aparatu, lokalizacji i powiadomień pytamy dopiero wtedy, gdy są do czegoś potrzebne. Możesz odmówić i korzystać z reszty TAPI.',
        'Jak przy każdej usłudze w sieci, ktoś może próbować Cię oszukać albo przejąć telefon. Aktualizuj system i nie podawaj nikomu kodu logowania. My nigdy o niego nie pytamy.',
      ],
    },
    {
      id: 'konto',
      title: 'Konto',
      body: [
        `Konto może założyć osoba, która ma skończone ${LIMITS.minAge} lat. Nie masz jeszcze 18? Pokaż ten regulamin rodzicowi lub opiekunowi, bo do zawarcia umowy możesz potrzebować jego zgody.`,
        'Podajesz e-mail, wpisujesz sześć cyfr z wiadomości, potwierdzasz wiek i akceptujesz regulamin. W tej chwili zawieramy umowę o korzystanie z TAPI, na czas nieokreślony.',
        'Konto jest dla jednej osoby. Nie zakładaj kont, żeby zbierać więcej punktów, i nie oddawaj swojego innym.',
        'Regulamin przeczytasz przed założeniem konta i zawsze później w aplikacji. Możesz go skopiować albo wysłać sobie.',
      ],
    },
    {
      id: 'punkty',
      title: 'Punkty',
      body: [
        `Za stuknięcie w lokalu dostajesz ${POINTS.visit} punktów. Za pierwszą wizytę w tym lokalu jeszcze ${POINTS.firstVisit}. Gdy wychodzisz tydzień po tygodniu, pierwsze stuknięcie w tygodniu daje jeszcze serię: ${2 * POINTS.streakPerWeek} punktów w drugim tygodniu z rzędu, ${3 * POINTS.streakPerWeek} w trzecim i tak dalej, najwyżej ${POINTS.streakMax}.`,
        [
          `W jednym lokalu punkty zbierasz raz na ${TAP.againAfterHours} godzin.`,
          `W ciągu ${TAP.againAfterHours} godzin możesz zebrać punkty najwyżej w ${TAP.maxPerDay} lokalach.`,
          'Trzeba być na miejscu, w godzinach otwarcia. Gdy podasz lokalizację, sprawdzamy odległość od lokalu.',
          'Obsługa lokalu nie zbiera punktów we własnym lokalu.',
          'Za opinię nie ma punktów. Ani w TAPI, ani w Google.',
        ],
        'Punkty nie mają terminu ważności. Nie są pieniędzmi: nie wymienimy ich na gotówkę, nie da się ich kupić, sprzedać ani oddać komuś innemu. Znikają razem z kontem.',
        'Możemy cofnąć punkty zebrane wbrew tym zasadom, na przykład ze zdjęcia kodu, przez automat albo z kilku kont. Napiszemy wtedy, ile i dlaczego. Błąd na Twoją niekorzyść też poprawimy.',
        'Gdy zechcemy zakończyć albo zmienić zbieranie punktów, uprzedzimy Cię co najmniej 30 dni wcześniej, żeby dało się wykorzystać to, co masz.',
      ],
    },
    {
      id: 'kupony',
      title: 'Kupony i nagrody',
      body: [
        'Ofertę tworzy lokal. Przy każdej widzisz, co dostajesz, ile to kosztuje punktów, do kiedy i na jakich warunkach.',
        [
          `Kupon jest ważny ${COUPON.minutes} minut od odebrania. Odbieraj go przy barze, nie w domu.`,
          `Naraz możesz mieć jeden aktywny kupon, a w ciągu doby odebrać ${COUPON.perDay}.`,
          'Kupon pokazujesz obsłudze. Działa, gdy obsługa go potwierdzi, i tylko raz.',
          'Gdy kupon wygaśnie albo go oddasz, punkty wracają same.',
          `Oferta za 0 punktów wymaga stuknięcia w tym lokalu w ostatnich ${TAP.againAfterHours} godzinach.`,
        ],
        'Nagrodę wydaje lokal. To on odpowiada za jej jakość, bezpieczeństwo, skład i zgodność z opisem. My odpowiadamy za to, że punkty i kupon działają tak, jak tu piszemy.',
        'Lokal odmówił ważnego kuponu? Zgłoś nam to w aplikacji. Oddamy punkty i wyjaśnimy sprawę z lokalem.',
        'Alkohol nie może być nagrodą ani częścią oferty w TAPI. Jeśli taką zobaczysz, zgłoś ją.',
        'Przy obniżce ceny konkretnego produktu pokazujemy trzy ceny: obecną, zwykłą i najniższą z 30 dni przed obniżką. Podaje je lokal.',
      ],
    },
    {
      id: 'lokale',
      title: 'Lokale to osobne firmy',
      body: [
        'Jedzenie, usługi, bilety i stolik zapewnia lokal albo organizator. Umowę zawierasz z nim, nie z nami, i do niego kierujesz reklamację tego, co kupujesz. Lokale prowadzone przez właściciela w TAPI oświadczyły nam, że działają jako przedsiębiorcy. Masz więc wobec nich prawa konsumenta.',
        'Ceny, menu, alergeny, godziny i zdjęcia wpisuje lokal. Sprawdzamy, czy lokal istnieje i kto go prowadzi, ale nie każdą pozycję w karcie.',
        'Masz alergię? Zawsze zapytaj obsługę, zanim zamówisz. Brak informacji o alergenach w TAPI nie znaczy, że danie ich nie ma.',
        'Zauważysz błąd, zgłoś go z wizytówki lokalu.',
      ],
    },
    {
      id: 'rezerwacje',
      title: 'Rezerwacje',
      body: [
        'Rezerwujesz w lokalu, a my przekazujemy mu Twoją prośbę: datę, godzinę, liczbę osób, imię oraz telefon i uwagi, jeśli je podasz. Za rezerwację nie bierzemy nic ani od Ciebie, ani od lokalu.',
        [
          'Rezerwacja obowiązuje, gdy ma status „przyjęta”. Niektóre lokale przyjmują małe grupy od razu.',
          `Brak odpowiedzi przez ${BOOKING.answerHours} godziny, a najpóźniej do pory rezerwacji, oznacza, że prośba wygasła.`,
          `Naraz możesz mieć najwyżej ${BOOKING.perGuest} nadchodzące rezerwacje.`,
          'Nie przyjdziesz? Odwołaj w aplikacji, najpóźniej do pory rezerwacji.',
        ],
        'Lokal też może odwołać rezerwację. Dostaniesz wtedy wiadomość z powodem, jeśli go poda.',
      ],
    },
    {
      id: 'plan',
      title: 'Mapa i plan dnia',
      body: [
        'Plan dnia, odległości, czas dojścia i koszty to podpowiedzi. Godziny i ceny mogą się zmienić, dlatego przed wyjściem sprawdź je w lokalu.',
        'W drodze patrz na ulicę, nie w telefon.',
        ...(o.showsGoogle ? ['Karta „Oceny i zdjęcia w Google” pokazuje treści Google Maps: rysuje ją Google, a my niczego z niej nie zapisujemy ani nie mieszamy z opiniami w TAPI. Gdy z niej korzystasz, obowiązują Cię warunki Google Maps (maps.google.com/help/terms_maps) i polityka prywatności Google (policies.google.com/privacy).'] : []),
      ],
    },
    {
      id: 'kolejnosc',
      title: 'Skąd bierze się kolejność',
      body: [
        'Na liście polecanych lokali liczą się, od najważniejszego: czy lokal jest teraz otwarty, czy pasuje do Twoich zainteresowań i jak jest blisko, jeśli podasz lokalizację.',
        `Lokal z planem VIP może zapłacić za wyróżnienie. Takie miejsce ma zawsze napis „Reklama”, na liście i na mapie, a na jednej stronie listy jest najwyżej jedno. Poza nim zapłata nie zmienia kolejności.`,
        'Możesz też ułożyć listę po odległości, ocenie albo od najnowszych. Wtedy decyduje tylko to.',
        'Oferty układamy tak, żeby najpierw były te, na które masz punkty. Relacje: najpierw nieobejrzane.',
        'W planie dnia najwięcej waży wybrany klimat. Potem wydarzenia i Twoje zainteresowania, dalej oferta, na końcu ocena gości. Odległość odejmuje punkty. Zamknięte i za drogie miejsca odpadają. Za miejsce w planie nie da się zapłacić.',
      ],
    },
    {
      id: 'opinie',
      title: 'Opinie i jak je sprawdzamy',
      body: [
        'Opinię o lokalu może dodać tylko osoba z kontem, które wcześniej stuknęło w stojak albo zeskanowało kod tego lokalu. Przy opinii pokazujemy dzień tej wizyty.',
        'Stuknięcie mówi, że telefon miał kod z lokalu. Nie sprawdzamy, czy autor coś kupił, i nie twierdzimy, że tak było.',
        [
          'Jedna osoba ma jedną opinię o lokalu. Może ją zmienić albo usunąć.',
          'Zespół lokalu nie ocenia własnego lokalu.',
          'Publikujemy wszystkie opinie, dobre i złe. Usuwamy tylko te, które łamią regulamin lub prawo.',
          'Średnia ocen liczy się ze wszystkich opinii widocznych w TAPI, każda waży tyle samo.',
          'Nikt nie dostaje za opinię punktów, pieniędzy ani rabatu. Lokal nie może za nią zapłacić ani poprosić o usunięcie dlatego, że jest zła.',
        ],
        'Lokal może odpowiedzieć na opinię. Odpowiedź widać pod nią.',
      ],
    },
    {
      id: 'tresci',
      title: 'Co wolno dodawać',
      body: [
        'Twoje opinie, wiadomości i zdjęcia zostają Twoje. Pozwalasz nam tylko przechowywać je i pokazywać w TAPI tym, dla których są przeznaczone, za darmo i tak długo, jak są w aplikacji.',
        'Dodawaj to, do czego masz prawo. Zanim dodasz zdjęcie, na którym widać kogoś innego, zapytaj go o zgodę. Nie wolno dodawać treści, które:',
        [
          'łamią prawo, grożą, nękają albo nawołują do nienawiści,',
          'pokazują seks lub przemoc, a w szczególności krzywdzą dzieci,',
          'zdradzają cudze dane albo wizerunek bez zgody,',
          'udają kogoś innego, są zmyślone, kupione albo służą oszustwu,',
          'są spamem lub reklamą,',
          'zachęcają do picia alkoholu,',
          'naruszają prawa autorskie.',
        ],
        'Nie wolno też psuć TAPI: obchodzić zabezpieczeń, zbierać danych automatem ani udawać wizyt.',
        `Wspólny wieczór ma do ${ROOM.members} osób. Zdjęcia odsłaniają się następnego dnia o ${ROOM.revealAt}, a cały pokój znika ${ROOM.keepDays} dni później.`,
        `Relacja dla znajomych znika po ${MOMENT.hours} godzinach. Kapsułę czasu otworzysz dopiero w wybranym dniu albo po powrocie do jej lokalu, najpóźniej po ${CAPSULE.years} latach. Wcześniej nie otworzymy jej na prośbę, więc nie wkładaj tam jedynej kopii ważnego zdjęcia.`,
        `Otwartą grupę założysz, gdy Twoje konto ma ${GROUP.accountDays} dni. Kogo wpuścić, decyduje osoba, która ją prowadzi. Grupę, która łamie te zasady, zdejmiemy z listy.`,
      ],
    },
    {
      id: 'zgloszenia',
      title: 'Zgłoszenia i decyzje',
      body: [
        `Każdy może zgłosić lokal, ofertę, wydarzenie, relację, opinię, wiadomość, zdjęcie, grupę albo osobę: przyciskiem „Zgłoś” lub na ${o.reportsEmail}. Bez konta podaj e-mail, żebyśmy mogli odpowiedzieć. Napisz, co jest nie tak i gdzie to widać.`,
        `Zgłoszenia czyta człowiek. Chcemy decydować w ciągu ${QUEUE_DUE_HOURS.report} godzin, a trudniejsze sprawy mogą potrwać dłużej. O decyzji zawiadamiamy osobę, która zgłosiła, i autora treści.`,
        'Automat sprawdza u nas tylko jedno: słowa związane z alkoholem w ofertach, relacjach i wydarzeniach. Taki tekst nie zostanie opublikowany, dopóki autor go nie poprawi.',
        'Zależnie od tego, jak poważna jest sprawa, możemy zostawić treść, usunąć ją, cofnąć punkty, zawiesić lokal albo zablokować konto. Bierzemy pod uwagę treść, skutki, zamiar i to, czy coś się powtarza.',
        'Gdy usuwamy Twoją treść albo blokujemy konto, dostajesz uzasadnienie: co się stało, jaką zasadę lub przepis to łamie, czy sprawa wzięła się ze zgłoszenia i jak się odwołać. Zablokowane konto dalej pozwala przeczytać powód, pobrać dane i je usunąć.',
        'Kto często wysyła zgłoszenia bez podstaw, temu możemy na jakiś czas przestać odpowiadać. Najpierw ostrzegamy.',
        'Gdy zgłoszenie wskazuje na zagrożenie życia lub zdrowia, zawiadamiamy policję.',
      ],
    },
    {
      id: 'odwolanie',
      title: 'Odwołanie',
      body: [
        `Nie zgadzasz się z decyzją, także z tym, że zostawiliśmy zgłoszoną treść? Napisz na ${o.reportsEmail} w ciągu 6 miesięcy. Wystarczy powiedzieć, czego dotyczy sprawa i dlaczego uważasz inaczej. To nic nie kosztuje.`,
        'Odpowiemy w ciągu 14 dni. Jeśli się pomyliliśmy, przywrócimy treść, konto albo punkty.',
        'Możesz też złożyć skargę do Prezesa Urzędu Komunikacji Elektronicznej, który w Polsce pilnuje aktu o usługach cyfrowych, albo pójść do sądu. Odwołanie do nas nie jest do tego konieczne.',
      ],
    },
    {
      id: 'reklamacje',
      title: 'Reklamacje',
      body: [
        `Coś w TAPI nie działa albo punkty się nie zgadzają? Napisz na ${o.email}: co się stało, kiedy i czego oczekujesz. Podaj e-mail swojego konta.`,
        'Odpowiemy e-mailem w ciągu 14 dni. Jeśli tego nie zrobimy, uznajemy reklamację.',
        'Ustawa o prawach konsumenta daje Ci prawo do usługi zgodnej z umową. Gdy taka nie jest, możesz żądać, żebyśmy ją naprawili, a jeśli tego nie zrobimy, odstąpić od umowy.',
        'Jeśli się nie dogadamy, bezpłatnie pomoże Ci powiatowy lub miejski rzecznik konsumentów. Możesz też poprosić o mediację wojewódzki inspektorat Inspekcji Handlowej. Udział w niej jest dobrowolny dla obu stron.',
      ],
    },
    {
      id: 'koniec',
      title: 'Koniec umowy',
      body: [
        'Konto usuniesz w każdej chwili, bez podawania powodu, w zakładce „Profil”. To kończy umowę.',
        `Wybierasz, kiedy: od razu albo za ${LIMITS.deletionDays} dni. „Od razu” nie da się cofnąć. Gdy wybierzesz ${LIMITS.deletionDays} dni, konto na ten czas zasypia: znajomi Cię nie widzą, powiadomienia milkną, a umówione stoliki odwołujemy. W tym czasie możesz się zalogować i je zachować albo usunąć od ręki. Potem znika na dobre.`,
        `Wyjątek: gdy jesteś jedyną osobą prowadzącą lokal w TAPI, najpierw zamykamy sprawy lokalu, najdłużej ${LIMITS.deletionDays} dni.`,
        `Jako konsument możesz też odstąpić od umowy w ciągu 14 dni od założenia konta. Wystarczy usunąć konto albo napisać na ${o.email}. Skutek jest ten sam i nic nie płacisz.`,
        'My możemy zakończyć umowę z ważnego powodu, na przykład gdy zamykamy TAPI albo gdy ktoś mimo ostrzeżenia dalej poważnie łamie regulamin. Uprzedzamy co najmniej 30 dni wcześniej. Bez uprzedzenia blokujemy tylko wtedy, gdy trzeba kogoś ochronić albo wymaga tego prawo.',
      ],
    },
    {
      id: 'odpowiedzialnosc',
      title: 'Za co odpowiadamy',
      body: [
        'Odpowiadamy za to, żeby TAPI działało tak, jak je opisujemy. Zdarzają się przerwy i błędy. Naprawiamy je, a punkty utracone przez nasz błąd oddajemy.',
        'Nie odpowiadamy za to, co robią lokale, organizatorzy i inni goście. Pomagamy jednak wyjaśnić sprawę i usuwamy treści bezprawne, gdy się o nich dowiemy.',
        'Nic w tym regulaminie nie zabiera Ci praw, które masz jako konsument.',
      ],
    },
    {
      id: 'zmiany',
      title: 'Zmiany regulaminu',
      body: [
        'Możemy zmienić regulamin z ważnego powodu: gdy zmienia się prawo, dochodzi albo znika funkcja lub trzeba poprawić bezpieczeństwo.',
        'O zmianie napiszemy w aplikacji co najmniej 15 dni wcześniej, a w dniu zmiany poprosimy o akceptację. Nie chcesz nowych zasad? Usuń konto. Do dnia zmiany obowiązują stare.',
      ],
    },
    {
      id: 'inne',
      title: 'Na koniec',
      body: [
        'Jak używamy Twoich danych, opisuje osobna polityka prywatności.',
        'Umowę zawieramy po polsku i według prawa polskiego. Jeśli mieszkasz w innym kraju Unii, zachowujesz ochronę, którą daje Ci prawo Twojego kraju.',
        'Wersje angielska i włoska są tłumaczeniem. Gdyby różniły się od polskiej, konsumenta wiąże ta, która jest dla niego korzystniejsza.',
        'Aplikację pobierasz ze sklepu Apple albo Google. Sklep ma własne zasady, ale za TAPI odpowiadamy my, nie on.',
      ],
    },
  ],
});
