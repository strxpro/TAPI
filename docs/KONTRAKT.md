# Kontrakt: jak aplikacja rozmawia z danymi

Każda rzecz, którą aplikacja może przeczytać albo zmienić, ma jedną nazwę i jest na liście poniżej. Jest ich 166. Czego tu nie ma, tego aplikacja nie potrafi.

| Plik | Co w nim jest |
|---|---|
| `src/view/api/contract.ts` | Nazwy, dane wejściowe i wyniki. Najważniejszy: gdy ten dokument mówi co innego, rację ma plik. |
| `src/view/config/business.ts` | Wszystkie liczby: ceny, punkty, limity, czasy, teksty powiadomień. |
| ten dokument | Kto co może i co po czym następuje. |

Kontrakt obowiązuje w dwóch miejscach: w bazie i w trybie „Pokaz” w telefonie. Oba mają odpowiadać tak samo i przejść ten sam scenariusz testowy.

To jest umowa, nie raport z postępu. Mówi, jak ma być.

## Kto pyta

| Kto | Znaczy |
|---|---|
| **każdy** | Także bez konta. Z kontem widać dodatkowo swoje rzeczy. |
| **konto** | Zalogowany, z przyjętym regulaminem, niezablokowany. „Zawsze” = działa też przed regulaminem i po blokadzie. |
| **zespół** | Właściciel albo obsługa tego lokalu. Admin też, a każda jego zmiana trafia do dziennika. |
| **właściciel** | Zespół bez obsługi: wszystko, co kosztuje albo zmienia obietnicę dla gościa. |
| **zespół, bez admina** | Kupon potwierdza tylko ktoś, kto stoi za barem. Własnych powiadomień też nikt nie zmieni za Ciebie. |
| **admin** | Właściciel TAPI. |

Baza sprawdza to przy każdym wywołaniu, od nowa. Ukryty przycisk nie jest zabezpieczeniem.

## Lista metod

### Konto, zgody i skrzynka

| Metoda | Kto | | Co robi |
|---|---|---|---|
| `session.get` | każdy | czyta | Kim jestem, co jest włączone, ile mam nieprzeczytanych, która godzina na serwerze. |
| `profile.acceptTerms` | konto, zawsze | zmienia | Akceptacja regulaminu i wieku 16+, osobno zgoda na oferty. |
| `profile.update` | konto | zmienia | Imię, zdjęcie, język, zainteresowania, prywatność. |
| `profile.setOffersConsent` | konto, zawsze | zmienia | Włącza lub cofa zgodę na oferty w telefonie. |
| `push.register` | konto | zmienia | Ten telefon chce powiadomień. |
| `push.unregister` | konto, zawsze | zmienia | Ten telefon już nie chce (też przy wylogowaniu). |
| `inbox.list` | konto, zawsze | czyta | Powiadomienia, od najnowszych. |
| `inbox.markRead` | konto, zawsze | zmienia | Oznacza jako przeczytane. |
| `inbox.prefs` | konto | czyta | Które tematy wysyłamy na telefon. |
| `inbox.setPrefs` | konto | zmienia | Zmienia te tematy. |

### Miasto

| Metoda | Kto | | Co robi |
|---|---|---|---|
| `venues.list` | każdy | czyta | Lista lokali: szukanie, filtry, odległość. |
| `venues.pins` | każdy | czyta | Wszystkie pinezki na mapę. |
| `venues.get` | każdy | czyta | Pełna wizytówka. |
| `venues.menu` | każdy | czyta | Menu lokalu. |
| `venues.surprise` | każdy | czyta | „Nie wiem”: jedno otwarte miejsce. |
| `events.list` | każdy | czyta | Wydarzenia lokali i miasta. |
| `events.get` | każdy | czyta | Jedno wydarzenie. |
| `stories.list` | każdy | czyta | Relacje lokali, nieobejrzane najpierw. |
| `stories.seen` | każdy | zmienia | Zapamiętuje obejrzane. |
| `saves.list` | konto | czyta | Zapisane lokale i wydarzenia. |
| `saves.set` | konto | zmienia | Zapisuje albo usuwa z zapisanych. |

### Stuknięcia, punkty, kupony

