# Kontrakt: jak aplikacja rozmawia z danymi

**Wersja 1, zamrożona.** Od teraz zmienia ją tylko lider, z wpisem na końcu tego dokumentu.

Każda rzecz, którą aplikacja może przeczytać albo zmienić, ma jedną nazwę i jest na liście poniżej. Jest ich 292. Czego tu nie ma, tego aplikacja nie potrafi.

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
| **zespół** | Właściciel albo obsługa tego lokalu, z kontem jak wyżej. Admin też, a każda jego zmiana trafia do dziennika. |
| **właściciel** | Zespół bez obsługi: wszystko, co kosztuje albo zmienia obietnicę dla gościa. |
| **zespół, bez admina** | Kupon potwierdza tylko ktoś, kto stoi za barem. Własnych powiadomień też nikt nie zmieni za Ciebie. |
| **admin** | Właściciel TAPI. |

Lokal, którego nie ma, odpowiada tak samo jak cudzy: `not_allowed: role`. Baza sprawdza to przy każdym wywołaniu, od nowa. Ukryty przycisk nie jest zabezpieczeniem.

## Lista metod

### Konto, zgody i skrzynka

| Metoda | Kto | | Co robi |
|---|---|---|---|
| `session.get` | każdy | czyta | Kim jestem, co jest włączone, ile mam nieprzeczytanych, która godzina na serwerze. |
| `profile.acceptTerms` | konto, zawsze | zmienia | Akceptacja regulaminu, rok urodzenia (16+), osobno zgoda na oferty. Za pierwszym razem także imię. |
| `profile.update` | konto | zmienia | Imię, zdjęcie, język, zainteresowania, prywatność, nick, telefon, miasto, data albo rok urodzenia, nazwisko, kilka słów o sobie, awatar, skąd o nas wiesz, z kim wychodzisz i gdzie mieszkasz. |
| `profile.checkHandle` | konto | czyta | Czy nick jest wolny, także przed zgodami. Nie mówi, czyj jest. |
| `profile.counts` | konto | czyta | Liczniki w profilu: zapisane, listy, kupony, plany, rezerwacje, miejsca, znajomi. |
| `profile.wishes` | konto | czyta | O jakie miasta i języki proszę. |
| `profile.wish` | konto | zmienia | Dopisuje albo cofa taką prośbę. |
| `collections.list` | konto | czyta | Moje listy miejsc. |
| `collections.get` | konto | czyta | Jedna lista z kartami lokali. |
| `collections.save` | konto | zmienia | Nowa lista albo zmiana nazwy i miejsc. |
| `collections.put` | konto | zmienia | Jedno miejsce do listy albo z listy. |
| `collections.remove` | konto | zmienia | Usuwa listę. |
| `collections.import` | konto | zmienia | Przenosi listy z telefonu na konto. |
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
| `towns.get` | każdy | czyta | Co jest teraz w miejscowości: ile lokali i wydarzeń, a gdy nie ma nic, najbliższe lokale i czy proszę o wiadomość. |
| `venues.list` | każdy | czyta | Lista lokali: szukanie, filtry, kolejność, odległość, liczba wszystkich pasujących. |
| `venues.pins` | każdy | czyta | Wszystkie pinezki na mapę. |
| `venues.get` | każdy | czyta | Pełna wizytówka. |
| `venues.menu` | każdy | czyta | Menu lokalu. |
| `venues.nearby` | każdy | czyta | „Polecane obok”: najpierw lokale, które ten lokal sam poleca, potem najbliższe. Każdy z powodem. |
| `venues.surprise` | każdy | czyta | „Nie wiem”: jedno otwarte miejsce. |
| `venues.cards` | każdy | czyta | Polecane e-wizytówki: telefon, strona, Instagram, Facebook, profil Google, e-mail. |
| `today.cards` | każdy | czyta | „Dziś dla Ciebie”: najwyżej pięć kart na dzień, każda z jednym powodem. |
| `venues.viewed` | każdy | zmienia | Wizytówka naprawdę otwarta. Dodaje jeden do licznika dnia, nie zapisuje czyje. Woła się ją przez `countView()`. |
| `usage.add` | każdy | zmienia | Ile razy otwarto części TAPI: paczka liczników bez osoby i bez telefonu. Woła się ją tylko przez `api/usage.ts`, który pilnuje wyłącznika. |
| `venues.google` | każdy | zmienia | Które to miejsce w Google, żeby Google narysował swoją kartę. Liczy każde otwarcie. Domyślnie wyłączone (`google`). Opis: `docs/GOOGLE.md`. |
| `events.list` | każdy | czyta | Wydarzenia lokali i miasta. |
| `events.get` | każdy | czyta | Jedno wydarzenie. |
| `search.suggest` | każdy | czyta | Podpowiedzi pod polem szukania: lokal, wydarzenie, kategoria, cecha, dzielnica. |
| `map.stats` | każdy | czyta | Liczby nad mapą: miasto, a z kontem także moje części miasta, wizyty i punkty za odkrycia. |
| `stories.list` | każdy | czyta | Relacje lokali, nieobejrzane najpierw. |
| `stories.seen` | każdy | zmienia | Zapamiętuje obejrzane. |
| `saves.list` | konto | czyta | Zapisane lokale i wydarzenia. |
| `saves.set` | konto | zmienia | Zapisuje albo usuwa z zapisanych. Przy wydarzeniu także: przypomnij dzień wcześniej albo nie, i „Idę” (`going`). |
| `follows.list` | konto | czyta | Obserwowane lokale, na górze te z nowościami. |
| `follows.set` | konto | zmienia | Obserwuję albo nie, z dzwonkiem albo po cichu. |
| `follows.seen` | konto | zmienia | Nowości obejrzane: kropka gaśnie. |

### Stuknięcia, punkty, kupony

| Metoda | Kto | | Co robi |
|---|---|---|---|
| `tap.preview` | każdy | czyta | Co kryje kod ze stojaka, jeszcze przed stuknięciem. |
| `tap.checkIn` | konto | zmienia | Stuknięcie: punkty, seria, mgła, oferta dnia. |
| `tap.history` | konto | czyta | Moje wizyty. |
| `tap.fog` | konto | czyta | Odsłonięte pola mapy. |
| `points.get` | konto | czyta | Stan punktów, poziom, seria. |
| `points.ledger` | konto | czyta | Historia punktów, wpis po wpisie. |
| `daily.get` | każdy | czyta | Niespodzianka dnia: czy już odsłonięta, który dzień z siedmiu. |
| `daily.open` | każdy | zmienia | Odsłania dzisiejszą. Powtórka i drugi telefon oddają to samo. |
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
| `plans.generate` | każdy | czyta | Układa plan z prawdziwych, otwartych miejsc: od kilku godzin do 60 dni. |
| `plans.refill` | każdy | czyta | Układa od nowa jeden dzień, reszta zostaje. |
| `plans.swaps` | każdy | czyta | Inne miejsca na jeden przystanek. |
| `plans.options` | każdy | czyta | Co można dołożyć do dnia: propozycje albo szukanie po nazwie. |
| `plans.fit` | każdy | czyta | Liczy godziny od nowa po przestawieniu. |
| `plans.save` | konto | zmienia | Zapisuje plan. |
| `plans.rename` | konto | zmienia | Zmienia nazwę. |
| `plans.mine` | konto | czyta | Moje plany. |
| `plans.today` | konto | czyta | Mój plan na dziś albo `null`. |
| `plans.get` | każdy | czyta | Plan mój albo z linku. |
| `plans.share` | konto | zmienia | Tworzy link albo go unieważnia. |
| `plans.remove` | konto | zmienia | Usuwa plan. |

### Grupa

| Metoda | Kto | | Co robi |
|---|---|---|---|
| `invites.preview` | każdy | czyta | Co otwiera link: znajomy, pokój albo zespół lokalu. Zanim się zgodzę. |
| `friends.list` | konto | czyta | Moi znajomi. |
| `friends.invite` | konto | zmienia | Mój kod i link z zaproszeniem. |
| `friends.accept` | konto | zmienia | Przyjmuje zaproszenie. |
| `friends.remove` | konto | zmienia | Usuwa znajomego. |
| `friends.block` | konto | zmienia | Blokuje osobę, bez informowania jej. |
| `friends.unblock` | konto | zmienia | Odblokowuje. |
| `friends.blocked` | konto | czyta | Kogo blokuję. |
| `friends.ranking` | konto | czyta | Ranking z prawdziwych punktów, tylko wśród znajomych. Obok liczba miejsc i tytuł. |
| `friends.invited` | konto | czyta | Kto przyszedł z mojego linku i czy był już gdzieś. |
| `friends.find` | konto | czyta | Osoba o dokładnie takim nicku. |
| `friends.ask` | konto | zmienia | Prośba o znajomość po nicku. |
| `friends.asks` | konto | czyta | Prośby do mnie i moje. |
| `friends.answer` | konto | zmienia | Przyjmuje prośbę albo odmawia. |
| `friends.cancelAsk` | konto | zmienia | Cofa moją prośbę. |
| `friends.badge` | konto | czyta | Liczba na zakładce Znajomi. |
| `friends.here` | konto | czyta | Kto ze znajomych jest teraz na mieście, i ja. |
| `friends.endHere` | konto | zmienia | „Już mnie tu nie ma”, we wszystkich rozmowach naraz. |
| `friends.comeOver` | konto | zmienia | „Idę do ciebie”: „Będę o…” w naszej rozmowie. |
| `friends.page` | konto | czyta | Strona znajomego: gdzie jest, relacje, wspólne kapsuły i grupy, ranking. Jedno pytanie. |
| `friends.map` | konto | czyta | Lokale, w których znajomi dali znać „Jestem tu”. |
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

### Rozmowy

Zasady: „Rozmowa” niżej. Jak zbudować ekran: `docs/CZAT.md`.

| Metoda | Kto | | Co robi |
|---|---|---|---|
| `talks.list` | konto | czyta | Wszystkie rozmowy na jednej liście: we dwoje, grupy, wieczory. |
| `talks.get` | konto | czyta | Jedna rozmowa: ludzie, wygląd, przypięta wiadomość, moje ustawienia. |
| `talks.messages` | konto | czyta | Starsze wiadomości, stronami. |
| `talks.sync` | konto | czyta | Co się zmieniło od ostatniego pytania. Mówi też, dokąd doczytałem i czy piszę. |
| `talks.preview` | każdy | czyta | Co otwiera link do grupy. Zanim się zgodzę. |
| `talks.stickers` | konto | czyta | Lokale, których naklejki mam po wizycie. |
| `talks.night` | konto | czyta | Moje godziny ciszy. |
| `talks.setNight` | konto | zmienia | Ustawia godziny ciszy. |
| `talks.openPair` | konto | zmienia | „Napisz” do znajomego. Zawsze ta sama rozmowa. |
| `talks.create` | konto | zmienia | Zakłada stałą grupę. |
| `talks.join` | konto | zmienia | Dołącza do grupy kodem. |
| `talks.update` | konto | zmienia | Nazwa, zdjęcie albo znak, kolor. |
| `talks.setPrefs` | konto | zmienia | Tylko moje: wyciszenie, przypięcie, potwierdzenia, wspomnienia. |
| `talks.addPeople` | konto | zmienia | Dodaje znajomych. |
| `talks.removePerson` | konto | zmienia | Założyciel usuwa osobę, kod się zmienia. |
| `talks.renewCode` | konto | zmienia | Nowy link, stary przestaje działać. |
| `talks.leave` | konto | zmienia | Wychodzi. We dwoje: czyści rozmowę u mnie. |
| `talks.markRead` | konto | zmienia | Przeczytane, bez otwierania. |
| `talks.send` | konto | zmienia | Wysyła wiadomość dowolnego rodzaju. |
| `talks.edit` | konto | zmienia | Poprawia swój tekst przez 15 minut. |
| `talks.removeMessage` | konto | zmienia | Usuwa swoją wiadomość. |
| `talks.react` | konto | zmienia | Reakcja: jedna na osobę. |
| `talks.pin` | konto | zmienia | Przypina jedną wiadomość dla wszystkich. |
| `talks.votePoll` | konto | zmienia | Głos w ankiecie. |
| `talks.closePoll` | konto | zmienia | Zamyka ankietę. |
| `talks.setEta` | konto | zmienia | Przesuwa „Będę o” albo mówi „Jestem”. |
| `talks.search` | konto | czyta | Szuka słów w jednej rozmowie. |
| `talks.around` | konto | czyta | Wiadomość razem z sąsiednimi: skok do znalezionej. |
| `talks.photos` | konto | czyta | Wszystkie zdjęcia z rozmowy. |
| `talks.forward` | konto | zmienia | Podaje wiadomość dalej, do kilku rozmów naraz. |

### Relacje znajomych, kapsuła czasu, grupy

Zasady: „Relacje znajomych”, „Kapsuła czasu” i „Grupy” niżej.

