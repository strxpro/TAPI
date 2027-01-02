import { BOOKING, CAPSULE, CROWD, GROUP, LIMITS, MOMENT, ROOM, TALK, USAGE } from '../config/business';
import type { Content, Filled } from './types';

export const privacyPl = (o: Filled): Content => ({
  title: 'Polityka prywatności',
  short: [
    'Zbieramy tylko to, co jest potrzebne, żeby TAPI działało. Nie sprzedajemy danych i nie używamy obcych narzędzi do śledzenia ani reklam.',
    'Położenie telefonu służy do policzenia odległości i nie jest zapisywane. Zapisujemy za to każde stuknięcie: lokal i godzinę, bo z tego są punkty.',
    `Rozmowę widzą tylko osoby, które w niej są. Wiadomości kasujemy po ${TALK.keepDays} dniach, a punkt wysłany znajomym jako „Jestem tu” po ${TALK.hereKeepHours} godzinach.`,
    'Lokal widzi liczby, nie osoby. Twoje imię poznaje dopiero przy kuponie, rezerwacji i opinii.',
    'Znajomi nie widzą Twoich wizyt, dopóki tego nie włączysz.',
    'Oferty na telefon wysyłamy tylko, gdy się zgodzisz. Zgodę cofniesz jednym dotknięciem.',
    'W aplikacji pobierzesz swoje dane i usuniesz konto.',
  ],
  sections: [
    {
      id: 'administrator',
      title: 'Kto odpowiada za Twoje dane',
      body: [
        `Administratorem danych jest ${o.name}, ${o.address}, NIP ${o.nip}.`,
        `W każdej sprawie o danych napisz na ${o.email} albo na adres firmy.`,
      ],
    },
    {
      id: 'dane',
      title: 'Jakie dane, po co i jak długo',
      body: [
        'Możesz oglądać TAPI bez konta. Wtedy nie wiemy, kim jesteś. Gdy masz konto, przechowujemy:',
        {
          head: ['Dane', 'Po co', 'Podstawa w RODO', 'Jak długo'],
          ids: ['account', 'visits', 'coupons', 'saved', 'bookings', 'friends', 'talks', 'here', 'moments', 'capsules', 'groups', 'evenings', 'reviews', 'notifications', 'offers', 'cases', 'security', 'letters'],
          rows: [
            [
              'Konto: e-mail, imię, rok urodzenia albo potwierdzenie wieku, język, zainteresowania, ustawienia prywatności, dzień założenia i ostatniego użycia, przyjęta wersja regulaminu. Nazwisko, zdjęcie albo narysowaną twarz, nick, telefon, miejscowość, dzień urodzin, parę słów o sobie oraz to, skąd o nas wiesz i z kim najczęściej wychodzisz, jeśli je podasz. Nazwiska nie widzi żaden inny gość ani lokal. Miasta i języki, o które nas prosisz',
              'Żeby Cię zalogować, zwracać się po imieniu i pokazywać TAPI po Twojemu',
              'Umowa (art. 6 ust. 1 lit. b)',
              'Do usunięcia konta',
            ],
            [
              'Wizyty: lokal i chwila stuknięcia, zdobyte punkty, seria, odsłonięte pola mapy',
              'Punkty, poziom, mapa za mgłą, prawo do opinii',
              'Umowa (lit. b)',
              'Do usunięcia konta. Potem zostaje sama liczba wizyt w lokalu, bez Ciebie',
            ],
            [
              'Punkty i kupony: historia punktów, codzienne nagrody, odebrane i wykorzystane kupony',
              'Rozliczenie punktów i nagród, wykrywanie nadużyć',
              'Umowa (lit. b), nasz uzasadniony interes: uczciwe zasady (lit. f)',
              'Do usunięcia konta',
            ],
            [
              'Zapisane lokale i wydarzenia, Twoje kolekcje lokali, plany dnia, obejrzane relacje',
              'Powrót do nich i relacje od najnowszych, jeszcze nieobejrzanych. W zapisanym planie nie ma miejsca, z którego ruszasz',
              'Umowa (lit. b)',
              'Do usunięcia przez Ciebie albo do usunięcia konta',
            ],
            [
              'Rezerwacje: lokal, data, godzina, liczba osób, imię oraz telefon i uwagi, jeśli je podasz',
              'Przekazanie rezerwacji lokalowi, przypomnienie, zmiana statusu',
              'Umowa (lit. b)',
              `Telefon i uwagi: ${BOOKING.keepContactDays} dni po terminie. Reszta do usunięcia konta, potem w statystyce lokalu bez Ciebie`,
            ],
            [
              'Znajomi: lista znajomych i zablokowanych, prośby, zaproszenia, grupy',
              'Żeby pisały do Ciebie tylko osoby, z którymi się znasz albo jesteś w grupie, i żeby działała blokada',
              'Umowa (lit. b)',
              'Do usunięcia przez Ciebie albo do usunięcia konta',
            ],
            [
              `Rozmowy we dwoje i w grupie: wiadomości, zdjęcia, głosówki do ${TALK.voiceSeconds} sekund, reakcje, głosy w ankietach i to, co masz już przeczytane`,
              'Żeby wiadomość doszła i dało się do niej wrócić',
              'Umowa (lit. b)',
              `${TALK.keepDays} dni od wysłania. Wcześniej, gdy usuniesz wiadomość albo konto`,
            ],
            [
              '„Jestem tu”: punkt na mapie, który wskażesz, albo lokal, w którym było Twoje stuknięcie',
              'Żeby znajomi z rozmowy wiedzieli, gdzie Cię znaleźć. Tylko gdy to wyślesz',
              'Umowa (lit. b)',
              `Punkt: ${TALK.hereKeepHours} godziny. Sama wiadomość i nazwa lokalu: jak reszta rozmowy`,
            ],
            [
              'Relacje dla znajomych: zdjęcie albo napis, lokal, jeśli go wskażesz, kto je widział i jak odpowiedział, komu ich nie pokazujesz',
              'Żeby znajomi zobaczyli, co u Ciebie, a wybrane osoby nie',
              'Umowa (lit. b)',
              `${MOMENT.hours} godziny, razem z listą, kto widział. Zgłoszona: do decyzji. Lista osób, którym ich nie pokazujesz: do zmiany albo do usunięcia konta`,
            ],
            [
              'Kapsuła czasu: zdjęcia, głosówki i słowa, które do niej włożysz, kto w niej jest, lokal i dzień otwarcia',
              'Żeby otworzyć ją wybranego dnia albo po powrocie do lokalu',
              'Umowa (lit. b)',
              'Do wyjścia z kapsuły albo do usunięcia konta. Po otwarciu usuniesz też jedną rzecz',
            ],
            [
              'Otwarte grupy: temat, opis i miejscowość grupy, którą pokażesz innym, oraz Twoje prośby o wejście',
              'Żeby ktoś z miejscowości mógł znaleźć grupę i poprosić o wejście',
              'Umowa (lit. b)',
              `Opis: dopóki grupa jest otwarta, także gdy z niej wyjdziesz. Prośba: do przyjęcia, najwyżej ${GROUP.askDays} dni`,
            ],
            [
              'Wspólne wieczory: kto idzie, wiadomości, głosy, zdjęcia',
              'Umówienie się i wspólne zdjęcia następnego dnia',
              'Umowa (lit. b)',
              `Całość: ${ROOM.keepDays} dni po odsłonięciu zdjęć`,
            ],
            [
              'Opinie: gwiazdki, tekst, dzień wizyty, pierwsze imię',
              'Żeby inni wiedzieli, czego się spodziewać',
              'Umowa (lit. b)',
              'Do usunięcia przez Ciebie albo do usunięcia konta',
            ],
            [
              'Powiadomienia: skrzynka w aplikacji i co w niej przeczytane, wybrane tematy, adres telefonu do powiadomień (token)',
              'Wiadomości o rezerwacjach, punktach i znajomych',
              'Umowa (lit. b). Na wyświetlanie zgadzasz się w telefonie',
              'Token do wyłączenia powiadomień lub wylogowania. Skrzynka do usunięcia konta',
            ],
            [
              'Zgoda na oferty: czy jest i kiedy się zmieniła',
              'Wysyłanie ofert dobranych do języka, zainteresowań i odwiedzonych miejsc',
              'Twoja zgoda (lit. a). Dowód zgody: uzasadniony interes (lit. f)',
              'Wysyłamy do cofnięcia zgody. Zapis o niej do usunięcia konta',
            ],
            [
              'Zgłoszenia, odwołania i decyzje z uzasadnieniem, także e-mail osoby bez konta, dziennik działań administratora TAPI',
              'Usuwanie bezprawnych treści, odpowiedzi, obrona przed roszczeniami',
              'Obowiązek z aktu o usługach cyfrowych (lit. c), uzasadniony interes (lit. f)',
              `Przez ${o.keepCases}`,
            ],
            [
              'Bezpieczeństwo: urządzenia, na których masz otwarte konto (rodzaj, dzień logowania, ostatnie użycie), nieudane próby wpisania kodów, przekroczone limity, dziennik serwera z adresem połączenia i godziną',
              'Ochrona przed oszustwem i szukanie błędów',
              'Uzasadniony interes: bezpieczeństwo (lit. f)',
              `Lista urządzeń: do wylogowania. Dziennik serwera: przez ${o.keepLogs}`,
            ],
            [
              'Listy i e-maile do nas',
              'Odpowiedź, reklamacja',
              'Umowa (lit. b), obowiązek prawny (lit. c)',
              `Przez ${o.keepCases}`,
            ],
          ],
        },
        'Imię, e-mail i wiek są konieczne do założenia konta. Reszta jest dobrowolna. Rok urodzenia i telefon z profilu widzisz tylko Ty, a lokal poznaje telefon dopiero z rezerwacji.',
        'W uwagach do rezerwacji nie wpisuj informacji o zdrowiu, jeśli nie musisz. O alergii najlepiej powiedz obsłudze.',
        `Konto usuniesz od razu albo za ${LIMITS.deletionDays} dni, żeby mieć czas na zmianę zdania. Po usunięciu dane znikają z aplikacji od razu, a z kopii zapasowych w ciągu ${o.keepBackups}. Zostają tylko zgłoszenia i faktury, tak długo, jak mówią tabele. Rozmowa we dwoje znika wtedy także u drugiej osoby, a z grup znikają Twoje wiadomości. Zdjęcie, które wyślesz, ale nigdzie nie użyjesz, kasujemy po dobie.`,
      ],
    },
    {
      id: 'lokal-dane',
      title: 'Gdy prowadzisz lokal albo w nim pracujesz',
      body: [
        {
          head: ['Dane', 'Po co', 'Podstawa w RODO', 'Jak długo'],
          ids: ['venue', 'proof', 'invoice'],
          rows: [
            [
              'Rola w lokalu i dzień dołączenia, ustawienia powiadomień z lokalu, zapis zmian w lokalu',
              'Żeby wiedzieć, kto co może i kto co zmienił',
              'Umowa (lit. b), uzasadniony interes (lit. f)',
              `Do opuszczenia zespołu lub usunięcia konta. Zapis zmian: przez ${o.keepCases}`,
            ],
            [
              'Telefon kontaktowy, wiadomość i dokument wysłane, żeby potwierdzić, że to Twój lokal',
              'Sprawdzenie, czy lokal prowadzi właściwa osoba',
              'Umowa (lit. b), uzasadniony interes (lit. f)',
              `Przez ${o.keepVenueProof} od decyzji`,
            ],
            [
              'Dane do faktury, adres i telefon do wysyłki stojaka, zamówienia i plan',
              'Faktura, wysyłka, rozliczenie',
              'Umowa (lit. b), przepisy podatkowe (lit. c)',
              'Faktury: 5 lat od końca roku, w którym minął termin zapłaty podatku',
            ],
          ],
        },
        'Dane na wizytówce lokalu (nazwa, adres, telefon, zdjęcia) są publiczne. Lokal bez właściciela w TAPI dodajemy sami, na podstawie tego, co widać na miejscu albo co lokal sam opublikował. Jeśli to Twój lokal, możesz go przejąć, poprawić albo poprosić o usunięcie.',
        'Rezerwację przyjętą przez telefon lokal wpisuje do TAPI sam. Za te dane odpowiada lokal, a my przechowujemy je na jego zlecenie.',
      ],
    },
    {
      id: 'lokalizacja',
      title: 'Lokalizacja',
      body: [
        'O położenie pytamy dopiero, gdy chcesz zobaczyć, co jest blisko, albo stuknąć w lokalu. Decydujesz w okienku telefonu. TAPI działa też bez tego, tylko nie pokaże odległości.',
        'Gdy się zgodzisz, telefon wysyła położenie razem z pytaniem, serwer liczy odległość i od razu je zapomina. Nie zapisujemy go i nie przekazujemy lokalom ani znajomym.',
        `Jest jeden wyjątek i zależy od Ciebie: „Jestem tu” w rozmowie. To jedna wiadomość z punktem, który wskażesz na mapie, a nie śledzenie. Punkt kasujemy po ${TALK.hereKeepHours} godzinach.`,
        'Nie sprawdzamy położenia w tle, gdy aplikacja jest zamknięta.',
        'Z wizyt da się odczytać, gdzie bywasz. Dlatego znajomi nie widzą ich, dopóki tego nie włączysz, a wtedy tylko ostatni lokal i dzień, bez godziny. Lokal nie dowiaduje się, kto stuknął. W panelu administratora historia punktów konkretnej osoby nie pokazuje lokali.',
        'Podstawą jest Twoja zgoda (art. 6 ust. 1 lit. a RODO). Cofniesz ją w ustawieniach telefonu.',
      ],
    },
    {
      id: 'rozmowy',
      title: 'Rozmowy ze znajomymi',
      body: [
        [
          'Kto widzi: tylko osoby, które są w rozmowie. Kto dołącza do grupy, nie widzi tego, co było przed nim. We wspólnym wieczorze widzi wszystko.',
          'Głosówki: mikrofon działa tylko wtedy, gdy nagrywasz. Nagranie wychodzi z telefonu dopiero, gdy je wyślesz.',
          'Zdjęcia i głosówki: nie mają publicznego adresu. Otworzy je tylko ktoś, kto widzi wiadomość.',
          'Usunięta wiadomość: treść od razu znika u wszystkich. Zdjęcia albo nagrania nikt już nie otworzy, a z serwera kasujemy je najpóźniej drugiej nocy.',
          'Blokada: rozmowa we dwoje znika u Was obojga, razem ze zdjęciami i głosówkami. Nie mówimy tej osobie dlaczego. Gdy ją odblokujesz, wraca do czytania. W grupie nie widzisz tego, co ona pisze, ale ona dalej widzi Ciebie.',
          'Inni widzą, że piszesz albo nagrywasz, i co masz przeczytane. To drugie wyłączysz w ustawieniach rozmowy, ale wtedy Ty też nie zobaczysz, kto przeczytał.',
          'Powiadomienie pokazuje na ekranie blokady początek wiadomości. Podgląd wyłączysz w ustawieniach telefonu.',
        ],
        'W panelu TAPI nie ma podglądu rozmów. Gdy ktoś zgłosi wiadomość, administrator widzi tę jedną i decyduje, czy ją usunąć.',
        'Rozmowy są szyfrowane w drodze między telefonem a serwerem, ale nie tak, żeby odczytać je mogły tylko Wasze telefony. Nie wysyłaj w nich haseł ani numerów kart.',
      ],
    },
    {
      id: 'spolecznosc',
      title: 'Relacje, kapsuły i grupy',
      body: [
        [
          `Relację znajomego widzą tylko jego znajomi, przez ${MOMENT.hours} godziny. Swoją ukryjesz przed wybraną osobą, a my jej o tym nie powiemy. Gdy wskażesz lokal, znajomi zobaczą ją też na jego karcie.`,
          'Kto otworzy relację, tego widzi jej autor. Odpowiedź to wiadomość w Waszej rozmowie: gdy relacja zniknie, zostają same słowa.',
          'Kapsuła czasu: przed otwarciem serwer nie oddaje jej treści nikomu, także Tobie, a w panelu TAPI jej nie widać. Osoby w kapsule widzą tylko, kto się dorzucił.',
          'W pobranych danych przed otwarciem stoi tylko, co to za rzecz i kiedy ją wkładasz. Swoje rzeczy wyjmiesz, dopóki kapsuła nie jest zamknięta. Potem możesz z niej wyjść i zabrać wszystko, co Twoje.',
          'Otwarta grupa: nazwę, opis, miejscowość i liczbę osób widzi każdy, kto ma konto. Kto w niej jest i co piszecie, widzą tylko osoby w środku.',
          'Gdy prosisz o wejście do grupy, osoba, która ją prowadzi, widzi Twoje pierwsze imię, zdjęcie, nick i to, co napiszesz. O odmowie Ci nie powiemy.',
          `Na mapie i na Twojej stronie znajomi widzą, gdzie jesteś, tylko gdy wyślesz „Jestem tu” z lokalu, i najdłużej przez ${TALK.hereShownHours} godziny. Punktu na ulicy tam nie ma.`,
        ],
        'Gdy ktoś zgłosi relację, rzecz z otwartej kapsuły albo grupę, administrator widzi tylko to i decyduje, czy to usunąć.',
        'Relacje i kapsuły chronimy tak jak rozmowy: są szyfrowane w drodze, ale nie tak, żeby odczytać je mogły tylko Wasze telefony.',
      ],
    },
    {
      id: 'telefon',
      title: 'Co zostaje w telefonie',
      body: [
        [
          'klucz logowania, w bezpiecznym schowku telefonu,',
          'język, wygląd, dźwięki i wibracje,',
          'relacje obejrzane bez konta,',
          'zaczęty tekst i wiadomości, które czekają na zasięg, do wysłania albo wylogowania,',
          'kopia ostatnio oglądanych ekranów i przypomnienia, które ustawisz.',
        ],
        'To jest potrzebne, żeby aplikacja działała, więc nie pytamy o to osobno. Nie używamy plików ani identyfikatorów do reklam.',
        'Obraz z aparatu służy do odczytania kodu i zostaje w telefonie. Wysyłamy tylko zdjęcia, które dodasz, bez zapisanego w nich miejsca i daty. Treści cudzych wiadomości telefon nie zapisuje.',
      ],
    },
    {
      id: 'liczniki',
      title: 'Liczniki, które pomagają ulepszać TAPI',
      body: [
        'Liczymy, które części TAPI są używane. Zapisujemy dzień, miejscowość, nazwę ekranu, czynność i ile razy, na przykład: „Skoczów, mapa, otwarta 3 razy”.',
        `W tych liczbach nie ma Twojego konta, numeru telefonu, godziny ani lokalu, więc nie da się z nich dowiedzieć, kto co robił. Kasujemy je po ${USAGE.keepDays} dniach. Wyłączysz je w Ustawieniach: „Pomagaj ulepszać TAPI”.`,
        `Wiek, to, co lubisz, z kim wychodzisz, gdzie mieszkasz i skąd o nas wiesz, oglądamy tylko jako liczby dla wszystkich razem. Grupy mniejszej niż ${CROWD.min} osób nie pokazujemy nawet sobie.`,
      ],
    },
    {
      id: 'odbiorcy',
      title: 'Kto jeszcze widzi Twoje dane',
      body: [
        [
          'Lokal: przy rezerwacji dane, które w niej podasz, a przy kuponie pierwsze imię. Za to, co lokal zrobi dalej z danymi rezerwacji, odpowiada on sam.',
          'Wszyscy: Twoja opinia z pierwszym imieniem i dniem wizyty. Plan dnia z pierwszym imieniem widzi każdy, komu wyślesz link.',
          'Kto zna Twój nick i wpisze go w całości: imię i zdjęcie, żeby mógł poprosić o znajomość. Wyłączysz to w ustawieniach prywatności.',
          'Znajomi: imię, nick, zdjęcie, poziom, punkty w rankingu (możesz z niego wyjść), liczba różnych miejsc bez ich nazw (wyłączysz ją w ustawieniach prywatności) i Wasze wspólne grupy. To, co wysyłasz w rozmowie, widzi każdy, kto w niej jest.',
          'Administrator TAPI: w panelu imię i e-mail są zakryte. Odsłania je tylko wtedy, gdy musi, a każde odsłonięcie z powodem trafia do dziennika.',
          'Sąd, policja i urzędy: gdy wymaga tego prawo. Faktury dla lokali trafiają do Krajowego Systemu e-Faktur.',
        ],
        'Korzystamy z firm, które pomagają nam prowadzić TAPI:',
        {
          head: ['Firma', 'Co robi', 'Jakie dane', 'Gdzie'],
          rows: [
            ['Supabase', 'Baza danych, logowanie, pliki', 'Wszystkie opisane wyżej', o.databaseRegion],
            [o.emailProvider, 'Wysyła e-mail z kodem logowania', 'Adres e-mail, treść wiadomości', 'Według umowy z dostawcą'],
            ['Expo (650 Industries, Inc.)', 'Przekazuje powiadomienia', 'Token telefonu, treść powiadomienia, także początek wiadomości od znajomego', 'USA'],
            ['Apple i Google', 'Dostarczają powiadomienia na telefon', 'Token telefonu, treść powiadomienia, także początek wiadomości od znajomego', 'USA i inne kraje'],
            [o.mapProvider, 'Wysyła rysunek mapy', 'Adres połączenia, oglądany kawałek mapy', 'Według umowy z dostawcą'],
            ...(o.scansMenus ? [[o.menuScanProvider, 'Odczytuje menu ze zdjęcia, gdy lokal o to poprosi', 'Zdjęcie karty menu', 'Według umowy z dostawcą']] : []),
          ],
        },
        ...(o.showsGoogle ? ['Kartę „Oceny i zdjęcia w Google” rysuje Google, treściami z Google Maps. Dopiero gdy ją otworzysz, Twój telefon łączy się z Google, więc Google widzi adres połączenia i o który lokal chodzi. Imienia, konta ani lokalizacji z TAPI mu nie podajemy. Dalej obowiązuje polityka prywatności Google (policies.google.com/privacy) i warunki Google Maps (maps.google.com/help/terms_maps).'] : []),
        'Kiedy otwierasz link do Google, Instagrama, strony lokalu albo biletów, wychodzisz z TAPI. Dalej obowiązują zasady tamtej strony.',
      ],
    },
    {
      id: 'poza-eog',
      title: 'Dane poza Europą',
      body: [
        'Niektóre z tych firm działają w USA. Przekazujemy im dane na podstawie standardowych klauzul umownych Komisji Europejskiej albo decyzji Komisji o odpowiedniej ochronie danych w USA, jeśli firma jest na liście programu Data Privacy Framework.',
        `Kopię zabezpieczeń dostaniesz, gdy napiszesz na ${o.email}.`,
      ],
    },
    {
      id: 'dopasowanie',
      title: 'Dopasowanie i reklamy',
      body: [
        'Zaznaczone przez Ciebie zainteresowania ustawiają kolejność lokali i pomagają ułożyć plan dnia. Zmienisz je albo wyczyścisz w zakładce „Profil”.',
        'Tylko za Twoją zgodą dobieramy oferty na telefon: po języku, zainteresowaniach, odwiedzonych lokalach i tym, jak dawno było ostatnie stuknięcie. Bez zgody nie liczymy Cię nawet do grupy odbiorców. Sami decydujemy o wysyłce, lokale nie dostają listy osób.',
        `Oferty wysyłamy najwyżej ${LIMITS.broadcastsPerWeek} razy w tygodniu i nigdy między ${LIMITS.quietFrom} a ${LIMITS.quietTo}.`,
        'Żaden automat nie podejmuje u nas decyzji, które miałyby dla Ciebie skutki prawne. O blokadzie konta zawsze decyduje człowiek.',
      ],
    },
    {
      id: 'prawa',
      title: 'Twoje prawa',
      body: [
        [
          'Zobaczyć i pobrać swoje dane: w zakładce „Profil”, od razu jako plik.',
          'Poprawić je: w profilu.',
          'Usunąć: razem z kontem w zakładce „Profil” albo pojedynczo, na przykład opinię lub wiadomość.',
          'Cofnąć zgodę: w każdej chwili. Nie zmienia to niczego wstecz i nic przez to nie tracisz.',
          'Sprzeciwić się używaniu danych opartemu na uzasadnionym interesie, a wobec ofert zawsze i bez powodu.',
          'Zażądać, żebyśmy na jakiś czas przestali używać danych poza ich przechowywaniem.',
          'Przenieść swoje dane do innej usługi.',
        ],
        `Z praw, których nie ma w aplikacji, skorzystasz, pisząc na ${o.email}. Odpowiemy najpóźniej w ciągu miesiąca. Możemy poprosić o potwierdzenie, że to Ty.`,
        'Możesz też złożyć skargę do Prezesa Urzędu Ochrony Danych Osobowych, ul. Stanisława Moniuszki 1A, 00-014 Warszawa, uodo.gov.pl. Jeśli mieszkasz w innym kraju Unii, także do urzędu w swoim kraju.',
      ],
    },
    {
      id: 'bezpieczenstwo',
      title: 'Jak chronimy dane',
      body: [
        [
          'Logujesz się kodem z e-maila, więc nie ma hasła, które można ukraść.',
          'Połączenie jest szyfrowane.',
          'Baza sprawdza przy każdym pytaniu, kto pyta i co wolno mu zobaczyć.',
          'Zdjęcia i głosówki z rozmów, relacji znajomych i kapsuł oraz dokumenty lokali nie mają publicznego adresu.',
        ],
        'Gdyby doszło do wycieku, który może Ci zaszkodzić, napiszemy do Ciebie i zawiadomimy urząd.',
      ],
    },
    {
      id: 'wiek',
      title: 'Wiek',
      body: [
        `Konto jest dla osób od ${LIMITS.minAge} lat. Pytamy o potwierdzenie wieku, ale nie sprawdzamy dokumentów. Jeśli wiesz o koncie młodszego dziecka, napisz na ${o.email}. Usuniemy je.`,
      ],
    },
    {
      id: 'zmiany',
      title: 'Zmiany',
      body: [
        'Gdy zmienimy sposób używania danych, uprzedzimy Cię w aplikacji, zanim zmiana zacznie działać. Jeśli będzie potrzebna nowa zgoda, zapytamy o nią osobno.',
      ],
    },
  ],
});