| Metoda | Kto | | Co robi |
|---|---|---|---|
| `tap.preview` | każdy | czyta | Co kryje kod ze stojaka, jeszcze przed stuknięciem. |
| `tap.checkIn` | konto | zmienia | Stuknięcie: punkty, seria, mgła, oferta dnia. |
| `tap.history` | konto | czyta | Moje wizyty. |
| `tap.fog` | konto | czyta | Odsłonięte pola mapy. |
| `points.get` | konto | czyta | Stan punktów, poziom, seria. |
| `points.ledger` | konto | czyta | Historia punktów, wpis po wpisie. |
| `coupons.list` | każdy | czyta | Oferty, które można odebrać. |
| `coupons.claim` | konto | zmienia | Zamienia punkty na kupon ważny 10 minut. |
| `coupons.status` | konto | czyta | Czy obsługa już potwierdziła kupon. |
| `coupons.cancel` | konto | zmienia | Oddaje kupon, punkty wracają od razu. |
| `coupons.mine` | konto | czyta | Moje kupony. |

### Rezerwacje i plan dnia

| Metoda | Kto | | Co robi |
|---|---|---|---|
| `bookings.slots` | każdy | czyta | Wolne godziny na dany dzień i liczbę osób. |
| `bookings.create` | konto | zmienia | Rezerwuje stolik. |
| `bookings.mine` | konto | czyta | Moje rezerwacje. |
| `bookings.get` | konto | czyta | Jedna rezerwacja, status na żywo. |
| `bookings.cancel` | konto | zmienia | Odwołuje, najpóźniej do początku. |
| `plans.generate` | każdy | czyta | Układa dzień z prawdziwych, otwartych miejsc. |
| `plans.swaps` | każdy | czyta | Inne miejsca na jeden przystanek. |
| `plans.fit` | każdy | czyta | Liczy godziny od nowa po przestawieniu. |
| `plans.save` | konto | zmienia | Zapisuje plan. |
| `plans.mine` | konto | czyta | Moje plany. |
| `plans.get` | każdy | czyta | Plan mój albo z linku. |
| `plans.share` | konto | zmienia | Tworzy link albo go unieważnia. |
| `plans.remove` | konto | zmienia | Usuwa plan. |

### Ekipa

| Metoda | Kto | | Co robi |
|---|---|---|---|
| `friends.list` | konto | czyta | Moi znajomi. |
| `friends.invite` | konto | zmienia | Mój kod i link z zaproszeniem. |
| `friends.preview` | każdy | czyta | Kto zaprasza, zanim się zgodzę. |
| `friends.accept` | konto | zmienia | Przyjmuje zaproszenie. |
| `friends.remove` | konto | zmienia | Usuwa znajomego. |
| `friends.block` | konto | zmienia | Blokuje osobę, bez informowania jej. |
| `friends.unblock` | konto | zmienia | Odblokowuje. |
| `friends.blocked` | konto | czyta | Kogo blokuję. |
| `friends.ranking` | konto | czyta | Ranking z prawdziwych punktów, tylko wśród znajomych. |
| `rooms.mine` | konto | czyta | Moje pokoje. |
| `rooms.create` | konto | zmienia | Zakłada wspólny wieczór. |
| `rooms.join` | konto | zmienia | Dołącza kodem. |
| `rooms.get` | konto | czyta | Pokój: ludzie i głosy. |
| `rooms.leave` | konto | zmienia | Wychodzi z pokoju. |
| `rooms.removeMember` | konto | zmienia | Założyciel usuwa osobę, kod się zmienia. |
| `rooms.messages` | konto | czyta | Czat. |
| `rooms.send` | konto | zmienia | Wysyła tekst, lokal albo plan. |
| `rooms.removeMessage` | konto | zmienia | Usuwa swoją wiadomość. |
| `rooms.vote` | konto | zmienia | Głos na miejsce. |
| `rooms.photos` | konto | czyta | Zdjęcia, zakryte do następnego dnia. |
| `rooms.addPhoto` | konto | zmienia | Dodaje zdjęcie. |
| `rooms.removePhoto` | konto | zmienia | Usuwa swoje zdjęcie. |

### Opinie, zgłoszenia, usunięcie konta