| Metoda | Kto | | Co robi |
|---|---|---|---|
| `moments.circles` | konto | czyta | Rząd kółek: moje, znajomych i lokali, które obserwuję. |
| `moments.at` | konto | czyta | Na kartę lokalu: jego relacje i te, które zrobili tam znajomi. |
| `moments.add` | konto | zmienia | Zdjęcie albo napis na kolorze, z lokalem i ukryciem przed wybranymi. |
| `moments.remove` | konto | zmienia | Usuwa moją, od razu i wszędzie. |
| `moments.seen` | konto | zmienia | Obejrzane. |
| `moments.seenBy` | konto | czyta | Kto widział moją i komu jej nie pokazuję. |
| `moments.hideFrom` | konto | zmienia | Komu nie pokazywać tej jednej. |
| `moments.hidden` | konto | czyta | Kto nigdy nie widzi moich relacji. |
| `moments.setHidden` | konto | zmienia | Dodaje kogoś do tej listy albo zdejmuje. |
| `moments.reply` | konto | zmienia | Odpowiedź słowami, trafia do naszej rozmowy. |
| `moments.react` | konto | zmienia | Odpowiedź reakcją, też w rozmowie. |
| `capsules.list` | konto | czyta | Moje kapsuły: gotowe, zbierane, zamknięte, otwarte. |
| `capsules.get` | konto | czyta | Jedna kapsuła. Treść dopiero po otwarciu. |
| `capsules.create` | konto | zmienia | Zakłada: dla mnie, we dwoje albo z grupą. |
| `capsules.put` | konto | zmienia | Wkłada zdjęcie, głosówkę albo słowa. |
| `capsules.takeBack` | konto | zmienia | Wyjmuje wszystko, co moje, dopóki jest zbierana. |
| `capsules.seal` | konto | zmienia | Zamyka na dobre. |
| `capsules.open` | konto | zmienia | Otwiera, dla wszystkich w środku. |
| `capsules.removeThing` | konto | zmienia | Usuwa jedną moją rzecz po otwarciu. |
| `capsules.leave` | konto | zmienia | Wychodzę i zabieram wszystko, co moje. |
| `groups.list` | konto | czyta | Moje grupy i te otwarte w miejscowości, z szukaniem. |
| `groups.publish` | konto | zmienia | Prowadzący otwiera grupę dla miejscowości albo zmienia jej opis. |
| `groups.unpublish` | konto | zmienia | Z powrotem zamknięta grupa. |
| `groups.ask` | konto | zmienia | Prośba o wejście, z kilkoma słowami. |
| `groups.cancelAsk` | konto | zmienia | Cofa moją prośbę. |
| `groups.asks` | konto | czyta | Prośby, które czekają na moją decyzję. |
| `groups.answer` | konto | zmienia | Wpuszcza albo odmawia. |

### Opinie, zgłoszenia, usunięcie konta

| Metoda | Kto | | Co robi |
|---|---|---|---|
| `reviews.list` | każdy | czyta | Opinie o lokalu. |
| `reviews.save` | konto | zmienia | Pisze lub zmienia opinię, tylko po stuknięciu w tym lokalu. |
| `reviews.remove` | konto | zmienia | Usuwa swoją opinię. |
| `letters.get` | konto | czyta | Moja prywatna rozmowa z tym lokalem i to, czy ktoś tam w ogóle czyta (`reads`). |
| `letters.send` | konto | zmienia | Wiadomość „do lokalu”. |
| `letters.seen` | konto | zmienia | Odpowiedź przeczytana. |
| `letters.remove` | konto | zmienia | Kasuje całą rozmowę, u obu stron. |
| `reports.create` | każdy | zmienia | Zgłasza treść. Bez konta trzeba podać e-mail. |
| `account.export` | konto, zawsze | czyta | Wszystkie moje dane w jednym pliku. |
| `account.delete` | konto, zawsze | zmienia | Usuwa konto: od razu albo za 30 dni (`when: 'later'`). |
| `account.keep` | konto, zawsze | zmienia | Cofa zaplanowane usunięcie. |
| `account.devices` | konto, zawsze | czyta | Gdzie jestem zalogowana. |
| `account.signOutDevice` | konto, zawsze | zmienia | Wylogowuje jedno z tych urządzeń. |
| `account.signOutOthers` | konto, zawsze | zmienia | Wylogowuje wszystkie oprócz tego. |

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
| `biz.recommend.list` | zespół | czyta | Kogo poleca lokal i kto poleca jego. |
| `biz.recommend.set` | właściciel | zmienia | Poleca lokal albo przestaje. „Odwzajemnij” to ta sama metoda. |
| `biz.recommend.arrange` | właściciel | zmienia | Kolejność poleceń na wizytówce. |
| `biz.recommend.refuse` | właściciel | zmienia | „Nie pokazuj mnie tam”: goście przestają widzieć to polecenie. |
| `biz.hours.save` | właściciel | zmienia | Godziny i dni wyjątkowe. |
| `biz.hours.setToday` | zespół | zmienia | Przełącznik „Zamknięte dziś”. |
| `biz.photos.add` | właściciel | zmienia | Dodaje zdjęcie. |
| `biz.photos.arrange` | właściciel | zmienia | Kolejność zdjęć, pierwsze to okładka. |
| `biz.logo.set` | właściciel | zmienia | Logo lokalu: kwadrat z `media.upload(plik, 'logo')`. `null` je zdejmuje. |
| `biz.photos.setLook` | właściciel | zmienia | Jak zdjęcie leży w oknie: środek kadru, przybliżenie, wycinek. |
| `biz.menu.get` | zespół | czyta | Menu do edycji. |
| `biz.menu.saveSection` | właściciel | zmienia | Dodaje lub zmienia dział menu. |
| `biz.menu.removeSection` | właściciel | zmienia | Usuwa dział. |
| `biz.menu.saveItem` | właściciel | zmienia | Dodaje lub zmienia pozycję. |
| `biz.menu.setAvailable` | zespół | zmienia | Dziś nie ma albo znowu jest. |
| `biz.menu.removeItem` | właściciel | zmienia | Usuwa pozycję. |
| `biz.menu.arrange` | właściciel | zmienia | Kolejność działów i pozycji. |
| `biz.menu.scan` | właściciel | zmienia | Czyta jedną stronę karty: zdjęcie albo cały PDF. Niczego nie zapisuje. |
| `biz.menu.import` | właściciel | zmienia | Zapisuje to, co właściciel zatwierdził ze zdjęcia. |

### Firma: codzienna praca

| Metoda | Kto | | Co robi |
|---|---|---|---|
| `biz.today.get` | zespół | czyta | Ekran „Dziś”. |
| `biz.results.get` | zespół | czyta | Wyniki za wybrane dni, obok te same liczby z okresu przed nim. |
| `biz.results.setBill` | właściciel | zmienia | Średni rachunek wpisany przez właściciela, tylko do szacunku. |
| `biz.redeem.preview` | zespół, bez admina | czyta | Sprawdza kupon: TAK albo NIE z powodem. |
| `biz.redeem.confirm` | zespół, bez admina | zmienia | Wykorzystuje kupon, dokładnie raz. |
| `biz.redeem.recent` | zespół | czyta | Ostatnio wydane: co, kiedy i kto z obsługi. Bez gościa. |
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
| `biz.letters.list` | zespół | czyta | Wiadomości gości; `waiting: true` = tylko te, które czekają na odpowiedź. |
| `biz.letters.reply` | zespół | zmienia | Odpowiada gościowi. |
| `biz.letters.seen` | zespół | zmienia | Przeczytane; z `done: true` „nie trzeba odpowiadać”. |
| `biz.letters.close` | zespół | zmienia | Kończy rozmowę albo otwiera ją z powrotem. |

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
| `biz.stickers.order` | właściciel | zmienia | Zamawia naklejki z kodem (prośba, nie płatność). |
| `biz.stands.cancelOrder` | właściciel | zmienia | Odwołuje, póki nie wysłano. |
| `biz.stands.replaceCode` | właściciel | zmienia | Nowy kod, stary przestaje działać. |
| `biz.plan.get` | właściciel | czyta | Plan, limity, próba, prośba. |
| `biz.plan.startTrial` | właściciel | zmienia | 30 dni PRO bez karty. |
| `biz.plan.request` | właściciel | zmienia | Prośba o plan. Niczego nie pobiera. |
| `biz.plan.cancelRequest` | właściciel | zmienia | Cofa prośbę. |
| `biz.plan.setRenewal` | właściciel | zmienia | „Nie przedłużaj” i z powrotem. |
| `biz.invoices.list` | właściciel | czyta | Za co były prośby o fakturę i co z nimi. |
| `biz.invoices.data` | właściciel | czyta | Dane do faktury. |
| `biz.invoices.saveData` | właściciel | zmienia | Zapisuje dane do faktury. |
| `biz.notify.get` | zespół, bez admina | czyta | Co z tego lokalu ma do mnie dzwonić. |
| `biz.notify.set` | zespół, bez admina | zmienia | Zmienia to. |

### Admin

| Metoda | Kto | | Co robi |
|---|---|---|---|
| `admin.queue.list` | admin | czyta | Sprawy do decyzji. Kontakt do ludzi zamaskowany. |
| `admin.queue.reveal` | admin | zmienia | Pokazuje kontakt z jednej sprawy. Zostaje ślad w dzienniku. |
| `admin.queue.decide` | admin | zmienia | Zgoda albo odmowa z powodem. |
| `admin.queue.undo` | admin | zmienia | Cofa decyzję. |
| `admin.venues.list` | admin | czyta | Wszystkie lokale. |
| `admin.venues.get` | admin | czyta | Lokal z planem, właścicielami i historią. |
| `admin.venues.create` | admin | zmienia | Dodaje lokal bez właściciela. |
| `admin.venues.saveListed` | admin | zmienia | Wstawia lokal z listy albo odświeża go z nową datą sprawdzenia. |
| `admin.venues.checked` | admin | zmienia | Lokal z listy porównany ze źródłem i wszystko się zgadza: `checkedOn` = dziś. |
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
| `admin.crowd.get` | admin | czyta | „Kto i co”: skąd przychodzą, wiek, co lubią, z kim wychodzą, gdzie mieszkają, czego używają i gdzie się zatrzymują. Same grupy, od 5 osób. |
| `admin.business.get` | admin | czyta | Przychód, cel, lokale płacące, na próbie i za darmo, ciche lokale z telefonem. |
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
| `admin.wishes.list` | admin | czyta | O jakie miasta i języki proszą ludzie, ile osób. Bez nazwisk. |

## Kupon

```mermaid
stateDiagram-v2
  [*] --> active: gość przytrzymuje, punkty schodzą
  active --> used: obsługa potwierdza
  active --> expired: mija czas kuponu, punkty wracają
  active --> cancelled: gość oddaje, punkty wracają
  used --> [*]
  expired --> [*]
  cancelled --> [*]
```

- Jak długo kupon czeka, wybiera lokal (`keep`): `short` = `COUPON.minutes` minut, `today` = do zamknięcia tego dnia, `week` = `COUPON.weekDays` dni. Nigdy dłużej niż sama oferta. Pasek czasu na ekranie liczy się od `createdAt` do `expiresAt`, nie z `COUPON.minutes`.
- Dla kogo jest oferta (`audience`): za punkty, za każde stuknięcie, za pierwszą wizytę, od trzeciej wizyty (`visits`), dla grupy. Kto nie spełnia warunku, dostaje `not_allowed: audience`, a w `my.why` stoi `first_only` albo `visits` razem z liczbą jego wizyt. Oferta bez tego pola działa jak dawniej.
- Kupon dla grupy: przy `biz.redeem.confirm` obsługa podaje `crewHere`, ile osób stoi przed nią. Kto nie przyszedł, nie jest zapisywany.
- Jeden krótki aktywny kupon na osobę, dłuższe czekają obok po jednym z oferty, razem 5 na dobę. Ta sama oferta odebrana drugi raz pokazuje ten sam, jeszcze ważny kupon.
- Wstrzymanie oferty nie rusza kuponów już wydanych. `BizOffer.out` mówi, ile ich jest i do kiedy. Kupon pamięta warunki z chwili wydania.
- Oferta za 0 punktów wymaga stuknięcia w tym lokalu w ostatnich 20 godzinach.
- Do pięciu na dobę liczy się każdy odebrany kupon. Do limitu oferty na osobę tylko aktywny i wykorzystany.
- Gdy obsługa zobaczy TAK, kupon żyje jeszcze co najmniej 60 sekund (raz na kupon). Dzięki temu nie zgaśnie w trakcie przytrzymania.
- Kupon wygasa sam, także gdy nikt nie patrzy. Kto zapyta o punkty po czasie, zobaczy już zwrot. Sztuka też wraca do puli.
- Dwie osoby z obsługi potwierdzają naraz: jedna dostaje TAK, druga NIE („już wykorzystany”). Ta sama osoba, której zginęła odpowiedź, po ponowieniu dalej widzi TAK.
- Punkty nie schodzą poniżej zera, nawet przy dwóch telefonach naraz.
- Obsługa widzi tylko imię gościa i która to jego wizyta w tym lokalu.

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
  declined --> confirmed: pomyłka, do 10 minut
