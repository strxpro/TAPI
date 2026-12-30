import { BOOKING, COUPON, LIMITS, OFFER, PLANS, POINTS, PRICES, QUEUE_DUE_HOURS, RENEWAL, TAP, TRIAL } from '../config/business';
import type { PlanId, PlanLimits } from '../api/contract';
import { zl } from './format';
import type { Content, Filled } from './types';

const yes = (is: boolean): string => (is ? 'tak' : 'nie');
/** The same limit in all three plans, one row of the table. */
const row = (name: string, value: (plan: PlanLimits) => string | number): string[] => [
  name,
  ...(['base', 'pro', 'vip'] satisfies PlanId[]).map((id) => String(value(PLANS[id]))),
];

export const venuesPl = (o: Filled): Content => ({
  title: 'Regulamin dla lokali',
  short: [
    'Wizytówka w TAPI jest za darmo. Płacisz tylko za plan PRO lub VIP i za stojak, jeśli je zamówisz.',
    `PRO możesz sprawdzić przez ${TRIAL.days} dni bez karty. Potem lokal sam wraca na BASE.`,
    'Nigdy nie pobieramy pieniędzy z karty. Dostajesz fakturę i decydujesz, czy płacisz.',
    'Za ceny, alergeny, oferty i nagrody odpowiada lokal. Alkohol nie może być nagrodą ani promocją.',
    'Zapłata nie poprawia ocen ani nie usuwa opinii. Wyróżnienie w VIP ma napis „Reklama”.',
    'Gdy coś zawiesimy, piszemy dlaczego. Możesz się odwołać.',
  ],
  sections: [
    {
      id: 'strony',
      title: 'Kto z kim się umawia',
      body: [
        `Umowę zawierasz z firmą ${o.name}, ${o.address}, NIP ${o.nip}, wpis do rejestru: ${o.register}. Kontakt: ${o.email}, ${o.phone}. Dalej piszemy o sobie „my”, a o firmie, która prowadzi miejsce, „lokal”.`,
        'Ten regulamin jest dla firm. Akceptując go, oświadczasz, że lokal prowadzi działalność gospodarczą, że możesz go reprezentować i że oferuje przez TAPI tylko to, co jest zgodne z prawem Unii Europejskiej. Tę informację pokazujemy gościom, bo od niej zależą ich prawa konsumenta.',
        'Umowa zaczyna się, gdy przyjmiemy zgłoszenie lokalu, i trwa do odwołania. Osoby z zespołu korzystają też z konta gościa, więc dotyczy ich także regulamin dla gości.',
      ],
    },
    {
      id: 'weryfikacja',
      title: 'Zgłoszenie i sprawdzenie lokalu',
      body: [
        `Sprawdzamy każdy lokal, zanim zobaczą go goście. Możemy zadzwonić albo poprosić o dokument. Staramy się odpowiedzieć w ciągu ${QUEUE_DUE_HOURS.venue} godzin. Gdy odmawiamy, piszemy dlaczego, i możesz poprawić zgłoszenie.`,
        'Zmiana nazwy, adresu albo miejsca na mapie sprawdzonego lokalu czeka na nasze potwierdzenie. Do tego czasu goście widzą poprzednie dane.',
        `Jedna osoba może prowadzić do ${LIMITS.venuesPerPerson} lokali. Zespół zapraszasz w aplikacji. Odpowiadasz za to, komu dajesz dostęp i co robi w imieniu lokalu.`,
      ],
    },
    {
      id: 'plany',
      title: 'Plany i ceny',
      body: [
        {
          head: ['Co jest w planie', 'BASE', 'PRO', 'VIP'],
          rows: [
            ['Cena za miesiąc', zl(0), zl(PRICES.pro.month), zl(PRICES.vip.month)],
            ['Cena za rok', zl(0), zl(PRICES.pro.year), PRICES.vip.year === null ? 'nie ma' : zl(PRICES.vip.year)],
            row('Aktywne oferty', (p) => p.activeOffers),
            row('Relacje naraz', (p) => p.liveStories),
            row('Nadchodzące wydarzenia', (p) => p.upcomingEvents),
            row('Zdjęcia', (p) => p.photos),
            row('Osoby w zespole', (p) => p.team),
            row('Rezerwacje', (p) => yes(p.bookings)),
            row('Wyniki z ostatnich dni', (p) => p.resultsDays),
            row('Wyróżnienie z napisem „Reklama”', (p) => yes(p.sponsored)),
          ],
        },
        `Pierwsze ${PRICES.founder.places} płacących lokali ma PRO za ${zl(PRICES.founder.month)} miesięcznie przez ${PRICES.founder.months} miesięcy. Potem obowiązuje zwykła cena.`,
        `Prowizja od rezerwacji: ${PRICES.bookingFeePercent}%. Od stuknięć i kuponów też nic nie bierzemy.`,
        'Do cen nie doliczamy VAT, bo korzystamy ze zwolnienia. Gdyby to się zmieniło, uprzedzimy przed nowym okresem.',
        `Stojak kosztuje ${zl(PRICES.stand.one)}, trzy ${zl(PRICES.stand.three)}. Kurier ${zl(PRICES.stand.courier)}, odbiór osobisty ${zl(PRICES.stand.handover)}. Płacisz raz. Uszkodzony przy dostawie wymienimy za darmo.`,
      ],
    },
    {
      id: 'platnosc',
      title: 'Próba, płatność i koniec planu',
      body: [
        `Sprawdzony lokal może raz włączyć PRO na ${TRIAL.days} dni bez opłat i bez podawania karty. Przypominamy ${TRIAL.remindDaysBefore} dni przed końcem. Potem lokal wraca na BASE i nic nie płaci.`,
        'Płatny plan zamawiasz w aplikacji. Wysyłamy fakturę, a plan włączamy po zapłacie. Zamówienie możesz odwołać, dopóki nie zapłacisz.',
        `Plan nie odnawia się po cichu. ${RENEWAL.remindDaysBefore} dni przed końcem przypominamy i wysyłamy kolejną fakturę. Zapłacisz, plan trwa dalej od dnia, w którym kończy się poprzedni. Nie zapłacisz, lokal przechodzi na BASE.`,
        'Przy przejściu na mniejszy plan niczego nie kasujemy. Najnowsze rzeczy do limitu zostają, reszta jest wstrzymana i ukryta, dopóki nie wrócisz do większego planu. Kupony już odebrane trzeba zrealizować, a przyjęte rezerwacje przyjąć.',
        'Gdy zakończymy umowę nie z winy lokalu albo TAPI nie działa przez dłuższy czas, oddajemy pieniądze za niewykorzystane dni. Gdy lokal sam rezygnuje w trakcie okresu, plan działa do jego końca.',
      ],
    },
    {
      id: 'obowiazki',
      title: 'Za co odpowiada lokal',
      body: [
        [
          'Za prawdziwe i aktualne dane: nazwę, adres, godziny, ceny, zdjęcia.',
          'Za alergeny. Wpisz je przy daniach. Jeśli ich nie wpiszesz, gość zobaczy „zapytaj obsługę”. Informacja w TAPI nie zastępuje tej, którą musisz mieć w lokalu.',
          'Za to, co obiecują oferty, wydarzenia i relacje, i za ich zgodność z prawem.',
          'Za wydanie nagrody, jej jakość i bezpieczeństwo oraz za reklamacje gości.',
          'Za prawa do zdjęć i tekstów i za zgodę osób, które na nich widać.',
          'Za dane gości, które dostaje przy rezerwacji. Używaj ich tylko do niej, nie do reklamy.',
        ],
        'Zdjęcia, teksty i logo zostają Twoje. Pozwalasz nam pokazywać nazwę, logo, zdjęcia i treści lokalu w TAPI, także pod linkami i w wiadomościach o TAPI, za darmo i do czasu, aż je usuniesz. Nie sprzedajemy usług lokalu innymi kanałami i nie mamy programu partnerskiego.',
      ],
    },
    {
      id: 'obnizki',
      title: 'Obniżki cen',
      body: [
        'Gdy ogłaszasz niższą cenę konkretnego produktu, podajesz cenę zwykłą i najniższą z 30 dni przed obniżką. Bez tego aplikacja nie opublikuje obniżki. Goście widzą wszystkie trzy ceny.',
        'Podajesz prawdziwe liczby i trzymasz dowód, na przykład starą kartę. Sztuczne podnoszenie ceny przed obniżką jest zabronione przez prawo, nie tylko przez nas.',
        `Rabat procentowy może wynieść najwyżej ${OFFER.maxPercent}%.`,
      ],
    },
    {
      id: 'alkohol',
      title: 'Alkohol',
      body: [
        'Alkohol nie może być nagrodą, kuponem, tematem relacji, wydarzenia, powiadomienia ani podpisu na stojaku. Dotyczy to także piwa 0%. To zasada TAPI dla każdego lokalu, niezależnie od koncesji.',
        'Alkohol może być w menu ze zwykłą ceną, ale bez obniżki i bez zachęty.',
        'Aplikacja zatrzymuje teksty ze słowami o alkoholu. Jeśli mimo to taka treść się pojawi, usuniemy ją.',
      ],
    },
    {
      id: 'stukniecia',
      title: 'Stojak, punkty i kupony',
      body: [
        [
          'Stojak stoi w lokalu, w miejscu, do którego gość sięgnie sam. Nie wysyłaj nikomu zdjęcia jego kodu.',
          `Gość dostaje ${POINTS.visit} punktów za wizytę i ${POINTS.firstVisit} za pierwszą, raz na ${TAP.againAfterHours} godzin. Punkty dajemy my, lokal za nie nie płaci.`,
          'Zespół nie zbiera punktów we własnym lokalu i nie stuka za gości.',
          `Ofertę wyceniasz na ${OFFER.minCost}–${OFFER.maxCost.toLocaleString('pl')} punktów. Ustalasz warunki i liczbę sztuk, zanim ją opublikujesz.`,
          `Kupon jest ważny ${COUPON.minutes} minut. Ważny kupon trzeba zrealizować, także wtedy, gdy oferta właśnie się skończyła albo została wstrzymana.`,
          'Koszt nagrody ponosi lokal. Lokale nie rozliczają się z nami za punkty.',
        ],
        'Nie wolno dawać punktów, rabatu ani prezentu za opinię w TAPI, w Google ani nigdzie indziej. Możesz o nią poprosić każdego gościa, nie tylko zadowolonego.',
      ],
    },
    {
      id: 'rezerwacje',
      title: 'Rezerwacje',
      body: [
        `Na prośbę o stolik odpowiedz w ciągu ${BOOKING.answerHours} godzin. Potem wygasa. Przyjętą rezerwację trzeba przyjąć, a jeśli musisz ją odwołać, zrób to jak najwcześniej i podaj powód.`,
        `Telefon gościa i uwagi kasujemy ${BOOKING.keepContactDays} dni po terminie. Za dane rezerwacji, które przepiszesz do siebie, odpowiada lokal.`,
        'Gdy wpisujesz rezerwację przyjętą przez telefon, przechowujemy dane tej osoby na zlecenie lokalu. Zasady są w części „Dane osobowe”.',
      ],
    },
    {
      id: 'kolejnosc',
      title: 'Od czego zależy miejsce na liście',
      body: [
        'Na liście polecanych liczą się, od najważniejszego: czy lokal jest teraz otwarty, czy jego rodzaj pasuje do zainteresowań gościa i jak jest blisko, jeśli gość podał lokalizację. Te rzeczy wybraliśmy, bo decydują, czy gość może i zechce przyjść.',
        'Gość może wybrać też listę po odległości, ocenie albo od najnowszych. W planie dnia liczy się wybrany klimat, zainteresowania, wydarzenie, aktywna oferta, ocena i odległość, a zamknięte i za drogie miejsca odpadają.',
        'Płacąc, wpływasz na kolejność w jednym miejscu: lokal z planem VIP może trafić na początek strony listy polecanych, z napisem „Reklama”. Na stronie jest najwyżej jedno takie miejsce, więc plan nie gwarantuje, że lokal zobaczy każdy. Plan nie zmienia ocen, innych kolejności listy ani planów dnia.',
        'Na pozycję pomagają uzupełnione godziny, rodzaj lokalu i dokładne miejsce na mapie.',
        'Nie mamy własnych lokali i żadnemu nie dajemy po cichu lepszych warunków. Rabat dla pierwszych lokali opisujemy wyżej.',
      ],
    },
    {
      id: 'opinie',
      title: 'Opinie',
      body: [
        'Opinię pisze tylko gość, którego konto stuknęło w lokalu. Lokal może odpowiedzieć na każdą.',
        'Złej opinii nie usuwamy dlatego, że jest zła. Jeśli łamie prawo lub regulamin, zgłoś ją i napisz dlaczego.',
        'Nie wolno pisać ani kupować opinii o sobie lub konkurencji, podawać się za gościa ani naciskać na zmianę oceny.',
      ],
    },
    {
      id: 'dane-wyniki',
      title: 'Jakie dane widzi lokal',
      body: [
        'Lokal widzi liczby: stuknięcia, gości nowych i powracających, kupony, rezerwacje, obejrzenia relacji i oceny. Okres zależy od planu. Przy kuponie widzi pierwsze imię, przy rezerwacji dane, które gość podał. Nie widzi, kto stuknął ani kto obejrzał relację.',
        'My mamy dostęp do wszystkich danych lokalu w TAPI, bo prowadzimy usługę. Porównujemy je tylko zbiorczo. Nie sprzedajemy ich i nie pokazujemy innym lokalom.',
        `Po końcu umowy lokal traci dostęp do danych w panelu. Zanim skasujemy lokal, na prośbę wysłaną na ${o.email} prześlemy jego treści i wyniki w pliku.`,
      ],
    },
    {
      id: 'zawieszenie',
      title: 'Kiedy zawieszamy',
      body: [
        'Możemy usunąć treść, wstrzymać ofertę albo zawiesić lokal, gdy:',
        [
          'dane się nie zgadzają albo nie wiemy, czy to naprawdę Twój lokal,',
          'treść promuje alkohol, obraża, jest zmyślona, narusza czyjąś prywatność albo prawo,',
          'lokal nie wydaje obiecanych nagród albo oszukuje przy punktach, kuponach lub opiniach,',
          'lokal łamie ten regulamin mimo wezwania.',
        ],
        'Zaczynamy od najłagodniejszego rozwiązania. Najpóźniej w chwili zawieszenia wysyłamy powód: co się stało i którą zasadę to łamie. Wiadomość zostaje w skrzynce, można ją skopiować.',
        'Na czas zawieszenia lokal znika z list. Kupony już wydane i przyjęte rezerwacje trzeba zrealizować.',
        'Gdy chcemy całkiem zakończyć współpracę, uprzedzamy z powodami co najmniej 30 dni wcześniej. Krócej tylko wtedy, gdy wymaga tego prawo albo lokal łamał zasady wielokrotnie.',
      ],
    },
    {
      id: 'odwolanie',
      title: 'Odwołanie i spory',
      body: [
        `Od zawieszenia odwołasz się w aplikacji: popraw, co trzeba, i wyślij lokal jeszcze raz do sprawdzenia. Od innych decyzji: napisz na ${o.reportsEmail}. Odpowiemy w ciągu 14 dni. Jeśli się pomyliliśmy, od razu cofamy decyzję i jej skutki.`,
        'W sprawie usuniętej treści możesz też złożyć skargę do Prezesa Urzędu Komunikacji Elektronicznej.',
        `Reklamacje dotyczące planu, faktury lub stojaka wysyłaj na ${o.email}. Odpowiemy w ciągu 14 dni.`,
        'Jeśli się nie dogadamy, możemy razem wybrać mediatora, na przykład z listy prowadzonej przez sąd okręgowy. W każdej chwili możesz też pójść do sądu.',
      ],
    },
    {
      id: 'rezygnacja',
      title: 'Rezygnacja',
      body: [
        'Lokal możesz usunąć z TAPI w każdej chwili, w ustawieniach lokalu. Gości z rezerwacją zawiadomimy, a punkty z aktywnych kuponów wrócą do nich.',
        'Usunięcie jest nieodwracalne. Znikają oferty, wydarzenia i menu. Faktury i zapis zmian przechowujemy tak długo, jak mówi polityka prywatności.',
        'Prowadzisz jednoosobową firmę, a ta umowa nie ma dla Ciebie zawodowego charakteru? Masz wtedy część praw konsumenta, w tym prawo do odstąpienia w ciągu 14 dni. Nic w tym regulaminie ich nie ogranicza.',
      ],
    },
    {
      id: 'dane-osobowe',
      title: 'Dane osobowe na zlecenie lokalu',
      body: [
        'Ta część jest umową powierzenia z art. 28 RODO. Dotyczy osób, które lokal sam wpisuje do TAPI: gości z rezerwacji telefonicznych. Obejmuje imię, telefon, liczbę osób, termin i uwagi.',
        [
          'Przechowujemy te dane po to, żeby lokal mógł prowadzić rezerwacje, i tylko na jego polecenie. Poleceniem jest to, co zespół robi w aplikacji.',
          'Dostęp mają tylko osoby zobowiązane do poufności. Dane są szyfrowane w drodze, a baza sprawdza uprawnienia przy każdym pytaniu.',
          'Korzystamy z dostawców opisanych w polityce prywatności. O nowym uprzedzimy, a lokal może się sprzeciwić.',
          'Pomagamy odpowiedzieć na prośby tych osób. O wycieku zawiadamiamy lokal bez zwłoki, najpóźniej w ciągu 48 godzin od wykrycia.',
          `Telefon i uwagi kasujemy ${BOOKING.keepContactDays} dni po terminie, resztę razem z lokalem. Na prośbę najpierw wydamy kopię.`,
          'Odpowiadamy na pytania lokalu o to, jak chronimy dane, i pozwalamy to sprawdzić po umówieniu.',
        ],
        'Lokal odpowiada za to, że może te dane wpisać, i za poinformowanie gościa.',
      ],
    },
    {
      id: 'odpowiedzialnosc',
      title: 'Nasza odpowiedzialność',
      body: [
        'Prowadzimy TAPI starannie, ale nie obiecujemy liczby gości ani tego, że aplikacja będzie działać bez żadnej przerwy.',
        'Wobec lokalu, który jest przedsiębiorcą bez praw konsumenta, odpowiadamy za rzeczywistą szkodę, najwyżej do kwoty, którą lokal zapłacił nam przez ostatnie 12 miesięcy. Nie dotyczy to szkody wyrządzonej umyślnie ani innych przypadków, w których prawo nie pozwala na takie ograniczenie.',
      ],
    },
    {
      id: 'zmiany',
      title: 'Zmiany regulaminu i cen',
      body: [
        'O każdej zmianie zawiadamiamy w wiadomości, którą można zachować, co najmniej 15 dni wcześniej. Gdy zmiana wymaga od lokalu większej pracy, dajemy więcej czasu. Krócej tylko wtedy, gdy zmusza nas do tego prawo albo nagłe zagrożenie bezpieczeństwa.',
        'W tym czasie możesz zakończyć umowę ze skutkiem po 15 dniach od zawiadomienia. Oddamy pieniądze za niewykorzystane dni.',
        'Nowa cena planu nigdy nie dotyczy okresu już opłaconego.',
        'Umowa podlega prawu polskiemu.',
      ],
    },
  ],
});