| Metoda | Kto | | Co robi |
|---|---|---|---|
| `reviews.list` | każdy | czyta | Opinie o lokalu. |
| `reviews.save` | konto | zmienia | Pisze lub zmienia opinię, tylko po stuknięciu w tym lokalu. |
| `reviews.remove` | konto | zmienia | Usuwa swoją opinię. |
| `reports.create` | każdy | zmienia | Zgłasza treść. Bez konta trzeba podać e-mail. |
| `account.export` | konto, zawsze | czyta | Wszystkie moje dane w jednym pliku. |
| `account.delete` | konto, zawsze | zmienia | Naprawdę usuwa konto. |
| `account.keep` | konto, zawsze | zmienia | Cofa zaplanowane usunięcie. |

### Firma: lokal i wizytówka

| Metoda | Kto | | Co robi |
|---|---|---|---|
| `biz.venues.mine` | konto | czyta | Lokale, które prowadzę albo o które proszę. |
| `biz.venues.search` | konto | czyta | Szuka na liście TAPI. |
| `biz.venues.create` | konto | zmienia | Nowy lokal jako szkic. |
| `biz.venues.claim` | konto | zmienia | „To mój lokal”. |
| `biz.venues.submit` | właściciel | zmienia | Wysyła lokal do sprawdzenia. |
| `biz.venues.remove` | właściciel | zmienia | Usuwa lokal na zawsze. |
| `biz.venue.get` | zespół | czyta | Wizytówka do edycji. |
| `biz.venue.update` | właściciel | zmienia | Zmienia wizytówkę. |
| `biz.hours.save` | właściciel | zmienia | Godziny i dni wyjątkowe. |
| `biz.hours.setToday` | zespół | zmienia | Przełącznik „Zamknięte dziś”. |
| `biz.photos.add` | właściciel | zmienia | Dodaje zdjęcie. |
| `biz.photos.arrange` | właściciel | zmienia | Kolejność zdjęć, pierwsze to okładka. |
| `biz.menu.get` | zespół | czyta | Menu do edycji. |
| `biz.menu.saveSection` | właściciel | zmienia | Dodaje lub zmienia dział menu. |
| `biz.menu.removeSection` | właściciel | zmienia | Usuwa dział. |
| `biz.menu.saveItem` | właściciel | zmienia | Dodaje lub zmienia pozycję. |
| `biz.menu.removeItem` | właściciel | zmienia | Usuwa pozycję. |
| `biz.menu.arrange` | właściciel | zmienia | Kolejność działów i pozycji. |
| `biz.menu.scan` | właściciel | zmienia | Czyta zdjęcie karty. Niczego nie zapisuje. |
| `biz.menu.import` | właściciel | zmienia | Zapisuje to, co właściciel zatwierdził ze zdjęcia. |

### Firma: codzienna praca

| Metoda | Kto | | Co robi |
|---|---|---|---|
| `biz.today.get` | zespół | czyta | Ekran „Dziś”. |
| `biz.results.get` | zespół | czyta | Wyniki za wybrane dni. |
| `biz.redeem.preview` | zespół, bez admina | czyta | Sprawdza kupon: TAK albo NIE z powodem. |
| `biz.redeem.confirm` | zespół, bez admina | zmienia | Wykorzystuje kupon, dokładnie raz. |
| `biz.bookings.list` | zespół | czyta | Rezerwacje jednego dnia. |
| `biz.bookings.days` | zespół | czyta | Liczby na pasek dni. |
| `biz.bookings.create` | zespół | zmienia | Rezerwacja wpisana ręcznie. |
| `biz.bookings.setStatus` | zespół | zmienia | Przyjmij, odmów, odwołaj, przyszli, nie przyszli. |
| `biz.bookings.setNote` | zespół | zmienia | Notatka tylko dla zespołu. |
| `biz.bookings.settings` | zespół | czyta | Ustawienia rezerwacji. |
| `biz.bookings.saveSettings` | właściciel | zmienia | Zmienia miejsca, godziny i zasady. |

### Firma: oferty, relacje, wydarzenia, opinie

| Metoda | Kto | | Co robi |
|---|---|---|---|
| `biz.offers.list` | zespół | czyta | Oferty z licznikami. |
| `biz.offers.save` | właściciel | zmienia | Tworzy lub zmienia ofertę. |
| `biz.offers.setPaused` | właściciel | zmienia | Wstrzymuje albo wznawia. |
| `biz.offers.remove` | właściciel | zmienia | Usuwa ofertę. |
| `biz.stories.list` | zespół | czyta | Relacje z ostatnich 30 dni. |
| `biz.stories.publish` | zespół | zmienia | Publikuje relację. |
| `biz.stories.remove` | zespół | zmienia | Usuwa relację. |
| `biz.events.list` | zespół | czyta | Wydarzenia lokalu. |
| `biz.events.save` | właściciel | zmienia | Tworzy lub zmienia wydarzenie. |
| `biz.events.cancel` | właściciel | zmienia | Odwołuje i powiadamia zapisanych. |
| `biz.reviews.list` | zespół | czyta | Opinie gości. |
| `biz.reviews.reply` | właściciel | zmienia | Odpowiedź na opinię. |