```

- **Czy jest miejsce:** od liczby miejsc odejmujemy wszystkich gości z rezerwacji `pending`, `confirmed` i `arrived`, które nachodzą na ten czas (początek + czas pobytu). `few` = po tej rezerwacji zostaną najwyżej 4 miejsca.
- Dwie osoby biorą ostatni stolik: jedna go dostaje, druga widzi „pełne”. Baza ustawia je w kolejce: blokada na **cały lokal**, nie na dzień, bo rezerwacja z 23:30 i z 00:30 mają różne daty, a siedzą razem.
- Własna rezerwacja w tym samym lokalu, która nachodzi na nową: `conflict: already_open`. Ekran pokazuje tamtą.
- Odmowa przez pomyłkę: przez 10 minut lokal może ją jeszcze przyjąć, jeśli jest miejsce i nie minął początek.
- Wpis ręczny nie sprawdza godzin otwarcia. Tylko liczbę miejsc, i to też można pominąć.
- Przypomnienia nie ma, gdy rezerwacja powstała mniej niż 3 godziny przed początkiem.
- Bez odpowiedzi prośba wygasa po 24 godzinach, a najpóźniej o godzinie rezerwacji.
- `arrived` można zaznaczyć od 60 minut przed początkiem, `no_show` od początku. Poprawka do 12:00 następnego dnia.
- Rezerwacja na 00:30 po piątkowej nocy ma datę sobotnią.
- „Dziś” w firmie zaczyna się o 5:00, nie o północy. Kto zamyka o pierwszej w nocy, zamyka wczorajszy wieczór, a nie dzisiejszy. Tak samo liczą dzień ekran „Dziś” i wyniki.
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
- „To mój lokal” (`biz.venues.claim`) nie daje żadnych praw przed zgodą admina. Zgoda dla jednej osoby zamyka pozostałe prośby o ten lokal.
- Kod QR lokal ma od pierwszego dnia. Do sprawdzenia lokalu gość nie może go użyć, a zespół może go wypróbować.
- Odrzucone odwołanie wysyła `biz_venue_suspended`, odrzucone „to mój lokal” `biz_venue_rejected`.
- Lokal usunięty znika z miasta, ale jego nazwa zostaje w historii gości. Punkty z aktywnych kuponów wracają.
- Próba PRO rusza dopiero po sprawdzeniu lokalu, żeby czekanie nie zjadało dni. Większy plan budzi to, co wstrzymał mniejszy.

## Lokal z listy

Prawdziwe miejsce, którego nie ma jeszcze w TAPI. Dane są z tego, co samo o sobie podaje. Poznasz je po `listed` w każdej wizytówce, a szczegóły ma `VenueDetail.listing`: skąd (`sources`) i kiedy (`checkedOn`) to sprawdzono, pełna nazwa, drugi telefon, sezon, dopisek do menu i rezerwacji, `approx`, gdy pinezka stoi mniej więcej.

- **Działa jak każdy lokal:** miasto, mapa, W pobliżu, szukanie, karta, menu, galeria, trasa, telefon, strona, zapisanie, obserwowanie, plan dnia i wysłanie znajomemu.
- **Nie ma tego, czego sam nie obiecał:** punktów, nagród, stuknięcia, rezerwacji w TAPI, relacji i ocen. Ekran ma o tym nie mówić, po prostu nie ma tam takich guzików.
- **Godziny, których lokal nie podaje:** pusty tydzień i `hoursNote` („Zapytaj w lokalu”). Nigdy „zamknięte”.
- **Święta:** lokal z listy podał zwykły tydzień, a nie to, co wisi na drzwiach w święto. W dzień wolny od pracy (Polska albo Włochy, według strefy lokalu, z Wielkanocą liczoną co roku) `open.why` to `holiday`, a dzień wcześniej po zamknięciu `eve`: „Święto, zadzwoń”, bez godzin. Dzień, o którym lokal sam coś powiedział, ma swój wyjątek. Lokal, który i tak jest wtedy nieczynny, mówi zwykłe „zamknięte”. Tak samo liczą pokaz (`src/view/api/holiday.ts`) i baza (migracja 0051), pilnuje tego `tests/backend/godziny-zgodnosc.test.mjs`.
- **Godziny zależne od miesiąca:** `seasons` w pliku, lista `{ from: '03-01', to: '04-30', week }`. Liczy się pierwsza, która pasuje do dnia, a gdy nie pasuje żadna, zwykły `week`. `from` większe niż `to` przechodzi przez Nowy Rok. Pusty dzień to „zamknięte”, `null` (cały tydzień albo jeden dzień) to „tego nikt nam nie powiedział”, czyli `no_hours`. Gość nie dostaje zakresów, tylko `week` na najbliższe siedem dni.
- **Zdjęcia** mają `source`: `place` to prawdziwe zdjęcie tego miejsca na wolnej licencji (autor, licencja, strona), `mood` „zdjęcie poglądowe”, `render` grafika od lokalu. Główne jest w pliku aplikacji, reszta (`ref` od `foto/`) dociąga się z adresu w `src/view/config/foto.ts`; co można teraz pokazać, mówi `useReach()` z `kit`. Zdjęć ze stron lokali i z Google nie kopiujemy, opinii też nie. Prośba o zgodę: `docs/ZGODY-NA-ZDJECIA.md`.
- **Alkohol:** `alcohol: true` (sklep z winem) znaczy: jest na liście, na mapie i w szukaniu, ale nie wybieramy go nikomu. Nie ma go w polecanych, w „Zaskocz mnie”, w „obok” i w planie, chyba że ktoś doda go sam.
- **Cztery drzwi na karcie:** „To mój lokal” (`biz.venues.claim`), „Zaproś ten lokal” (`profile.wish`, `kind: 'venue'`), „Popraw dane” (`reports.create`, `wrong_info`) i „Usuń ten lokal” (`reports.create`, `take_down`). Zgoda admina na „To mój lokal” zdejmuje `listing`: od tej chwili to zwykły lokal, a cofnięcie zgody go przywraca.
- **Panel:** „Lokalu nie ma jeszcze w TAPI” w nowym lokalu (strona, telefon, data) albo „Z pliku”. Plik to lista `ListedInput`, taka jak `src/view/assets/lokale/skoczow.json`. `key` to adres lokalu: ten sam `key` drugi raz zmienia całą wizytówkę i menu, a zdjęcia i logo tylko wtedy, gdy plik je ma. Lokal, który ma już zespół, nie da się nadpisać (`duplicate_venue`).
- **Zdjęcia w pliku:** `photos`, `dishPhotos` i `logo` z adresem na naszej stronie (`ref` od `foto/`), wymiarami i barwą. Panel nic nie pobiera i nie przyjmie adresu z cudzej strony. Zdjęcie poglądowe musi mieć autora i stronę, prawdziwe zdjęcie miejsca także licencję i podpis; inaczej jest błąd przy `photos`. Podpis „zdjęcie poglądowe” zdjęcie `mood` dostaje zawsze, cokolwiek mówi plik.
- `town` w pliku jest dla lokali z brzegu miasta, którym bliżej do środka sąsiedniej wsi. Bez niego decyduje pinezka.
- Aplikacja otwiera tylko https. Strona bez https może być źródłem (sam napis), nie może być guzikiem „Strona”.
- Nowe miasto do pokazu: `python3 tools/lokale.py <folder z danymi> <miasto>`. Zdjęcia: `photos[]` (galeria) i `dishPhotos[]` (same dania), danie wskazuje swoje przez `photo`. Goście okolicznych miejscowości bez własnych lokali dostają je same, z najbliższego miasta.
- **Miasta, które już mają swoje lokale:** Skoczów (8), Cieszyn (6), Pszczyna (6), Kraków (9), Santa Teresa Gallura (10). Ich numery stoją w `WITH_PLACES` (`src/view/api/towns/names.ts`): wybór miejscowości pokazuje je od razu jako kafle, a przy pisaniu stoją przed innymi. Nowe miasto dopisz tam razem z danymi, test w `towns.test.ts` pilnuje, żeby lista zgadzała się ze `spis.ts`.
- **Główne zdjęcie i wycięta rzecz** lokalu to `LOOK` w `tools/lokale.py`. Rzecz ucięta brzegiem zdjęcia nie może wychodzić z okna: wtedy zostaje samo zdjęcie, bez wycinanki.
- **Dni inne niż zwykle** (przerwa konserwatorska, sylwester) to `DAYS` w `tools/lokale.py`, w aplikacji `exceptions`. Kilka takich samych dni pod rząd karta pisze jednym wierszem, a w godzinach pokazuje siedem najbliższych dni takimi, jakie będą. Lokal z listy, o którym nie wiemy, jak pracuje w święto, mówi wtedy „Dziś godziny mogą być inne. Zadzwoń, zanim ruszysz.” (`src/view/guest/lokal/holiday.ts`).
- **„Menu” jest dla tych, którzy gotują.** Muzeum, kino i wieża mają „Bilety”, sklep „W sklepie” (`menuWord` w `guest/lokal/parts.tsx`).
- **Do odświeżenia:** Wieża Piastowska, skansen, zamek w Pszczynie i Torre di Longonsardo zmieniają godziny same (`seasons`, w narzędziu `season.ranges` z danych miasta albo `SEASONS`). Wpisu nie mają: jesień i wtorki w lipcu i sierpniu na zamku oraz wiosna i jesień na Torre di Longonsardo, bo źródła milczą albo się różnią; wtedy karta mówi „zapytaj w lokalu”. Święta skansenu i przerwa zamku (`DAYS`) są wpisane do końca 2027 i do 18 stycznia 2027, potem trzeba je dopisać. Wszystkie dane są z 31 grudnia 2026.
- Test palcem przez każdy z tych lokali: `node --test tests/e2e/miasta.spec.mjs` (telefon, strona, trasa, zapis, zaproszenie, galeria, menu z cenami, Google, szukanie po nazwie i po daniu).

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
- Kody stojaków powstają przy `accepted`, bo trzeba je wydrukować i wgrać do chipów przed wysłaniem. Admin widzi je w zamówieniu. Działają od `shipped`. Nowy stojak nie wyłącza starego kodu.
- Jedno otwarte zamówienie każdego rodzaju: jedno na stojak, jedno na naklejki. Cenę liczy baza.
- Naklejki zamawia się po `STICKER_ORDER.step`, a do stojaka dokładamy `STICKER_ORDER.withStand`. Mają własny kod, działają jak stojak.
- Rachunek przed zamówieniem liczy `orderBill()` (`config/orders.ts`), tym samym wzorem co baza. Ekran wysyła `expectGrosze`: gdy pakiet albo cennik zmienił się w międzyczasie, przychodzi `conflict: changed` i trzeba pokazać nową kwotę.
- Zniżka pakietu działa tylko przy opłaconym pakiecie, nie w okresie próbnym.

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
- Termin sprawy: lokal i zmiana danych 48 godzin, zgłoszenie 24 godziny, usunięcie konta 30 dni (`QUEUE_DUE_HOURS`).
- Dwóch adminów naraz: drugi dostaje `conflict: changed`.
- Kto zgłosił bez konta, zostawia e-mail. Aplikacja nie wysyła do niego poczty: admin widzi adres i odpisuje sam.
- Każda decyzja, odsłonięcie danych i korekta punktów trafia do dziennika. Z dziennika nic się nie usuwa.

## Stuknięcie, krok po kroku

Baza sprawdza po kolei i zatrzymuje się na pierwszym „nie”:

1. Kod nieznany albo wyłączony: `not_found`. Po 10 pomyłkach w godzinę: `limit`.
2. To samo stuknięcie w ciągu 2 minut: ten sam wynik z `repeated: true`, bez nowych punktów.
3. Lokal niesprawdzony, zawieszony albo ukryty: `not_allowed: off`. Wyjątek: ktoś z zespołu tego lokalu.
4. Od ostatniego stuknięcia tutaj minęło mniej niż 20 godzin: `too_soon` z godziną następnego.
5. Dziewiąty lokal w 20 godzinach: `limit`.
6. Ponad 60 minut poza godzinami otwarcia: `closed`. Lokalu bez podanych godzin nie sprawdzamy.
7. Gość podał położenie i jest dalej niż 300 m plus dokładność telefonu: `not_allowed: too_far`. Położenia nie zapisujemy.

Punkty: 50 za wizytę, 50 za pierwszą w tym lokalu, a przy pierwszej wizycie w tygodniu seria: 20 w drugim tygodniu z rzędu, 30 w trzecim, od piątego 50. Za opinię nie ma punktów nigdy, ani w TAPI, ani w Google.

**Zespół we własnym lokalu:** stuknięcie działa i zostawia pieczątkę (`test: true`), ale nie daje punktów i nie wchodzi do wyników. Kroków 4–6 wtedy nie sprawdzamy. Inaczej barman zbierałby punkty na każdej zmianie, a „nowi goście” byliby nieprawdą.

**Czego to nie zatrzyma:** kto ma zdjęcie kodu i nie poda położenia, stuknie z domu. Hamują to godziny otwarcia, 20 godzin przerwy i 8 lokali. Na kod, który krąży, jest `biz.stands.replaceCode`.

## Godziny otwarcia

| Zapis | Znaczy |
|---|---|
| piątek 17:00–03:00 | od piątku 17:00 do soboty 03:00 |
| 08:00–08:00 | pełna doba |
| brak zakresów | tego dnia zamknięte |
| brak godzin w całym tygodniu | „godziny nieznane”, nigdy „zamknięte” |

1. Dzień wyjątkowy zastępuje cały zwykły dzień, razem z jego nocą.
2. „Zamknięte dziś” zamyka to, co zaczyna się w dzisiejszym dniu pracy (od 5:00 do 5:00), także gdy już trwa. Potem godziny wracają same.
3. Zakresy, które się stykają, to jedno otwarcie: przy pełnej dobie nie ma godziny zamknięcia.
4. Liczymy w strefie lokalu, też przy zmianie czasu. Godziny, której danej nocy nie ma, nie proponujemy. Gdy wypada dwa razy, liczy się pierwsza.

## Plan dnia

1. Kandydaci: sprawdzone lokale, atrakcje z panelu i wydarzenia, otwarte przez cały pobyt i w budżecie.
2. Ocena: klimat, zainteresowania, z kim idziesz, pora dnia, posiłek o swojej porze, oferta, wydarzenie i opinie na plus, odległość i powtarzanie rodzaju na minus. Wagi są w `PLANNER`.
3. Układamy dzień po dniu od najwcześniejszej godziny, zawsze z najlepszym, co jeszcze pasuje.

**Dni.** `days` od 1 do 60, `from` i `to` to godziny każdego dnia, `firstFrom` i `lastTo` to przyjazd i powrót. Dzień wyjazdu i każdy dzień dłuższy niż 8 godzin rozkładamy od rana do wieczora, z czasem wolnym między przystankami. Krótszy układamy jeden przystanek za drugim. Numer dnia stoi przy przystanku (`day`, 0 = pierwszy), a lista idzie zawsze dniami.

**Kwota.** `budgetGrosze` to pieniądze jednej osoby na cały plan, `null` = bez limitu. Obowiązuje jedna obietnica: **większa kwota nigdy nie daje tańszego planu**, czy to jeden dzień, wyjazd, czy jeden dzień od nowa (`plans.refill`; tam liczy się koszt razem z dniami, które zostają).

- Dla samej kwoty gościa nic nie układamy. Układamy dla stałych stopni (`PLANNER.rungs`, na wyjeździe także stopień razy liczba dni), które się w niej mieszczą, i oddajemy najdroższy z tych planów. Bez limitu = najwyższy stopień. Na wyjeździe dłuższym niż `stepDays` bierzemy co drugi stopień, dwa razy dłuższym co trzeci, bo każdy to cały plan do ułożenia.
- Od `PLANNER.rich` na dzień (300 zł, 100 €) jeden dzień nie może być wart tyle samo co za małą kwotę, jeśli otwarte jest coś droższego, co do niego pasuje: najtańszy przystanek wtedy ustępuje. Jedzenie ustępuje tylko jedzeniu, więc nikt nie dostaje dwóch kolacji. Gdy naprawdę nic takiego nie ma, ekran mówi „Więcej nie trzeba, reszta zostaje w kieszeni.” (`isPlenty` w `guest/plan/days.ts`).
- Ceny, której nie znamy, nie zmyślamy: przystanek ma `costGrosze: null` i nie wchodzi do sumy, ale planista odkłada na niego najniższą cenę z `spendIn`. Przy zerze zostaje tylko to, co jest za darmo.
- Plan odpowiada na kwotę gościa, nie na stopień: w `request` wraca to, o co pytał, a `budget` w `short` i w powodach nie pojawia się, gdy limitu nie ma.

**Gdy miejsc zabraknie**, dzień jest krótszy albo pusty i mówi dlaczego: `days[n].short` to `places` (nie mamy tylu miejsc), `budget` albo `time`. Nie powtarzamy miejsc i nie dopychamy zamkniętymi. Mówi to `generate` i `refill`, `fit` już nie.

**Z kim.** `who` zmienia wybór według `PLANNER.who`: z dziećmi bez barów i klubów i z krótszym spacerem, grupa bez miejsc, które przy włączonej rezerwacji nie wezmą tylu osób. Budżet i każdy koszt są na jedną osobę, za całość.

**Atrakcje bez lokalu** (`type: spot`) nie mają godzin ani cen, których nikt nie sprawdził. `check` mówi, co gość ma sprawdzić u nich (`hours`, `price`), a `link` prowadzi na ich stronę. Taki przystanek planujemy tylko między 10:00 a 16:00 i nigdy w poniedziałek.

**Droga** (`fromPreviousM`, `travelMin`, `by`) jest policzona z odległości, nie z mapy ulic. Zawsze z „ok.”. Między wyjściem a następną godziną może zostać czas wolny: to nie jest droga.

**Prywatność.** Miejsce startu służy tylko do policzenia trasy i nie jest zapisywane, więc link do planu nie zdradza, gdzie mieszkasz. Kto dostał link, nie widzi, z kim idziesz, co lubisz i jaki masz budżet. „Idziemy teraz” liczy telefon: położenie i odhaczone punkty nigdzie nie wychodzą. Wysłanie planu do rozmowy włącza jego link.

Zawsze prawda: żadne miejsce dwa razy w całym planie, najwyżej dwa z rzędu tego samego rodzaju, najwyżej 8 przystanków dziennie, godziny się nie nakładają, budżet nie jest przekroczony. Pokaz i baza z tych samych danych i z tym samym `seed` układają ten sam plan. Pilnuje tego `npm test -- plan-zgodnosc`: 60 losowych planów z przeróbkami i 200 losowych pytań za 50 i za 5000 zł (`TAPI_ROUNDS` = więcej).

Rachunki dla ekranów są w `src/view/guest/plan`: `days.ts` (zakładki, przenoszenie dni i przystanków, pieniądze), `times.ts` (godziny i czas wolny), `now.ts` („idziemy teraz”), a całość trzyma `useBench`.

## Rozmowa

**Trzy rodzaje, jedna lista.** We dwoje (`pair`), stała grupa (`crew`) i wieczór (`evening`). Wieczór to dotychczasowy pokój: `talkId` = `roomId`. Metody `rooms.*` działają dalej i patrzą na te same dane. Wiadomość nowego rodzaju `rooms.messages` pokazuje jako tekst z `TALK_LINES`.

| | We dwoje | Grupa | Wieczór |
|---|---|---|---|
| Kto zaczyna | znajomy znajomemu | każdy | każdy (`rooms.create`) |
| Ile osób | 2 | do 30 | jak pokój |
| Kto dodaje | nikt | każdy w środku, swoich znajomych albo linkiem | jak grupa, do odsłonięcia zdjęć |
| Kto usuwa osobę | nikt | założyciel | założyciel |
| Nowy widzi | | od chwili wejścia | wszystko |
| Jak długo trwa | bez końca | bez końca | 30 dni po odsłonięciu zdjęć |

Wiadomości we dwoje i w grupie kasujemy po 365 dniach. Ekran mówi o tym w ustawieniach rozmowy.

**We dwoje**

- Dwie osoby mają jedną rozmowę, także gdy obie nacisną „Napisz” w tej samej chwili.
- Pustej rozmowy nie ma na liście. Druga osoba dowiaduje się o niej z pierwszą wiadomością.
- Koniec znajomości: można czytać, nie można pisać (`closed: not_friends`). Ponowna znajomość otwiera tę samą rozmowę.
- Blokada: rozmowa znika u obu osób, `talks.get` odpowiada `not_found`. Zablokowany się nie dowiaduje. Odblokowanie i ponowna znajomość ją przywracają.
- `talks.leave` czyści ją u mnie. Druga osoba zachowuje swoją, a jej następna wiadomość przywraca rozmowę bez starej treści.

**W grupie**

- Osoby, którą blokuję, nie widzę: jej wiadomości, reakcji i słów w cytatach. Ona widzi moje, bo inaczej by się domyśliła. Reszta widzi wszystko.
- Kto wyszedł sam, wraca tylko linkiem. Kogo usunął założyciel, tego może dodać tylko założyciel, w grupie i w wieczorze. Wyjście chwilę przed usunięciem niczego nie zmienia: `removePerson` i `removeMember` działają też na kogoś, kto właśnie wyszedł, i zmieniają kod.
- Założyciel wychodzi: zostaje nim osoba, która jest najdłużej. Wychodzi ostatnia: grupa znika.
- Kto nie jest w środku, dostaje `not_found`, także przy pliku.

**Wiadomość**

- `no` rośnie i nigdy się nie zmienia. Kolejność na ekranie to `no`, nie godzina.
- Ten sam klucz to ta sama wiadomość, także po dniach, gdy telefon wraca z nią bez zasięgu. Powtórkę dostaje tylko ktoś, kto dalej jest w środku, reszta `not_found`.
- Zmiany nazwy, zdjęcia, koloru, przypięcia i głosu na miejsce zostawiają najwyżej tyle linii na minutę od jednej osoby w jednej rozmowie, ile może ona wysłać wiadomości. Dalsze zmiany się robią, tylko bez nowej linii.
- Tekst poprawia autor przez 15 minut, zostaje „edytowana”. Potem `conflict: too_late`.
- Usunięta zostawia ślad bez treści. Plik znika, cytaty też pustoszeją. Admin usuwa po zgłoszeniu (`by: tapi`).
- Reakcja: jedna na osobę, inna ją zastępuje.
- Cytat pokazuje wiadomość taką, jaka jest teraz.
- Wzmianka to imię po „@”, dokładnie jak w tekście, osoby będącej w rozmowie. Baza sprawdza jedno i drugie, resztę pomija bez błędu.
- Nieznany rodzaj wiadomości ekran pokazuje jako neutralną linię, nigdy jako błąd.

**Rodzaje, które mają własne zasady**

| | |
|---|---|
| Ankieta | 2–8 odpowiedzi. Głosy są jawne. Zamyka autor albo założyciel, na stałe. |
| „Będę o” | Wysyłamy chwilę, nie liczbę minut, bo wiadomość może czekać na zasięg. Najdalej 180 minut naprzód. „Jestem” jest na stałe. |
| „Jestem tu” | Lokal: moje prawdziwe stuknięcie tam w ostatnich 180 minutach, inaczej `not_allowed: needs_tap`. Punkt: osoba wskazuje go sama. Po 24 godzinach baza kasuje punkt, wiadomość zostaje. Aplikacja nigdy nie śledzi. |
| Naklejka z lokalu | Po prawdziwym stuknięciu w miejscu, które jest publiczne. Lokal z alkoholem w nazwie nie ma naklejki. |
| Losowanie | 2–12 miejsc albo osób z rozmowy. Losuje baza (`gen_random_bytes`), raz, w chwili zapisu. Powtórzenie tego samego klucza oddaje ten sam wynik. |
| Głosówka | Do 60 sekund i 1,5 MB, m4a albo webm. Kształt fali liczy telefon. |

**`talks.sync`.** Jedyne pytanie, które powtarza otwarta rozmowa. Zamknięta nie pyta o nic.

1. Każda zmiana w rozmowie (wiadomość, reakcja, głos, edycja, usunięcie, nazwa, ludzie) dostaje następny numer w tej rozmowie. `cursor` to ostatni numer, dla telefonu nieprzejrzysty.
2. Odpowiedź niesie całe wiadomości zmienione po `since`, także te, które cytują zmienioną. Bez zmian: puste listy i ten sam kursor. To zapytanie ma być tanie, bo idzie co 2 sekundy.
3. `fresh: true` znaczy „wyrzuć, co masz”: bez `since`, przy ponad 100 zmianach, po blokadzie i odblokowaniu, po powrocie do rozmowy, a także gdy silnik nie zna kursora (pokaz po „Zacznij od nowa”).
4. Numer bierzemy pod blokadą rozmowy. Inaczej wolniejsza transakcja zapisałaby niższy numer po wyższym i telefon by jej nie zobaczył.
5. `readTo` tylko rośnie. Zapis następuje, gdy naprawdę wzrósł. Czyści też wpis w skrzynce, także ten z „Jestem” do dawno przeczytanej wiadomości.
6. `doing` żyje 6 sekund. Pytanie bez `doing` kasuje je od razu. Wysłana wiadomość też. Kto nie może pisać, tego `doing` nikt nie widzi.
7. Wyłączone potwierdzenia działają w obie strony: nikt nie widzi mojego „dokąd”, a ja dostaję pustą listę `reads`.

Supabase Realtime może kiedyś przysyłać samo „coś się zmieniło” (bez treści), a telefon zapyta wtedy od razu. To dodatek. Rozmowa ma działać bez niego.

**Powiadomienia.** Jedna rozmowa = jeden wpis w skrzynce i jedno powiadomienie na ekranie blokady, które podmienia treść.

- Dźwięk jest raz, do chwili zajrzenia do rozmowy. Kolejne wiadomości podmieniają tekst po cichu.
- Wyciszona rozmowa nie wysyła nic. Wspomnienie przebija wyciszenie tylko z włączonym `mentionsRing`. Odpowiedź na moją wiadomość liczy się jak wspomnienie.
- Godziny ciszy (domyślnie 23:00–8:00): przychodzi bez dźwięku, także wspomnienie.
- Reakcje, głosy i przesunięcie „Będę o” nie wysyłają nic. „Jestem” wysyła, ale nie do osób, które weszły po tej wiadomości.
- Edycja poprawia też wpis w skrzynce, nawet przeczytany, i nie dzwoni.
- „Dodaje Cię do grupy” z jednej rozmowy przychodzi najwyżej 3 razy na dobę, choćby ktoś dodawał i usuwał w kółko.
- Kto ma rozmowę otwartą (`talks.sync` w ostatnich 10 sekundach), nie dostaje powiadomienia. Wystarczy zapisywać to raz na 5 sekund, nie przy każdym pytaniu.

**Karty.** Wydarzenie, oferta i moja rezerwacja (`event`, `offer`, `booking` w `talks.send`) to karty, nie kopie: mówią, co jest prawdą teraz. Odwołane wydarzenie, wyprzedana oferta i nieaktualny stolik zmieniają się w rozmowie same, najpóźniej po minucie. Rezerwację wysyła tylko jej właściciel. Druga osoba widzi lokal, dzień, godzinę i liczbę osób. Notatki, telefonu i nazwiska nie widzi.

**Podaj dalej** (`talks.forward`): do `TALK.forwardTo` rozmów naraz, bez autora, z napisem „podane dalej”. Można podać tekst, lokal, plan, wydarzenie, ofertę i zwykłą naklejkę, a zdjęcie i głosówkę tylko swoje. Ankiety, losowania, „Jestem tu” i rezerwacji podać się nie da. `canForward(message)` mówi to ekranowi, zanim ktoś naciśnie.

**Szukanie** patrzy tylko w jedną rozmowę i tylko w to, co i tak widzę. Bez ogonków, od `TALK.searchMin` liter. Usunięte wiadomości nie wracają.

**Przełączniki.** `friends` wyłącza rozmowy we dwoje, `rooms` grupy i wieczory, `room_photos` nowe zdjęcia i głosówki. Odpowiedź: `not_allowed: off`.

## Relacje znajomych

**Co to jest** (`moments.*`). Zdjęcie albo kilka słów na kolorze, z lokalem albo bez. Żyje `MOMENT.hours` godziny. Najwyżej `MOMENT.perDay` na dobę, usunięte też się liczą. W kodzie nazywa się `Moment`, bo `Story` to relacja lokalu. Ekran nigdy ich nie miesza: `Circle.of` mówi, czyje jest kółko.

- **Kto widzi:** tylko znajomi autora, którzy nie są ukryci ani zablokowani. Każdy inny dostaje `not_found`, tak samo jak przy relacji, której nie ma. Ta jedna zasada (`private.sees_moment`) pilnuje list, pliku ze zdjęciem, cytatu w rozmowie i zgłoszeń.
- **Ukrycie** jest dwojakie: jedna relacja przed wybranymi (`hideFrom`) albo wszystkie moje przed osobą (`setHidden`). Działa od razu. Ukryta osoba nigdy się o tym nie dowiaduje, więc ekran też jej tego nie podpowiada.
- **Kto widział** (`seenBy`) wie tylko autor. Lista żyje tak długo jak relacja.
- **Lokal** pokazuje ją znajomym na swojej karcie (`moments.at`). Lokal o niej nie wie, w liczbach firmy jej nie ma.
- **Odpowiedź** to wiadomość rodzaju `moment` w rozmowie dwojga. Pierwsza reakcja pisze wiadomość, następna ją zmienia, `null` zabiera. Gdy relacja się skończy, zniknie albo zostanie ukryta, w rozmowie zostają same słowa (`gone: true`), najpóźniej po minucie.
- **Zgłoszona** zostaje po dobie tylko dla admina, do decyzji. Znajomi już jej nie widzą.

## Kapsuła czasu

**Co to jest** (`capsules.*`). Zdjęcia, głosówki i słowa, zamknięte do dnia albo do powrotu w to samo miejsce. Sam, we dwoje ze znajomym albo z grupą. Z grupą wchodzą ci, którzy są w niej w chwili założenia.

| Stan | Znaczy |
|---|---|
| `filling` | Każdy w środku dokłada swoje. Zamyka się sama po `CAPSULE.fillDays` dniach, a zawsze przed swoim dniem. Pusta wtedy znika. |
| `sealed` | Zamknięta. Nikt nie zagląda i nic nie zmienia. |
| `ready` | Mogę ją otworzyć: przyszedł jej dzień albo stuknięto w jej lokalu, tyle że później niż w dniu zamknięcia. |
| `opened` | Otwarta na dobre, dla wszystkich w środku. |

- **Przed otwarciem serwer nie oddaje treści nikomu, także temu, kto ją włożył.** `things` to `null`, a plik się nie otwiera. Odpowiedź na „włóż” nie mówi ani co, ani ile. `added` mówi tylko, że ktoś się dorzucił. Admin też jej nie zobaczy, a zgłosić można dopiero otwartą rzecz.
- **Wyjąć** można wszystko swoje naraz, dopóki jest zbierana. Po jednej się nie da: nikt ich nie widzi.
- **Dzień otwarcia:** od jutra do `CAPSULE.years` lat. Przy „gdy wrócimy” otwiera się sama po tylu latach. Kto wróci, ten ma `ready`; reszta czeka, aż ktoś otworzy. Gdy lokal zniknie z TAPI, nikt na powrót nie czeka.
- **Za wcześnie:** `too_soon`, a przy powrocie `not_allowed: needs_tap`.
- **Powiadomienia:** `capsule_started` dla osób, które ktoś do niej zaprosił, `capsule_ready` raz na osobę (rano o `CAPSULE.ringAt` albo zaraz po powrocie) i `capsule_opened` dla reszty, gdy ktoś otworzy.
- **Wyjście** zabiera wszystko, co moje. Wyjście z grupy, usunięcie z niej i usunięcie konta robią to samo. Opiekunem zostaje następna osoba, a ostatnia zabiera kapsułę ze sobą.
- **Blokada** we dwoje działa jak przy rozmowie: kapsuła znika obojgu, a po odblokowaniu wraca. Dwoje, którzy nie są już znajomymi, zachowują to, co jest w środku, ale nic nie dokładają (`not_allowed: state`).
- **Paczka z danymi** przed otwarciem mówi, co to za rzecz i kiedy włożona, bez treści.

## Grupy

**Co to jest** (`groups.*`). To stała grupa, którą prowadzący pokazał miejscowości: temat, opis, miejscowość. Rozmowa, ludzie i kod zostają te same (`talks.*`), więc jej `id` to `talkId`.

- **Miejscowość widzi** nazwę, znak, opis i liczbę osób. Kto w niej jest i co pisze, widać dopiero w środku. Zamkniętej grupy nie ma na liście, a prośba o nią to `not_found`.
- **Otwiera** tylko prowadzący, z kontem starszym niż `GROUP.accountDays` dni (`too_soon`), najwyżej `GROUP.perPerson` naraz.
- **Prośba** czeka `GROUP.askDays` dni, najwyżej `GROUP.asks` naraz. Prowadzący widzi pierwsze imię, zdjęcie, nick i słowa. Może tę osobę zablokować albo zgłosić, choć się nie znają.
- **Odmowa jest cicha:** proszący dalej widzi `asked`, także po cofnięciu i wysłaniu znowu. Drugi dzwonek nie idzie.
- **Miejsca:** `TALK.crewMembers`. Dwie zgody na ostatnie miejsce to jedna osoba w środku i jedno `full`.
- **Wyproszony i zablokowany** nie widzi jej na liście. Gdy prowadzący wychodzi, prośby przejmuje następny.
- **Zdjęta przez admina** znika z listy i nie da się jej otworzyć znowu (`not_allowed: blocked`). Grupa w środku zostaje.

## Strona znajomego i znajomi na mapie

- `friends.page` to wszystko o jednej osobie w jednym pytaniu. Obcy i zablokowany to `not_found`. Moja własna strona wygląda tak, jak widzą ją znajomi. `null` przy liczbie miejsc, rankingu i ostatniej wizycie znaczy: ta osoba tego nie pokazuje. Ekran nic wtedy nie dopisuje.
- **Na mapie jest tylko ten, kto sam napisał „Jestem tu” w lokalu, w którym stuknął**, w rozmowie, którą widzę. Najwyżej `TALK.hereShownHours` godziny. Kto wskazał punkt na ulicy, jest tylko w rozmowie. Jedna pinezka to jeden lokal ze wszystkimi, którzy tam są.
- „Już mnie tu nie ma” (`friends.endHere`) zdejmuje mnie z mapy i ze strony od razu.

**Przełączniki.** `stories` wyłącza relacje znajomych razem z relacjami lokali, `friends` strony, mapę oraz nowe kapsuły i wkładanie do nich, `rooms` grupy, `room_photos` nowe zdjęcia i głosówki w kapsułach. Kapsuły, które już są, otwierają się zawsze.

## Miejscowość, waluta, język

**Miejscowość to pole zapytania.** Wszystko, co przyjmuje `town`, odpowiada tylko o niej: `venues.list`, `venues.pins`, `venues.cards`, `venues.surprise`, `events.list`, `stories.list`, `coupons.list`, `search.suggest`, `map.stats`, `tap.fog`, `friends.ranking`, `friends.map`, `groups.list`, `towns.get` i plan (`PlanRequest.town`). Bez `town` odpowiedź jest o wszystkim, co mamy: tak pyta panel admina, nigdy ekran gościa. Nieznana miejscowość to `invalid: { town: 'unknown' }`.

- **Ekran bierze ją z jednego miejsca:** `const { town, set, find, recent } = useTown()`, a w zapytaniu `town: town.id`. Wybór jest jeden dla całej aplikacji i zostaje na telefonie. Konto zna samą nazwę miejscowości, nigdy położenia telefonu.
- **Lista i szukanie są w telefonie:** `useTownSearch(wpisane)`. Miejscowości Polski i Włoch z GeoNames (CC BY 4.0, podpis `TOWNS_CREDIT` stoi przy liście), z ogonkami i bez, w trzech językach: „Rzym”, „Rome”, „Roma”.
- **„Użyj mojej lokalizacji”:** `find()` oddaje `ok`, `denied`, `disabled`, `failed` albo `abroad` (dalej niż `TOWN.reachKm` km od naszych miejscowości). Najbliższą liczy telefon, nikogo nie pyta.
- **Do której miejscowości należy lokal**, mówi jego pinezka, nie człowiek. Duże miasto sięga dalej, ale w środku Wieliczki jest Wieliczka. Ta sama zasada jest w bazie (`private.town_at`).
- **Pusto:** `towns.get` oddaje `venues: 0` i `nearest`, najbliższe lokale z odległością od środka miejscowości. „Daj znać, gdy tu będziemy” to `profile.wish` z `kind: 'city'` i `town`. Wiadomość `town_open` przychodzi raz, z pierwszym lokalem.
- **Waluta idzie za lokalem, nie za językiem.** `VenueRef.currency`, przy wydarzeniach i planach ich własne `currency`. Na ekranie zawsze `f.money(cena, { currency })`: bez `currency` wychodzą złotówki. Tylko plany PRO i VIP oraz stojaki są zawsze w złotówkach.
- **Zegar też:** godziny lokalu liczą się w `timezone` lokalu, „dziś” bez lokalu w strefie miejscowości.
- **Język:** wybrany ręcznie, potem język telefonu (pl, en, it), potem kraju miejscowości, potem angielski. `useTownLocale()` podaje język do zaproponowania jednym guzikiem albo `null`. Aplikacja sama zmienia język tylko wtedy, gdy telefon nie mówi żadnym z naszych.

**Logo lokalu** (`VenueRef.logo`) to kwadrat, najwyżej `LOGO.px` pikseli i `LOGO.maxBytes` bajtów. Telefon przygotowuje je sam: szeroki napis na jednym kolorze dostaje brzegi w tym kolorze, znak bez tła zostaje bez tła, zdjęcie jest przycięte do środka. Baza sprawdza, że to kwadrat i że wysłał go właściciel. `null` znaczy: narysuj pierwszą literę (`ZnakLokalu` robi to sam). Stary plik znika przy podmianie.

**Pokaz.** Kraków jest od razu. Miejsca innych miejscowości leżą w paczkach (`src/view/api/demo/seed/packs.ts`) i wczytuje je dopiero pytanie o taką miejscowość albo link do jednego z tych miejsc. Nowa miejscowość w pokazie = plik z wierszami, na wzór `bologna.ts`, i jeden wpis w `PACKS`: dla kogo jest (`covers`), co do niej prowadzi (`names`), skąd ją wczytać (`read`).

## Miasto: obserwowanie, polecanie, „obok”, „blisko”

**Obserwuję** (`follows`) to nie to samo co **zapisane** (`saves`). Zapisane to moja lista na później. Obserwowane mówi mi, co nowego. Dzwonek jest osobno przy każdym lokalu: bez niego nowości widać tylko na liście.

- Nowina to nowa oferta, relacja albo wydarzenie dodane **po** włączeniu dzwonka. Czeka `FOLLOW.settleMinutes` minut na poprawki lokalu, a po `FOLLOW.newsHours` godzinach nie jest już nowiną.
- Jeden lokal odzywa się najwyżej raz na `FOLLOW.perVenueHours` godziny, wszystkie razem `FOLLOW.perDay` razy na dobę. Bez dźwięku, nigdy w ciszy nocnej.
- **Nowe miejsca i wydarzenia z tego, co lubię** (`discover` w `inbox.setPrefs`) są na start wyłączone. Włączenie jest zgodą i zostaje zapisane. Najwyżej `DISCOVER.perDay` dziennie i `DISCOVER.perWeek` w tygodniu, najpierw miejsce, potem wydarzenie.

**Polecanie między lokalami.** Lokal wybiera najwyżej `RECOMMEND.max` innych i sam układa kolejność. Nikt za to nie płaci i nie da się tego kupić. Polecony dowiaduje się raz, może odwzajemnić albo poprosić, żeby go tam nie pokazywać. Zakaz działa też wtedy, gdy ktoś poleci go drugi raz.

`venues.nearby` zawsze mówi, skąd wziął lokal: `recommends` („Poleca Kawka”), `mutual` („Polecają się”), `near` (tylko blisko). Tych z `near` nie podpisujemy słowem „poleca”. Odległość `fromM` liczy się od lokalu na ekranie, nie od gościa.

**Cechy** (`traits`: kawa speciality, naturalne wina, koktajle…) lokal wybiera z zamkniętej listy `TRAITS`, najwyżej `TRAIT.max`. **Popularne** znaczy różne osoby z ostatnich `POPULAR.days` dni i dopiero od `POPULAR.minGuests` osób. Poniżej progu lokal nie ma tego znaku, a `map.stats` nie podaje liczby gości (`null`). Wizyty próbne zespołu się nie liczą.

**„Idę”.** `saves.set` z `going: true` zapisuje wydarzenie i mówi o tym znajomym. `EventCard.goingCount` widzi każdy, `friendsGoing` (najwyżej trzy osoby) tylko ich znajomi, nigdy ktoś zablokowany. `saved: false` cofa jedno i drugie, odwołane albo skończone odpowiada `expired`.

**Dziś dla Ciebie.** `today.cards` układa dzień tą samą regułą w pokazie (`demo/rules/today.ts`) i w bazie (`0085`): znajomi, wolny stolik dla dwojga, wydarzenie z najbliższych dni (dzisiejsze stoją na górze ekranu), nowe miejsce, dobry adres, a gdy czegoś brakuje, coś z moich zainteresowań. Każdy lokal najwyżej raz, alkoholu nie podsuwamy. Losuje data i identyfikator (`lotOf` i `private.lot` dają tę samą liczbę), więc jutro jest inaczej, a nikt nie kupi miejsca. Czego dziś nie ma, to nie ma karty. Spokojna miejscowość dostaje w zamian dobre adresy, każdy innego rodzaju, aż uzbierają się trzy karty.

**Przypomnienie o wydarzeniu** jest włączone przy zapisaniu, `saves.set` z `remind: false` je wyłącza. Odpowiedź mówi, kiedy przyjdzie (`remindAt`), albo `null`, gdy już za późno. Przesunięte wydarzenie przypomina się jeszcze raz, odwołane nie przypomina się wcale.

**Blisko** (`useNearAlert`, `useNearWatch`) działa, gdy aplikacja jest otwarta, i ekran ma to powiedzieć. Telefon co `NEARBY.everyMin` minuty porównuje swoje miejsce z pinezkami. Mówi o lokalu otwartym, nie dalej niż `NEARBY.radiusM` metrów, raz na `NEARBY.againHours` godziny. Lista ma najwyżej `NEARBY.max` lokali, bo tyle miejsc naraz pilnuje iPhone. Działanie w tle wymaga zbudowanej aplikacji i zgody „zawsze” na położenie: geofencing z `expo-location` i `expo-task-manager`, te same liczby, ta sama lista w telefonie. W Expo Go tego nie ma.

## Firma: liczby, raport, pomoc

Wszystko, co ekrany liczą z odpowiedzi, stoi w `src/view/biz/silnik/`. Liczy się raz i tak samo w panelu, w pliku i w raporcie.

- **Zmiana** (`changeOf`) jest zawsze wobec takiego samego okresu wcześniej. Gdy wcześniej było zero, piszemy „nowe”, nie „+∞%”. Przy średniej i udziałach mówimy o ile, nie o ile procent.
- **Wyświetlenia wizytówki** (`views`) to jedno otwarcie dziennie z jednego telefonu. Baza trzyma tylko liczbę na dzień. Zespół się nie liczy.
- **Szacunek** (`estimate`) = średni rachunek wpisany przez właściciela × odebrane kupony. Zawsze z podpisem „Twoje założenie”. Bez wpisanego rachunku nie ma szacunku.
- **Znaczek lokalu** (`rank`) jest z prawdziwych stuknięć, nie daje lepszego miejsca ani zniżki.
- **Plik CSV** (`resultsCsv`) i **raport miesiąca** (`reportOf` + `reportImage`) powstają na telefonie. Powiadomienie `biz_month_report` przychodzi pierwszego dnia miesiąca o 10:00, w pakietach z wynikami co najmniej za 31 dni.
- **Stuknięcia na bieżąco** (`BizNotifyPrefs.taps`) są na start wyłączone i przychodzą zbiorczo, najwyżej co `LIMITS.tapsDigestMin` minut. Na otwartym ekranie „Dziś” nowość wykrywa `newsOf`.
- **Przewodnik i pomoc** (`tourOf`, `helpOf`): czy ktoś je już widział, pamięta telefon, nie konto.

**Warianty dań.** Pozycja menu ma jedną cenę i nie ma pola na rozmiar. Mała i duża, 300 i 500 ml, bilet normalny i ulgowy to osobne pozycje obok siebie, z rozmiarem na końcu nazwy po przecinku („Kofola z kranu, 300 ml”, „Kofola z kranu, 500 ml”), każda z własną ceną, przeceną i „dziś nie ma”. Cena muzeum w planie to pierwsza dostępna pozycja z ceną, więc bilet normalny stoi na górze listy.

**Menu z kilku stron.** Każde zdjęcie to osobne `media.upload(…, 'menu_scan')` i `biz.menu.scan`, na raz najwyżej `MENU_SCAN.pages`. PDF idzie w całości, do `MENU_SCAN.pdfPages` stron i `MENU_SCAN.pdfBytes` bajtów. Szkice skleja `joinDrafts`, liczy je `countDraft`, a `languagesOf` mówi, które języki są gotowe. Język, którego nie ma na karcie, zostaje pusty: nic nie tłumaczymy po cichu. Za długi plik to `invalid: photo too_long`, za ciężki `too_big`, nieczytelny `format`.

## Ja i moi ludzie

**Nick** to 3–20 znaków: małe litery, cyfry, kropka i podkreślenie, na początku litera. Nowy najwyżej raz na `HANDLE.changeDays` dni, zrezygnować można zawsze. Porzuconego nicku nikt inny nie dostanie przez `HANDLE.holdDays` dni, żeby nikt nie udawał poprzedniej osoby. Znajduje tylko cały nick. „Nie ma takiej osoby”, „nie chce być znaleziona” i „zablokowała mnie” wyglądają tak samo. Można pytać `FRIENDS.findsPerHour` razy na godzinę.

**Prośba o znajomość.** Dzwoni raz, wygasa po `FRIENDS.askDays` dniach. Odmowa niczego nie mówi: dla proszącej osoby wygląda jak czekanie, także po cofnięciu i wysłaniu znowu. Gdy proszą obie strony, są znajomymi od razu. Kto mnie prosi, tego mogę też zablokować.

**Rok urodzenia** zastępuje „mam 16 lat”. Sam rok rozstrzyga, oprócz jednego: w roku szesnastych urodzin ekran pyta jeszcze „Masz już skończone 16 lat?” (`oldEnough` oddaje `ask`) i wysyła `age16: true`. Kto zaakceptował regulamin wcześniej, podaje rok przy następnej zmianie regulaminu. Roku nie widzi nikt poza tą osobą.

**Listy miejsc** są na koncie, więc są na każdym telefonie. Najwyżej `COLLECTION.perPerson` list po `COLLECTION.venues` miejsc. Po pierwszym zalogowaniu ekran woła `moveCollections` z `src/view/api`: łączy listy o tej samej nazwie i kasuje kopię z telefonu dopiero, gdy serwer ją ma.

**„Jestem tu” i „Idę do ciebie”.** `friends.here` zbiera żywe „Jestem tu” z moich rozmów. Nikt nie widzi tam więcej niż w samej rozmowie. Po `TALK.hereShownHours` godzinach nikt już nie jest „teraz”. Nowe „Jestem tu” kończy poprzednie. „Idę do ciebie” pisze „Będę o…” do naszej rozmowy, tylko gdy ta osoba nadal tam jest (`expired`).

**Urządzenia.** Lista mówi, jaki to rodzaj telefonu i kiedy ostatnio był używany, co do godziny. Bez adresu, miasta i modelu. Wylogowane urządzenie przy najbliższym pytaniu nie dostaje już nic i nie dostaje powiadomień. Zdjęcie, które miało już otwarte, zobaczy do wygaśnięcia adresu, najwyżej godzinę.

**Adres e-mail.** `changeEmail(nowy)`, potem `confirmEmail(nowy, kod)`. Kod idzie na nowy adres, na stary list, że adres się zmienił. Do wpisania kodu nic się nie zmienia.

**Google i Apple.** Obok kodu z e-maila, nie zamiast niego. Ekrany biorą z `src/view/api` dwa haki: `useProviders(język)` przy wchodzeniu (`providers`, `start`, `cancel`, `busy`, `trouble`, `sample`) i `useWays(język)` w ustawieniach konta. Rysują dokładnie to, co jest w `providers`: pusta lista znaczy zero guzików. Po `start` dalej tak samo jak po kodzie (`me.termsAccepted`), a `suggestedName()` podpowiada samo imię do pierwszego pola. `trouble` ma nazwy na zdania (`offline`, `taken`, `unconfirmed`, `late`, `limit`, `blocked`, `off`, `last`, `failed`); zamknięcie okna to `null` i cisza. `sample: true` (pokaz) każe napisać, że to przykładowe konta. Zasady w `trip.ts`, włączanie w `config/login.ts`, kroki właściciela w `docs/LOGOWANIE.md`.

**Trzydzieści dni na zmianę zdania.** `account.delete` z `when: 'later'`: nikt mnie nie widzi i nic do mnie nie przychodzi, przyszłe rezerwacje są odwołane. `session.me.deletion.dueAt` mówi, kiedy koniec. `account.keep` przywraca wszystko oprócz rezerwacji. Bez `when` konto znika od razu, jak dotąd.

**Nowości w TAPI** (`news` w `inbox.setPrefs`) są na start wyłączone, włączenie jest zgodą. Admin wysyła je przez `admin.broadcast.send` z `topic: 'news'`, najwyżej raz na `LIMITS.newsEveryDays` dni.

**Kto przyszedł z mojego linku** (`friends.invited`): imię, od kiedy i czy był już w jakimś miejscu. Gdzie i kiedy, nie mówimy. Punktów za to na razie nie ma.

## Gdy coś się nie uda

Metoda oddaje pełny wynik albo jeden z tych błędów. Nie ma „prawie się udało”.

| Kod | Kiedy | Co wie ekran |
|---|---|---|
| `not_signed_in` | trzeba konta | otwiera logowanie i powtarza |
| `not_allowed` | nie wolno | dlaczego: regulamin, blokada, rola, za daleko, brak stuknięcia, własny lokal, plan, wyłączone, stan |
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

Zwracamy tak tylko zły kod. Pozostałe błędy tych metod zgłaszamy zwykłym `raise`.

**Limit planu.** Gdy plan nie ma czegoś wcale (0 relacji na BASE): `not_allowed: plan`. Gdy ma, ale już pełno: `limit`.

### Powtórzone żądanie

Sieć w piwnicy gubi odpowiedzi, a palec potrafi stuknąć dwa razy.

1. Metody oznaczone `once` niosą klucz `onceKey`: jeden UUID na jeden zamiar człowieka. „Spróbuj ponownie” wysyła ten sam klucz.
2. Baza trzyma przez 24 godziny trójkę (osoba, metoda, klucz) z wynikiem. Ten sam klucz dostaje ten sam wynik i nic się nie dzieje drugi raz. Sprawdza to na samym początku, zaraz po tym, kto pyta. Bez konta osobą jest „nikt”.
3. Wiersz z kluczem wstawiamy przed pracą, w tej samej transakcji. Drugie żądanie czeka wtedy na pierwsze zamiast biec obok.
4. Zapamiętujemy tylko udany wynik. Po odmowie, także po NIE przy kuponie, wolno spróbować znowu.
5. Pozostałe zmiany są bezpieczne same z siebie: ustawienie tego, co już jest ustawione, niczego nie zmienia i nie wysyła drugiego powiadomienia. Odwołanie odwołanego zwraca je. Usunięcie czegoś, czego nie ma, udaje się.

Metody z kluczem: `tap.checkIn`, `coupons.claim`, `bookings.create`, `plans.save`, `friends.accept`, `rooms.create`, `rooms.send`, `rooms.addPhoto`, `talks.create`, `talks.renewCode`, `talks.send`, `reports.create`, `biz.venues.create`, `biz.venues.claim`, `biz.venues.submit`, `biz.venues.remove`, `biz.photos.add`, `biz.menu.saveSection`, `biz.menu.saveItem`, `biz.menu.import`, `biz.redeem.confirm`, `biz.bookings.create`, `biz.offers.save`, `biz.stories.publish`, `biz.events.save`, `biz.team.invite`, `biz.team.join`, `biz.stands.order`, `biz.stands.replaceCode`, `biz.plan.startTrial`, `biz.plan.request`, `admin.queue.decide`, `admin.queue.undo`, `admin.venues.create`, `admin.people.adjustPoints`, `admin.broadcast.send`, `admin.events.save`, `admin.spots.save`.

### Dwie osoby naraz

Blokady bierzemy zawsze w tej kolejności, inaczej dwie transakcje zablokują się nawzajem: **osoba → lokal → oferta → kupon albo rezerwacja**.

| Co | Blokada |
|---|---|
| stuknięcie, punkty, kupon, limit rezerwacji | osoba |
| miejsca w rezerwacjach | lokal |
| ostatnia sztuka | oferta |
| potwierdzenie albo zwrot kuponu | kupon |
| każda zmiana w rozmowie | rozmowa, po osobie |
| rozmowa we dwoje, której jeszcze nie ma | para osób (niższy numer pierwszy) |

### Zasady dla funkcji w bazie

- `security definer`, `set search_path = ''`. Tabele nie mają żadnych uprawnień dla `anon` i `authenticated`.
- `anon` może wywołać tylko metody dla „każdy”. Przed innymi klient dostaje 401 albo 42501 i zamienia to na `not_signed_in`. Token, który wygasł, klient najpierw odświeża.
- Żadna funkcja nie jest `STABLE`: nawet czytanie liczy pomyłki, oddaje punkty za wygasły kupon albo oznacza czat jako przeczytany.
- Token bez profilu znaczy „konto usunięte”: `not_signed_in`. Token żyje jeszcze do godziny po usunięciu.
- Pliki usuwa się przez API magazynu (funkcja brzegowa), nie samym SQL. Skasowany wiersz nie kasuje pliku.

### Limity i skąd się biorą

| `limit.what` | Liczba w `business.ts` |
|---|---|
| `taps` | `TAP.maxPerDay` |
| `claims` · `offer_per_guest` | `COUPON.perDay` · pole oferty `perGuest` |
| `bookings` | `BOOKING.perGuest` |
| `code_attempts` | `LIMITS.wrongCodesPerHour`, przy kuponach `COUPON.wrongCodes` na 10 minut |
| `messages` · `rooms` · `members` | `ROOM.messagesPerMinute` · `ROOM.perPerson` · `ROOM.members` |
| `messages` · `talks` · `members` w rozmowach | `TALK.messagesPerMinute`, głosówki `TALK.voicesPerDay` · `TALK.crewsPerPerson`, przypięte `TALK.pinnedPerPerson` · `TALK.crewMembers` |
| `photos` | `ROOM.photosPerPerson`, w rozmowie `TALK.photosPerDay`, w lokalu `PLANS[plan].photos` |
| `offers` · `stories` · `events` · `team` | `PLANS[plan]` |
| `films` | `FILM.perDay` |
| `venues` · `menu_items` | `LIMITS.venuesPerPerson` · `LIMITS.menuItems` |
| `friends` · `plans` | `FRIENDS.max` · `PLANNER.savedPerPerson` |
| `follows` · `recommended` | `FOLLOW.max` · `RECOMMEND.max` |
| `moments` | `MOMENT.perDay` |
| `capsules` · `capsule_things` | `CAPSULE.perPerson` · `CAPSULE.photos`, `voices`, `texts`, osobno na osobę |
| `groups` · `group_asks` | `GROUP.perPerson` · `GROUP.asks` |
| `reports` · `exports` · `menu_scans` | `LIMITS.reportsPerDay` · `exportsPerDay` · `menuScansPerDay` |
| `broadcasts` | `LIMITS.broadcastsPerWeek` |
| `requests` | `LIMITS.openStandOrders` (osobno stojaki i naklejki), `standCodeChangesPerDay`, `revealsPerDay` |

## Alkohol

Baza i widok sprawdzają tę samą listę (`ALCOHOL`): oferty, relacje, wydarzenia, wysyłki admina i napis na stojaku. W menu alkohol może być, ale nigdy z przeceną. Lista łapie zwykłe przypadki, nie wszystkie. Resztę łapią zgłoszenia i admin.

## Prywatność

- Lokal nie dowiaduje się, kto stuknął ani kto obejrzał relację. Widzi liczby, a przy rezerwacji i kuponie imię.
- Wyświetlenia wizytówki to sama liczba na dzień. NIP i dane do faktury widzi właściciel i admin, e-mail lokalu gość tylko wtedy, gdy właściciel to włączy.
- Obcy (przy opinii, kuponie, planie z linku) widzą tylko pierwsze słowo imienia.
- Admin widzi punkty osoby, ale nie widzi, w których lokalach była.
- Link z zaproszeniem mówi tylko, kto albo co zaprasza. Listy osób w pokoju nie pokazuje.
- Do obcych nie da się napisać. Rozmowę we dwoje zaczyna tylko znajomy, a „nie znam” i „nie ma takiej osoby” brzmią tak samo.
- Wiadomość „do lokalu” czyta tylko gość i osoby, które w tym lokalu pracują. Lokal widzi samo imię. Admin TAPI nie ma do niej wejścia: widzi jeden list, który ktoś zgłosił, a nie rozmowę.
- Czy ktoś jest w sieci, nie pokazujemy. Widać tylko „pisze…” i „nagrywa…” w otwartej rozmowie.
- Treści rozmów i cudzych słów telefon nie zapisuje. Zapisuje moje niewysłane wiadomości i zaczęty tekst, do wylogowania.
- Telefon gościa i notatki przy rezerwacji kasujemy 30 dni po niej.
- Telefon usuwa ze zdjęcia ukryte dane (miejsce i datę zrobienia), zanim je wyśle.
- Listy ludzi nie ma. Znajomym zostaje się przez kod, link albo cały nick wpisany litera w literę, i dopiero po zgodzie drugiej osoby.
- Adres zakrytego zdjęcia z pokoju nie wychodzi z serwera przed czasem. Czasu odsłonięcia nikt nie może przesunąć.
- Położenie gościa służy do policzenia odległości i znika razem z odpowiedzią.
- Relacje znajomych widzą tylko znajomi, przez dobę. Kapsuły przed otwarciem nie czyta nikt, także autor i admin. O ukryciu i o odmowie wejścia do grupy nikomu nie mówimy.
- Kto obserwuje lokal, wie tylko ta osoba. Lokal widzi liczbę. Listy obserwujących nie ma też dla admina.
- „Powiadom, gdy będę blisko” i nazwę dzielnicy liczy telefon z pinezek, które i tak ma. Położenie i lista tych lokali nie wychodzą z telefonu.
- **Usunięcie konta** kasuje profil, punkty, kupony, zapisane, plany, opinie, wiadomości, reakcje, głosy, głosówki i zdjęcia. Rozmowa we dwoje znika też u drugiej osoby. Przyszłe rezerwacje odwołuje. Stuknięcia i minione rezerwacje zostają w statystykach lokalu bez osoby. Jedyny właściciel lokalu czeka najwyżej 30 dni, a potem usuwa go zegar, także bez admina.

## Zegar

Rzeczy, które dzieją się same. Każda musi znieść uruchomienie dwa razy.

| Co | Kiedy |
|---|---|
| zwrot punktów za wygasłe kupony | co minutę |
| powiadomienia po czasie na „Cofnij”, wysyłki, push | co minutę |
| wygaśnięcie rezerwacji bez odpowiedzi | co 5 minut |
| przypomnienie 3 godziny przed rezerwacją | co 5 minut |
| odsłonięcie zdjęć o 10:00 | co 5 minut |
| nowości obserwowanych lokali, nowe miejsca i wydarzenia dla tych, którzy o nie poprosili | co minutę, poza ciszą 21:00–9:00 |
| przypomnienie o zapisanym wydarzeniu, dzień wcześniej między 10:00 a 20:00 | co minutę |
| koniec próby, przypomnienie 5 dni przed | co godzinę |
| usunięcia kont, których termin minął | co godzinę |
| koniec opłaconego planu, przypomnienie 5 dni przed | co godzinę |
| punkty na mapie z „Jestem tu” po 24 godzinach | co godzinę |
| koniec relacji znajomych po dobie, także w rozmowach | co minutę |
| zamknięcie kapsuły po terminie, wieść „czeka na otwarcie” | co minutę |
| prośby do grup po 30 dniach | co minutę |
| wiadomości we dwoje i w ekipach po 365 dniach | raz w nocy |
| pokoje 30 dni po odsłonięciu, telefony i notatki 30 dni po rezerwacji, klucze powtórzeń po dobie | raz w nocy |
| pliki, których nikt nie użył albo których treść usunięto (funkcja brzegowa) | raz w nocy |
| tygodniowy raport dla lokali | poniedziałek 10:00 |
| raport miesiąca dla lokali | pierwszy dzień miesiąca 10:00 |
| zbiorcze powiadomienie o stuknięciach, dla tych, którzy je włączyli | co minutę, do jednej osoby najwyżej co 15 minut |

Z rozmowy dźwięk idzie raz, a następny dopiero, gdy osoba do niej zajrzy (zasady: „Rozmowa”). Oferty wysyłamy najwyżej dwa razy w tygodniu (łącznie), nigdy między 21:00 a 9:00 i tylko do osób ze zgodą.

## Co baza musi znać

Tabela `app_config` ma jeden wiersz na każdy klucz obiektu `APP_CONFIG` z `business.ts`: `terms`, `city`, `prices`, `trial`, `renewal`, `plans`, `goal`, `tap`, `points`, `day_starts`, `levels`, `fog`, `offer`, `coupon`, `booking`, `planner`, `friends`, `room`, `talk`, `moment`, `film`, `letters`, `capsule`, `group`, `limits`, `queue_due_hours`, `link_hosts`, `fresh`, `trait`, `traits`, `popular`, `recommend`, `follow`, `discover`, `remind`, `text`, `alcohol`, `interests`, `venue_kinds`, `event_kinds`, `spot_kinds`, `group_topics`, `decision_reasons`, `queue_kinds`, `months`, `stickers`, `poll_questions`, `talk_lines`, `notifications`, `countries`, `town`, `logo`, `cards`, `handle`, `collection`, `wish`, `cities`, `order_names`, `sticker_order`, `venue_ranks`, `menu_scan`, `google`.

Migrację tworzymy z tego obiektu, nie przepisujemy ręcznie. Zmiana liczby albo słów powiadomienia = zmiana w `business.ts` i nowa migracja `NNNN_liczby.sql`. Wyjątek: cel z panelu (`admin.business.setGoal`) baza trzyma u siebie.

**Kolejność wgrywania na prawdziwy serwer** (krok po kroku w `docs/BAZA.md`):

1. Wszystkie pliki z `supabase/migrations` po numerach, jednym `npx supabase db push --remote`. Nigdy pojedynczo ani ręcznie z edytora: pliki `_liczby.sql` nadpisują się nawzajem i prawdziwy jest tylko ostatni. Luki w numerach (0050, 0053, 0054, 0067) są zwykłe, niczego nie brakuje.
2. Najpierw `--dry-run`. Gdy lista zawiera numer niższy od czegoś, co już jest na serwerze (kilka osób pisało naraz), `db push` odmawia. Wtedy `--include-all`, a potem nowy `_liczby.sql` z najwyższym numerem, żeby ostatnie słowo miały aktualne liczby.
3. Dopiero po migracjach `config push` (logowanie), funkcje i `supabase/cron.sql`. Aplikacja na końcu: nowa pyta o rzeczy, których stara baza nie zna.
4. `select * from private.health();` i pięć minut sprawdzania.

Wgranej migracji się nie zmienia. Poprawka to nowy plik z następnym wolnym numerem.

## Pliki

| Do czego | Kto zobaczy |
|---|---|
| profil, lokal, menu, oferta, relacja, wydarzenie, atrakcja | każdy (`public/…`) |
| film w relacji lokalu | każdy (`film/…`), dopóki relacja trwa |
| zdjęcia z pokoju | członkowie pokoju, po odsłonięciu; admin, gdy ktoś zgłosił zdjęcie (`private/…`) |
| zdjęcie i głosówka z rozmowy, zdjęcie grupy | osoby w tej rozmowie, dopóki w niej są; admin, gdy ktoś zgłosił wiadomość (`private/…`) |
| zdjęcie z relacji znajomego | autor i znajomi, którzy ją widzą, przez dobę; admin, gdy ktoś ją zgłosił (`private/…`) |
| zdjęcie i głosówka z kapsuły | osoby w kapsule, dopiero po otwarciu; admin, gdy ktoś zgłosił rzecz (`private/…`) |
| dokument lokalu, zdjęcie karty do odczytania | nadawca i admin (`private/…`) |

Przed odsłonięciem pilnuje też sam magazyn, nie tylko metoda. Ścieżka pliku jest losowa i nie zawiera numeru osoby.

Plik działa dopiero, gdy metoda go podepnie, i tylko temu, kto go wysłał. Niepodpięty znika po dobie.

**Film w relacji** (`Story.video`, liczby w `FILM`): MP4 z obrazem H.264, do 15 s i 24 MB. `Story.photo` to zawsze jego pierwsza klatka, więc kto filmu nie zna albo nie może puścić, pokazuje zdjęcie. Telefon najpierw przycina i zmniejsza film (dłuższy bok do 1280 px) i gubi przy tym miejsce nagrania, potem wysyła klatkę przez `media.upload(…, 'story')`, a film przez `media.uploadFilm`, z postępem i przerywaniem. Z biblioteki bierze film do 90 s i 60 MB. Przez most idzie w kawałkach (`film.get`, `film.part`, `film.drop`). Po relacji film znika w nocy; w pokazie leży w pamięci telefonu.

## Tryb „Pokaz”

- Nic nie wychodzi z telefonu: e-mail z kodem też nie. Ekran pokazuje kod (`shownCode`) i mówi, że to pokaz.
- Zalogować można się dowolnym adresem, każdy to inna osoba. Pierwsza na tym telefonie prowadzi przykładowy lokal i jest adminem, reszta to zwykli goście. Dzięki temu widać całą drogę: gość rezerwuje, firma przyjmuje, admin widzi.
- `api.demo.stands()` daje stojaki do stuknięcia na ekranie, `api.demo.reset()` wraca do początku. Na żywo `api.demo` to `null`.

## Czego jeszcze nie ma

- **Metoda bez obsługi.** Teraz takiej nie ma: wszystko działa w pokazie i w bazie. Gdy kontrakt znów wyprzedzi kod, brakujące nazwy stoją w `src/view/api/building.ts` (na żywo) i `src/view/api/demo/building.ts` (pokaz). Taka metoda od razu odpowiada `not_allowed: off`, czyli „To jest teraz wyłączone”. Testy pilnują, żeby obie listy mówiły prawdę.
- **Płatności.** Plan i stojak to prośba: „Odezwiemy się z fakturą”. Plan włącza admin po wpłacie.
- **Menu ze zdjęcia.** `biz.menu.scan` to osobna usługa, nie funkcja w bazie. Dopóki nie działa, przełącznik `menu_scan` jest wyłączony, a w „Pokazie” ekran mówi to wprost.
- **Pierwszy admin.** Pierwszą rolę nadaje się ręcznie w bazie. Kolejne z panelu.
- **Adres `tapi.app`** jest wpisany w kody QR. Przed drukiem stojaków trzeba mieć tę domenę.
- **Poczta.** Aplikacja wysyła tylko kod do logowania. Odpowiedzi e-mailem i faktury admin wysyła sam.
- **Adres do kontaktu i dane wydawcy** (pomoc, regulamin) musi podać właściciel TAPI.

## Historia zmian

- **Wersja 1** (30.12.2026): pierwsza zamrożona. Po przeglądzie ekran po ekranie doszły klucze powtórzeń, blokada całego lokalu przy rezerwacji, kody stojaków przed wysyłką, stuknięcie próbne zespołu, dzień pracy od 5:00, podgląd zaproszeń, odnowienia planu, narzędzia pokazu i węższe dane publiczne. Usunięte: logowanie Apple i osobne `clientId`.
- **Dopisek** (30.12.2026): rozmowy. 26 metod `talks.*`, nowe rodzaje wiadomości, link do grupy (`/c/<kod>`), cztery nowe powiadomienia, limit `talks`, pliki `talk` i `talk_picture` oraz głosówki. Nic nie znika: `rooms.*` działa jak dotąd. Liczba metod wcześniej mówiła 166, było 168.
- **Dopisek** (31.12.2026): wygląd zdjęcia i e-wizytówki, dwie metody. Wszystkie nowe pola są nieobowiązkowe.
  - Zdjęcie może mieć przybliżenie (`zoom`, 1–3), odcień (`hue`, 0–359; `null` = zdjęcie bez wyraźnego koloru) i wycinek (`cut`): tę samą rzecz bez tła, z miejscem w zdjęciu albo z ustawieniem przed oknem. Odcień i kadr liczy telefon przy wysyłaniu zdjęcia. Wycinek to plik PNG albo WebP wysłany jako `cut`; baza trzyma go tak długo jak zdjęcie.
  - Odcień lokalu: wybrany przez właściciela albo, gdy nic nie wybrał, z pierwszego zdjęcia.
  - **E-wizytówka pokazuje tylko to, co wpisał lokal**, i datę ostatniej zmiany. `googleProfile` to link podany przez właściciela. Z Google nie bierzemy żadnych danych do e-wizytówki i nigdzie tak nie piszemy.
  - **Kolejność polecanych e-wizytówek** jest taka sama dla wszystkich i nie można jej kupić: najpierw otwarte teraz, dalej losowanie, codziennie nowe, każdy lokal z tą samą szansą. Biorą udział lokale widoczne dla gości, które podały choć jeden kontakt. Ekran mówi o tym jednym zdaniem.
- **Dopisek** (31.12.2026): miasto, 10 metod: `follows.*`, `venues.nearby`, `search.suggest`, `map.stats`, `biz.recommend.*`. Wszystkie nowe pola są nieobowiązkowe.
  - `venues.list`: filtry `district`, `traits`, `minRating`, `hasEvent`, `followed`, trzeci poziom w `maxPriceLevel` i kolejność `new`, `cheap`, `popular`. `events.list`: `district` i `followed`.
  - Karta i pinezka mówią też: nowe, obserwowane, popularne, mój lokal, cechy, dzielnica.
  - Dwa nowe powody zgłoszenia: `coupon_refused` (z numerem kuponu, admin widzi nazwę i stan, nigdy kod) i `wrong_photos`.
  - Nowe powiadomienia w tematach `follows` i `discover`. `biz_recommended` dostają właściciele poleconego lokalu.
  - W paczce z danymi (`account.export`) są obserwowane lokale, dzwonki, przypomnienia i zgoda na nowe miejsca. Znikają razem z kontem.
- **Dopisek** (31.12.2026): firma, 8 metod: `venues.viewed`, `biz.results.setBill`, `biz.redeem.recent`, `biz.stickers.order`, `biz.plan.setRenewal`, `biz.invoices.list`, `biz.invoices.data`, `biz.invoices.saveData`. Wszystkie nowe pola są nieobowiązkowe.
  - Oferta mówi, dla kogo jest i jak długo czeka kupon. Kupon do końca dnia i na tydzień żyje obok krótkiego.
  - `biz.stands.order` i `biz.stickers.order` przyjmują `expectGrosze`, `biz.redeem.confirm` przyjmuje `crewHere`, zgłoszenie lokalu `nip` i `proofBy` (dokument, telefon, wizyta).
  - „Dziś” pokazuje też wzięte kupony i opublikowane relacje, wyniki mają pełne porównanie z poprzednim okresem.
  - Nowe powiadomienia `biz_month_report` i `biz_taps`, nowe przełączniki `taps`, `hints` i `orders`.
  - W paczce z danymi są lokal, dane do faktury i te przełączniki. Znikają razem z lokalem albo z kontem.
- **Dopisek** (31.12.2026): plan dnia na wiele dni, 4 metody: `plans.refill`, `plans.options`, `plans.rename`, `plans.today`. Wszystkie nowe pola są nieobowiązkowe, dawne zapisane plany działają.
  - Pytanie: `days`, `firstFrom`, `lastTo`, `who`, `people`, `interests`. Przystanek: rodzaj, dzielnica, dzień, minuty drogi i czym, co sprawdzić u nich. Odpowiedź: lista dni z kosztem i powodem, gdy dzień jest krótszy.
  - W mieście jest 60 prawdziwych atrakcji bez lokalu, bez zmyślonych godzin i cen.
- **Dopisek** (31.12.2026): ja, znajomi i czat, 28 metod: `profile.checkHandle/counts/wishes/wish`, `collections.*`, `friends.invited/find/ask/asks/answer/cancelAsk/badge/here/endHere/comeOver`, `talks.search/around/photos/forward`, `account.devices/signOutDevice/signOutOthers`, `admin.wishes.list`. Do tego zmiana adresu e-mail (`changeEmail`, `confirmEmail`).
  - `profile.acceptTerms` pyta o rok urodzenia (`birthYear`) zamiast samego „mam 16 lat”.
  - Nowe rodzaje wiadomości: `event`, `offer`, `booking`. Starsza aplikacja pokaże neutralną linię.
  - Nowe powiadomienia: `friend_ask` i `email_changed`. Nowy temat `news`.
  - `account.export` ma też moje prośby, dawne nicki, listy, życzenia i nowe pola profilu. Wszystko to znika razem z kontem.
- **Dopisek** (31.12.2026): miejscowości, 2 metody: `towns.get` i `biz.logo.set`. Pole `town` w pytaniach o miasto, w planie i w profilu, `currency` i `logo` przy lokalu, waluta wydarzeń i planów. Wszystkie nowe pola są nieobowiązkowe, dawne pytania działają jak dotąd.
- **Dopisek** (31.12.2026): społeczność, 27 metod: `moments.*`, `capsules.*`, `groups.*`, `friends.page`, `friends.map`. Wszystkie nowe pola są nieobowiązkowe.
  - Nowy rodzaj wiadomości `moment`: cytat z relacji. Starsza aplikacja pokaże neutralną linię.
  - Nowe powiadomienia: `capsule_started`, `capsule_ready`, `capsule_opened`, `group_ask`, `group_accepted`. Nowe cele zgłoszeń: `moment`, `capsule_thing`, `group`. W kolejce admina mówi o nich pole `social`.
  - Nowe pliki: `moment` i `capsule`. Nowy przełącznik prywatności `friendsSeePlaces`: liczba różnych miejsc bez ich nazw.
  - W paczce z danymi są relacje, kapsuły, prośby do grup i lista ukrytych osób. Znikają razem z kontem.
- **Dopisek** (31.12.2026): rejestracja, bez nowych metod. `profile.update` przyjmuje `surname` i `heardFrom` (`null` kasuje), `Me` je oddaje, a `AuthClient.suggestedSurname()` podaje nazwisko z Google albo Apple do pola formularza. `profile.checkHandle` działa przed zgodami. `AdminBusiness.heardFrom` to sama liczba osób na każdą odpowiedź.
  - Nazwisko i odpowiedź widzi tylko właściciel konta: nie ma ich w `Person`, u znajomych ani w panelu. Są w paczce z danymi i znikają z kontem.
  - Siedem nowych zainteresowań: `pizza`, `ice_cream`, `drinks`, `dates`, `beauty`, `trips`, `sights`.
- **Dopisek** (31.12.2026): „Zostaw wiadomość”, osiem metod: `letters.*` u gościa i `biz.letters.*` u lokalu. Migracja 0039.
  - Jedna rozmowa na gościa i lokal. Tam, gdzie nikt nie czyta (lokal z naszej listy albo bez właściciela), `reads` jest fałszem, a wysłanie kończy się odmową `off`; ekran mówi to wprost i daje telefon, stronę i „Zaproś ten lokal”.
  - Limity w `LETTERS`: 10 wiadomości dziennie do jednego lokalu, 40 do wszystkich, po 500 znaków. Lokal może rozmowę zakończyć: to, co było, zostaje, nowe nie przejdzie, a skasowanie rozmowy przez gościa tego nie obchodzi.
  - Listy znikają same po 365 dniach, z usuniętą rozmową i z kontem gościa. Są w paczce z danymi (`venueMessages`).
  - Zgłosić można tylko słowa drugiej strony: cel `venue_letter`, w kolejce admina mówi o nim pole `social`.
  - Powiadomienia `letter_reply` (gość) i `biz_letter_new` (cały zespół, przełącznik ten sam co przy opiniach). `BizToday.letters` = ile rozmów czeka na odpowiedź.
- **Dopisek** (31.12.2026): lokale z listy. Metoda `admin.venues.saveListed`, pola `listed`, `sample`, `kindName` i `alcohol` w wizytówce, `listing` w szczegółach, prośba `venue` w `profile.wish`, powód `take_down` w `reports.create`. Wszystkie nowe pola są nieobowiązkowe. Opis: „Lokal z listy”.
- **Dopisek** (31.12.2026): panel. `ReportCase.voice` (głosówka z rozmowy albo z otwartej kapsuły; admin odsłucha ją, dopóki sprawa jest otwarta), `AdminVenueRow.town` i `checkedOn`, `admin.venues.list` z `listed: true` (tylko lokale z listy, najdawniej sprawdzone na górze) i metoda `admin.venues.checked` („sprawdzone dziś”). Migracja `0045_panel`.
- **Dopisek** (31.12.2026): Google. Metoda `venues.google` (numer miejsca i klucz do strony, na której Google rysuje kartę; `null` = Google nie zna miejsca) i przełącznik `google`, na start wyłączony. W pokazie zawsze `not_allowed: off`. Oceny z Google nie przechodzą przez nasz serwer, nie są zapisywane i nie wchodzą do średniej ani do kolejności. Migracja `0043_google`, liczby `GOOGLE_CARD`.
- **Dopisek** (31.12.2026): plan zawsze na widoku. `PlanState.since` (początek okresu, który działa; z `until` daje „ile zostało”), `AdminVenueRow.planUntil` i `planRenew`, a `admin.venues.list` z `ending: true` pokazuje tylko próby i opłacone plany, które kończą się w ciągu 7 dni, najbliższe na górze. Obsługa lokalu dalej zna tylko nazwę planu (`BizVenueRef.plan`), bez terminu i kwot. Migracja `0049_plan_firmy`.
- **Dopisek** (1.01.2027): relacje. Guzik relacji może prowadzić do karty dań (`StoryAction` `menu`; gdy menu zniknie, `works` jest `false` i guzik prowadzi do wizytówki), migracja `0058_relacja_menu`. `ReportCase.video` (film zgłoszonej relacji, obok `photo`; admin ogląda go z dźwiękiem, dopóki sprawa jest otwarta), migracja `0059_zgloszony_film`.
- **Dopisek** (2.01.2027): plan i słowa, bez nowych metod i pól. Zasada kwoty działa także na wyjeździe i w `plans.refill` (migracja `0064_plan_na_kilka_dni`, opis: „Plan dnia”), a pytanie o plan w dużym mieście jest o jedną czwartą szybsze (`0069_plan_szybciej`). Powiadomienia i raporty dla lokalu liczą „wizyty”, nie „stuknięcia” (`0066_liczby`); w panelu TAPI „stuknięć dziś” zostaje, bo to liczba zbliżeń telefonu. Liczba metod wcześniej mówiła 277, jest 288.
- **Dopisek** (2.01.2027): niespodzianka dnia, 2 metody. `daily.get` (co już odsłonięte, który dzień z siedmiu, kiedy następna) i `daily.open` (ustala dzisiejszą przy pierwszym dotknięciu, powtórka i drugi telefon oddają to samo). Migracje `0070_niespodzianka` i `0071_liczby`, liczby `DAILY`.
  - Każdy dostaje coś co dzień, za darmo, bez zakupu i bez stawki: kilka punktów, „dziś wizyta liczy się podwójnie” albo kupon lokalu, który sam włączył „Dorzuć do zdrapki”. Siódmy dzień z rzędu daje więcej. Dzień zmienia się o północy w Warszawie, dla wszystkich tak samo.
  - Bez konta `daily.open` pokazuje punkty tego dnia i nic nie zapisuje. Po założeniu konta aplikacja woła je z `guest: true` i te same punkty trafiają na konto, do końca dnia.
  - Oferta ma pole `daily` (ile sztuk dziennie, 1–50, tylko oferty za punkty i „przy każdej wizycie”), a w panelu `dailyOut` (dziś, razem, odebrane). Kupon ze zdrapki schodzi z zapasu oferty jak każdy inny i nigdy poniżej zera; gdy sztuk nie ma, zostają punkty.
  - Nowy powód punktów `daily`. Podnosi stan punktów, nie poziom. W paczce z danymi: `surprises`, znika razem z kontem.
- **Dopisek** (2.01.2027): kto i co. Dwie metody: `usage.add` (liczniki użycia) i `admin.crowd.get` (panel TAPI), migracja `0080_kto_i_co`. `profile.update` przyjmuje `goesWith` i `home` (`null` kasuje), `Me` je oddaje. `AdminBusiness.heardFrom` przeniosło się do `admin.crowd.get`.
  - Licznik to dzień, miejscowość, nazwa części aplikacji, czynność i liczba. Nie ma w nim konta, numeru telefonu, adresu sieciowego ani godziny, więc nie da się go przypisać do osoby. Dzień wpisuje serwer, miejscowość bez naszych lokali zostaje pusta, a po 400 dniach wiersz znika.
  - Panel nie zna grup mniejszych niż `CROWD.min` (5): zamiast liczby dostaje `null` („za mało osób”). Przy pytaniach z jedną odpowiedzią suma to suma pokazanych grup, więc brakującej nie da się odjąć.
  - Odpowiedzi „z kim” i „gdzie mieszkasz” widzi tylko właściciel konta. Są w paczce z danymi i znikają z kontem.
- **Dopisek** (2.01.2027): profil i awatar, bez nowych metod. `Person.avatar` bywa przepisem na narysowaną twarz (`face:` i znaki z `config/face.ts`, w bazie pilnuje go wzór); `useMedia` i `<Person>` rysują go same. `profile.update` przyjmuje `look` (zakłada twarz od razu i pamięta ją w `Me.look` także wtedy, gdy masz zdjęcie; `null` kasuje), `about` (do 160 znaków, znajomi czytają je w `FriendPage.about`) i `birthday` (prywatna, ustawia też `birthYear`). `BizBooking.avatar`: twarz gościa, który zarezerwował w aplikacji, tak długo jak jego telefon i uwagi. Migracja `0075_awatar`.
