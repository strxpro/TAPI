import { BOOKING, LIMITS, ROOM } from '../config/business';
import type { Content, Filled } from './types';

export const privacyPl = (o: Filled): Content => ({
  title: 'Polityka prywatności',
  short: [
    'Zbieramy tylko to, co jest potrzebne, żeby TAPI działało. Nie sprzedajemy danych i nie używamy obcych narzędzi do śledzenia ani reklam.',
    'Położenie telefonu służy do policzenia odległości i nie jest zapisywane. Zapisujemy za to każde stuknięcie: lokal i godzinę, bo z tego są punkty.',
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
          ids: ['account', 'visits', 'coupons', 'saved', 'bookings', 'friends', 'reviews', 'notifications', 'offers', 'cases', 'security', 'letters'],
          rows: [
            [
              'Konto: e-mail, imię, zdjęcie (jeśli dodasz), język, zainteresowania, ustawienia prywatności, dzień założenia i ostatniego użycia, przyjęta wersja regulaminu i potwierdzenie wieku',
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
              'Punkty i kupony: historia punktów, odebrane i wykorzystane kupony',
              'Rozliczenie punktów i nagród, wykrywanie nadużyć',
              'Umowa (lit. b), nasz uzasadniony interes: uczciwe zasady (lit. f)',
              'Do usunięcia konta',
            ],
            [
              'Zapisane lokale i wydarzenia, plany dnia, obejrzane relacje',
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
              'Znajomi i wspólne wieczory: lista znajomych i zablokowanych, zaproszenia, wiadomości, głosy, zdjęcia',
              'Umawianie się w gronie znajomych',
              'Umowa (lit. b)',
              `Wieczór z czatem i zdjęciami: ${ROOM.keepDays} dni po odsłonięciu zdjęć. Reszta do usunięcia przez Ciebie albo do usunięcia konta`,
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
              'Bezpieczeństwo: nieudane próby wpisania kodów, przekroczone limity, dziennik serwera z adresem połączenia i godziną',
              'Ochrona przed oszustwem i szukanie błędów',
              'Uzasadniony interes: bezpieczeństwo (lit. f)',
              `Dziennik serwera: przez ${o.keepLogs}`,
            ],
            [
              'Listy i e-maile do nas',
              'Odpowiedź, reklamacja',
              'Umowa (lit. b), obowiązek prawny (lit. c)',
              `Przez ${o.keepCases}`,
            ],
          ],
        },
        'Imię, e-mail i potwierdzenie wieku są konieczne do założenia konta. Reszta jest dobrowolna.',
        'W uwagach do rezerwacji nie wpisuj informacji o zdrowiu, jeśli nie musisz. O alergii najlepiej powiedz obsłudze.',
        `Po usunięciu konta dane znikają z aplikacji od razu, a z kopii zapasowych w ciągu ${o.keepBackups}. Zostają tylko zgłoszenia i faktury, tak długo, jak mówią tabele. Zdjęcie, które wyślesz, ale nigdzie nie użyjesz, kasujemy po dobie.`,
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
        'Nie sprawdzamy położenia w tle, gdy aplikacja jest zamknięta.',
        'Z wizyt da się odczytać, gdzie bywasz. Dlatego znajomi nie widzą ich, dopóki tego nie włączysz, a wtedy tylko ostatni lokal i dzień, bez godziny. Lokal nie dowiaduje się, kto stuknął. W panelu administratora historia punktów konkretnej osoby nie pokazuje lokali.',
        'Podstawą jest Twoja zgoda (art. 6 ust. 1 lit. a RODO). Cofniesz ją w ustawieniach telefonu.',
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
          'kopia ostatnio oglądanych ekranów i przypomnienia, które ustawisz.',
        ],
        'To jest potrzebne, żeby aplikacja działała, więc nie pytamy o to osobno. Nie używamy plików ani identyfikatorów do reklam.',
        'Obraz z aparatu służy do odczytania kodu i zostaje w telefonie. Wysyłamy tylko zdjęcia, które dodasz, bez zapisanego w nich miejsca i daty.',
      ],
    },
    {
      id: 'odbiorcy',
      title: 'Kto jeszcze widzi Twoje dane',
      body: [
        [
          'Lokal: przy rezerwacji dane, które w niej podasz, a przy kuponie pierwsze imię. Za to, co lokal zrobi dalej z danymi rezerwacji, odpowiada on sam.',
          'Wszyscy: Twoja opinia z pierwszym imieniem i dniem wizyty. Plan dnia z pierwszym imieniem widzi każdy, komu wyślesz link.',
          'Znajomi: imię, zdjęcie, poziom, punkty w rankingu (możesz z niego wyjść) i to, co piszesz we wspólnym wieczorze.',
          'Administrator TAPI: w panelu imię i e-mail są zakryte. Odsłania je tylko wtedy, gdy musi, a każde odsłonięcie z powodem trafia do dziennika.',
          'Sąd, policja i urzędy: gdy wymaga tego prawo. Faktury dla lokali trafiają do Krajowego Systemu e-Faktur.',
        ],
        'Korzystamy z firm, które pomagają nam prowadzić TAPI:',
        {
          head: ['Firma', 'Co robi', 'Jakie dane', 'Gdzie'],
          rows: [
            ['Supabase', 'Baza danych, logowanie, pliki', 'Wszystkie opisane wyżej', o.databaseRegion],
            [o.emailProvider, 'Wysyła e-mail z kodem logowania', 'Adres e-mail, treść wiadomości', 'Według umowy z dostawcą'],
            ['Expo (650 Industries, Inc.)', 'Przekazuje powiadomienia', 'Token telefonu, treść powiadomienia', 'USA'],
            ['Apple i Google', 'Dostarczają powiadomienia na telefon', 'Token telefonu, treść powiadomienia', 'USA i inne kraje'],
            [o.mapProvider, 'Wysyła rysunek mapy', 'Adres połączenia, oglądany kawałek mapy', 'Według umowy z dostawcą'],
            ...(o.scansMenus ? [[o.menuScanProvider, 'Odczytuje menu ze zdjęcia, gdy lokal o to poprosi', 'Zdjęcie karty menu', 'Według umowy z dostawcą']] : []),
          ],
        },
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
          'Usunąć: razem z kontem w zakładce „Profil” albo pojedynczo, na przykład opinię.',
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
          'Zdjęcia ze wspólnego wieczoru i dokumenty lokali nie mają publicznego adresu.',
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