### Firma: zespół, stojak, plan

| Metoda | Kto | | Co robi |
|---|---|---|---|
| `biz.team.list` | zespół | czyta | Zespół i zaproszenia. |
| `biz.team.invite` | właściciel | zmienia | Zaprasza kodem. |
| `biz.team.cancelInvite` | właściciel | zmienia | Unieważnia zaproszenie. |
| `biz.team.join` | konto | zmienia | Dołącza do zespołu. |
| `biz.team.setRole` | właściciel | zmienia | Właściciel albo obsługa. |
| `biz.team.remove` | zespół | zmienia | Usuwa z zespołu. Obsługa może usunąć tylko siebie. |
| `biz.stands.list` | właściciel | czyta | Kody i zamówienia stojaków. |
| `biz.stands.order` | właściciel | zmienia | Zamawia stojak (prośba, nie płatność). |
| `biz.stands.cancelOrder` | właściciel | zmienia | Odwołuje, póki nie wysłano. |
| `biz.stands.replaceCode` | właściciel | zmienia | Nowy kod, stary przestaje działać. |
| `biz.plan.get` | właściciel | czyta | Plan, limity, próba, prośba. |
| `biz.plan.startTrial` | właściciel | zmienia | 30 dni PRO bez karty. |
| `biz.plan.request` | właściciel | zmienia | Prośba o plan. Niczego nie pobiera. |
| `biz.plan.cancelRequest` | właściciel | zmienia | Cofa prośbę. |
| `biz.notify.get` | zespół, bez admina | czyta | Co z tego lokalu ma do mnie dzwonić. |
| `biz.notify.set` | zespół, bez admina | zmienia | Zmienia to. |

### Admin

| Metoda | Kto | | Co robi |
|---|---|---|---|
| `admin.queue.list` | admin | czyta | Sprawy do decyzji. |
| `admin.queue.decide` | admin | zmienia | Zgoda albo odmowa z powodem. |
| `admin.queue.undo` | admin | zmienia | Cofa decyzję. |
| `admin.venues.list` | admin | czyta | Wszystkie lokale. |
| `admin.venues.get` | admin | czyta | Lokal z planem, właścicielami i historią. |
| `admin.venues.create` | admin | zmienia | Dodaje lokal bez właściciela. |
| `admin.venues.suspend` | admin | zmienia | Zawiesza z uzasadnieniem. |
| `admin.venues.restore` | admin | zmienia | Przywraca. |
| `admin.venues.setPlan` | admin | zmienia | Ustawia plan po opłaconej fakturze. |
| `admin.people.list` | admin | czyta | Ludzie, dane zamaskowane. |
| `admin.people.get` | admin | czyta | Jedna osoba i jej historia. |
| `admin.people.reveal` | admin | zmienia | Pokazuje imię i e-mail. Powód trafia do dziennika. |
| `admin.people.adjustPoints` | admin | zmienia | Korekta punktów z powodem. |
| `admin.people.block` | admin | zmienia | Blokuje konto z uzasadnieniem. |
| `admin.people.unblock` | admin | zmienia | Odblokowuje. |
| `admin.people.setAdmin` | admin | zmienia | Daje lub zabiera rolę admina. |
| `admin.broadcast.estimate` | admin | czyta | Ile osób dostanie wiadomość. |
| `admin.broadcast.send` | admin | zmienia | Wysyła albo planuje. |
| `admin.broadcast.cancel` | admin | zmienia | Odwołuje zaplanowaną. |
| `admin.broadcast.list` | admin | czyta | Historia wysyłek. |
| `admin.business.get` | admin | czyta | Przychód, cel, płacące lokale. |
| `admin.business.setGoal` | admin | zmienia | Zmienia cel. |
| `admin.stands.list` | admin | czyta | Zamówienia stojaków. |
| `admin.stands.update` | admin | zmienia | Status, wpłata, numer przesyłki. |
| `admin.events.list` | admin | czyta | Wydarzenia miejskie i lokali. |
| `admin.events.save` | admin | zmienia | Tworzy lub zmienia wydarzenie miejskie. |
| `admin.events.cancel` | admin | zmienia | Odwołuje wydarzenie. |
| `admin.spots.list` | admin | czyta | Atrakcje do planu dnia. |
| `admin.spots.save` | admin | zmienia | Dodaje lub zmienia atrakcję. |
| `admin.spots.remove` | admin | zmienia | Usuwa atrakcję. |
| `admin.flags.list` | admin | czyta | Przełączniki funkcji. |
| `admin.flags.set` | admin | zmienia | Włącza lub wyłącza funkcję. |
| `admin.audit.list` | admin | czyta | Dziennik: kto, co, kiedy. |

## Kupon

```mermaid
stateDiagram-v2
  [*] --> active: gość przytrzymuje, punkty schodzą
  active --> used: obsługa potwierdza
  active --> expired: mija 10 minut, punkty wracają
  active --> cancelled: gość oddaje, punkty wracają
  used --> [*]
  expired --> [*]
  cancelled --> [*]
```

- Jeden aktywny kupon na osobę i 5 kuponów na dobę. Ta sama oferta odebrana drugi raz pokazuje ten sam, jeszcze ważny kupon.
- Oferta za 0 punktów wymaga stuknięcia w tym lokalu w ostatnich 20 godzinach.
- Kupon wygasa sam, także gdy nikt nie patrzy. Kto zapyta o punkty po czasie, zobaczy już zwrot. Sztuka też wraca do puli.
- Dwie osoby z obsługi potwierdzają naraz: jedna dostaje TAK, druga NIE („już wykorzystany”).
- Punkty nie schodzą poniżej zera, nawet przy dwóch telefonach naraz.
- Obsługa widzi tylko imię gościa.

## Rezerwacja

```mermaid
stateDiagram-v2
  [*] --> pending: gość rezerwuje
  [*] --> confirmed: mała grupa albo wpis ręczny
  pending --> confirmed: lokal przyjmuje
  pending --> declined: lokal odmawia
  pending --> cancelled: gość odwołuje
  pending --> expired: brak odpowiedzi
  confirmed --> cancelled: gość albo lokal odwołuje
  confirmed --> arrived: przyszli
  confirmed --> no_show: nie przyszli
  arrived --> no_show: poprawka
  no_show --> arrived: poprawka
```

- **Czy jest miejsce:** od liczby miejsc odejmujemy wszystkich gości z rezerwacji `pending`, `confirmed` i `arrived`, które nachodzą na ten czas (początek + czas pobytu). `few` = po tej rezerwacji zostaną najwyżej 4 miejsca.
- Dwie osoby biorą ostatni stolik: jedna go dostaje, druga widzi „pełne”. Baza ustawia je w kolejce (blokada na lokal i dzień).
- Bez odpowiedzi prośba wygasa po 24 godzinach, a najpóźniej o godzinie rezerwacji.
- `arrived` można zaznaczyć od 60 minut przed początkiem, `no_show` od początku. Poprawka do 12:00 następnego dnia.
- Rezerwacja na 00:30 po piątkowej nocy ma datę sobotnią.
- „Zamknięte dziś” zatrzymuje nowe rezerwacje. Istniejących nie odwołuje: ekran mówi, ile ich jest, a decyzja należy do lokalu.
- Rezerwacje wymagają planu PRO. Po jego końcu nowych nie ma, przyjęte zostają i da się je prowadzić.

## Lokal: od szkicu do mapy

```mermaid
stateDiagram-v2
  [*] --> draft: właściciel dodaje
  draft --> pending: wysyła do sprawdzenia
  pending --> verified: zgoda admina
  pending --> rejected: odmowa z powodem
  rejected --> pending: poprawia i wysyła znowu
  verified --> suspended: zawieszenie z powodem
  suspended --> verified: przywrócenie albo uznane odwołanie
```

- Goście widzą tylko `verified`, i tylko gdy właściciel nie ukrył wizytówki. Reszta świata dostaje `not_found`.
- Odwołanie od zawieszenia trafia do kolejki. Lokal czeka dalej jako `suspended`, a właściciel widzi `inReview`.
- Zawieszony lokal kończy to, co zaczęte: wydane kupony i przyjęte rezerwacje. Nowych nie ma.
- Nowa nazwa, adres albo pinezka sprawdzonego lokalu czeka na admina. Goście widzą do tego czasu stare dane, reszta zmian działa od razu.
- „To mój lokal” (`biz.venues.claim`) nie daje żadnych praw przed zgodą admina.
- Kod QR lokal ma od pierwszego dnia. Do sprawdzenia lokalu nie daje punktów.

## Stojak

```mermaid
stateDiagram-v2
  [*] --> requested: właściciel zamawia
  requested --> accepted: przyjęte, wysyłamy fakturę
  accepted --> shipped: wpłata jest, stojak wysłany
  shipped --> delivered: pierwsze stuknięcie albo admin
  requested --> cancelled: rezygnacja albo odmowa
  accepted --> cancelled: rezygnacja albo odmowa
```

- W kolejce admina zamówienie jest dwa razy: gdy przyjdzie, i drugi raz po zaznaczeniu wpłaty.
- Kody stojaków powstają przy `shipped`. Nowy stojak nie wyłącza starego kodu.
- Jedno otwarte zamówienie na lokal. Cenę liczy baza.

## Kolejka admina: co znaczy zgoda i odmowa

| Sprawa | W prawo (zgoda) | W lewo (odmowa, zawsze z powodem) |
|---|---|---|
| `venue` | lokal wchodzi na mapę; przy odwołaniu wraca | właściciel poprawia i wysyła znowu; przy odwołaniu zostaje zawieszony |
| `venue_claim` | osoba zostaje właścicielem | nic się nie zmienia, może poprosić jeszcze raz |
| `venue_change` | nowe dane wchodzą na wizytówkę | zostają poprzednie |
| `report` | zgłoszenie słuszne: treść znika, a jej autor dostaje uzasadnienie | treść zostaje, zgłaszający dostaje odpowiedź |
| `stand_order` | jeden krok dalej: przyjęte, potem wysłane | zamówienie odwołane |
| `billing` | plan działa od teraz na opłacony okres | prośba zamknięta, plan bez zmian |
| `account_deletion` | konto usuwamy teraz | niedostępna: tego prawa nie można odmówić |

- Odmowa `account_deletion` zwraca `not_allowed: state`.
- Po uznanym zgłoszeniu lokal zostaje zawieszony, osoba zablokowana, każda inna treść usunięta. Wyjątek: przy „Błędne dane” nic nie znika, admin poprawia dane i dopiero wtedy zatwierdza.
- Decyzja działa od razu, a powiadomienia czekają 8 sekund na „Cofnij”. Cofnięcie przywraca dokładnie poprzedni stan. Usunięcie konta rusza dopiero po tym czasie.
- Każda decyzja, odsłonięcie danych i korekta punktów trafia do dziennika. Z dziennika nic się nie usuwa.

## Stuknięcie, krok po kroku

Baza sprawdza po kolei i zatrzymuje się na pierwszym „nie”:

1. Kod nieznany albo wyłączony: `not_found`. Po 10 pomyłkach w godzinę: `limit`.
2. To samo stuknięcie w ciągu 2 minut: ten sam wynik z `repeated: true`, bez nowych punktów.
3. Lokal niesprawdzony, zawieszony albo ukryty: `not_allowed: off`.
4. Od ostatniego stuknięcia tutaj minęło mniej niż 20 godzin: `too_soon` z godziną następnego.
5. Dziewiąty lokal w 20 godzinach: `limit`.
6. Ponad 60 minut poza godzinami otwarcia: `closed`. Lokalu bez podanych godzin nie sprawdzamy.
7. Gość podał położenie i jest dalej niż 300 m plus dokładność telefonu: `not_allowed: too_far`. Położenia nie zapisujemy.

Punkty: 50 za wizytę, 50 za pierwszą w tym lokalu, a przy pierwszej wizycie w tygodniu seria: 10 za każdy tydzień z rzędu od drugiego, najwięcej 50. Za opinię nie ma punktów nigdy, ani w TAPI, ani w Google.

## Godziny otwarcia

| Zapis | Znaczy |
|---|---|
| piątek 17:00–03:00 | od piątku 17:00 do soboty 03:00 |
| 08:00–08:00 | pełna doba |
| brak zakresów | tego dnia zamknięte |
| brak godzin w całym tygodniu | „godziny nieznane”, nigdy „zamknięte” |

1. Dzień wyjątkowy zastępuje cały zwykły dzień, razem z jego nocą.
2. „Zamknięte dziś” zamyka to, co trwa, i to, co zaczyna się dziś. Jutro godziny wracają same.
3. Zakresy, które się stykają, to jedno otwarcie: przy pełnej dobie nie ma godziny zamknięcia.
4. Liczymy w strefie lokalu, też przy zmianie czasu. Godziny, której danej nocy nie ma, nie proponujemy. Gdy wypada dwa razy, liczy się pierwsza.

## Plan dnia

1. Kandydaci: sprawdzone lokale, atrakcje z panelu i wydarzenia, otwarte przez cały pobyt i w budżecie.
2. Ocena: klimat, zainteresowania, oferta, wydarzenie i opinie na plus, odległość na minus. Wagi są w `PLANNER`.
3. Układamy od najwcześniejszej godziny, zawsze z najlepszym, co jeszcze pasuje.

Zawsze prawda: żadne miejsce dwa razy, najwyżej dwa z rzędu tego samego rodzaju, godziny się nie nakładają, budżet nie jest przekroczony. To samo pytanie z tym samym `seed` daje ten sam plan, dopóki dane się nie zmienią. Gdy otwartych miejsc jest mało, plan jest krótszy. Nigdy nie dopychamy go zamkniętymi.

## Gdy coś się nie uda

Metoda oddaje pełny wynik albo jeden z tych błędów. Nie ma „prawie się udało”.

| Kod | Kiedy | Co wie ekran |
|---|---|---|
| `not_signed_in` | trzeba konta | otwiera logowanie i powtarza |
| `not_allowed` | nie wolno | dlaczego: regulamin, blokada, rola, za daleko, brak stuknięcia, plan, wyłączone, stan |
| `not_found` | nie ma albo nie Twoje | |
| `invalid` | złe dane | które pola i co z nimi |
| `limit` | za dużo | czego, ile wolno, od kiedy znowu |
| `too_soon` | za wcześnie na stuknięcie | od kiedy można |
| `expired` | po czasie | kiedy minęło |
| `already_used` | wykorzystane | kiedy |
| `no_points` | za mało punktów | ile trzeba, ile jest |
| `alcohol` | alkohol w promocji | w którym polu i które słowa |
| `closed` | zamknięte | kiedy otwierają |
| `full` | brak miejsc albo sztuk | ile zostało |
| `conflict` | ktoś był szybszy albo już tak jest | co dokładnie |
| `offline` | brak sieci (ustala telefon) | |
| `server` | nasza wina | numer do znalezienia w dzienniku |

**Dla bazy.** Zwykły błąd: `raise exception using errcode = 'P0001', message = '<kod>', detail = '<szczegóły jako JSON>'`. Metody oznaczone `counted` zwracają zamiast tego `{"error":{"code":…,"details":…}}`, bo `raise` cofa cały zapis, razem z licznikiem pomyłek. Klient zamienia obie postaci na `ApiError`.

**Powtórzone żądanie.** Sieć w piwnicy gubi odpowiedzi. Metody z `clientId` rozpoznają drugi raz to samo i oddają pierwszy wynik. Reszta jest bezpieczna sama z siebie: drugie stuknięcie, kupon i rezerwacja zwracają pierwsze.

### Limity i skąd się biorą

| `limit.what` | Liczba w `business.ts` |
|---|---|
| `taps` | `TAP.maxPerDay` |
| `claims` · `offer_per_guest` | `COUPON.perDay` · pole oferty `perGuest` |
| `bookings` | `BOOKING.perGuest` |
| `code_attempts` | `LIMITS.wrongCodesPerHour`, przy kuponach `COUPON.wrongCodes` na 10 minut |
| `messages` · `rooms` · `members` | `ROOM.messagesPerMinute` · `ROOM.perPerson` · `ROOM.members` |
| `photos` | `ROOM.photosPerPerson`, w lokalu `PLANS[plan].photos` |
| `offers` · `stories` · `events` · `team` | `PLANS[plan]` |
| `venues` · `menu_items` | `LIMITS.venuesPerPerson` · `LIMITS.menuItems` |
| `friends` · `plans` | `FRIENDS.max` · `PLANNER.savedPerPerson` |
| `reports` · `exports` · `menu_scans` | `LIMITS.reportsPerDay` · `exportsPerDay` · `menuScansPerDay` |
| `broadcasts` | `LIMITS.broadcastsPerWeek` |
| `requests` | `LIMITS.openStandOrders`, `standCodeChangesPerDay`, `revealsPerDay` |

## Alkohol

Baza i widok sprawdzają tę samą listę (`ALCOHOL`): oferty, relacje, wydarzenia i wysyłki admina. W menu alkohol może być, ale nigdy z przeceną. Lista łapie zwykłe przypadki, nie wszystkie. Resztę łapią zgłoszenia i admin.

## Prywatność

- Lokal nie dowiaduje się, kto stuknął ani kto obejrzał relację. Widzi liczby, a przy rezerwacji i kuponie imię.
- Nie ma szukania ludzi. Znajomym zostaje się tylko przez kod albo link.
- Adres zakrytego zdjęcia z pokoju nie wychodzi z serwera przed czasem. Czasu odsłonięcia nikt nie może przesunąć.
- Położenie gościa służy do policzenia odległości i znika razem z odpowiedzią.
- **Usunięcie konta** kasuje profil, punkty, kupony, zapisane, plany, opinie, wiadomości i zdjęcia. Przyszłe rezerwacje odwołuje. Stuknięcia i minione rezerwacje zostają w statystykach lokalu bez osoby. Jedyny właściciel lokalu czeka najwyżej 30 dni, a potem usuwa go zegar, także bez admina.

## Zegar

Rzeczy, które dzieją się same. Każda musi znieść uruchomienie dwa razy.

| Co | Kiedy |
|---|---|
| zwrot punktów za wygasłe kupony | co minutę |
| powiadomienia po czasie na „Cofnij”, wysyłki, push | co minutę |
| wygaśnięcie rezerwacji bez odpowiedzi | co 5 minut |
| przypomnienie 3 godziny przed rezerwacją | co 5 minut |
| odsłonięcie zdjęć o 10:00 | co 5 minut |
| koniec próby i planu, przypomnienie 5 dni przed końcem próby | co godzinę |
| usunięcia kont, których termin minął | co godzinę |
| pokoje 30 dni po odsłonięciu, pliki, których nikt nie użył | raz w nocy |
| tygodniowy raport dla lokali | poniedziałek 10:00 |

Oferty wysyłamy najwyżej dwa razy w tygodniu, nigdy między 21:00 a 9:00 i tylko do osób ze zgodą.

## Co baza musi znać

Tabela `app_config` ma jeden wiersz na każdy klucz obiektu `APP_CONFIG` z `business.ts`: `terms_version`, `city`, `prices`, `trial`, `plans`, `goal`, `tap`, `points`, `levels`, `fog`, `offer`, `coupon`, `booking`, `planner`, `friends`, `room`, `limits`, `text`, `alcohol`, `interests`, `decision_reasons`, `notifications`.

Migrację tworzymy z tego obiektu, nie przepisujemy ręcznie. Zmiana liczby = zmiana w `business.ts` i nowa migracja. Wyjątek: cel z panelu (`admin.business.setGoal`) baza trzyma u siebie.

## Pliki

| Do czego | Kto zobaczy |
|---|---|
| profil, lokal, menu, oferta, relacja, wydarzenie, atrakcja | każdy (`public/…`) |
| zdjęcia z pokoju | członkowie pokoju, po odsłonięciu (`private/…`) |
| dokument lokalu, zdjęcie karty do odczytania | nadawca i admin (`private/…`) |

Plik działa dopiero, gdy metoda go podepnie, i tylko temu, kto go wysłał. Niepodpięty znika po dobie.

## Czego jeszcze nie ma

- **Płatności.** Plan i stojak to prośba: „Odezwiemy się z fakturą”. Plan włącza admin po wpłacie.
- **Menu ze zdjęcia.** `biz.menu.scan` to osobna usługa, nie funkcja w bazie. Dopóki nie działa, przełącznik `menu_scan` jest wyłączony, a w „Pokazie” ekran mówi to wprost.
- **Pierwszy admin.** Pierwszą rolę nadaje się ręcznie w bazie. Kolejne z panelu.
- **Adres `tapi.app`** jest wpisany w kody QR. Przed drukiem stojaków trzeba mieć tę domenę.
