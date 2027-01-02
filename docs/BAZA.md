# Baza na żywo

Bez tego aplikacja działa jako „Pokaz”. Po tych krokach działa naprawdę: konta, lokale, rezerwacje, zdjęcia, powiadomienia. Około pół godziny, raz.

Wszystkie polecenia uruchamiasz w folderze projektu, na komputerze z Node.js.

## 1. Projekt

**Nowy (zalecane, gdy w starym nie ma prawdziwych danych).** supabase.com → New project → region Frankfurt. Zapisz hasło bazy.

**Albo stary, uśpiony.** Wejdź w niego i kliknij „Restore project”. Zanim pójdziesz dalej, zrób kopię: Database → Backups. Potem w kroku 2 przeczytaj ramkę.

## 2. Tabele i zasady

```
npx supabase login
npx supabase link
npx supabase db push --remote --dry-run
npx supabase db push --remote
```

`link` pyta, który to projekt. `--dry-run` tylko pokazuje listę: w nowym projekcie mają tam być wszystkie pliki od `0001` do ostatniego. Ostatnie polecenie je wgrywa. Tworzy też kubły na zdjęcia i zegar bazy.

- **Zawsze wszystkie, po numerach.** Nie wklejaj plików ręcznie i nie wybieraj kilku. Pliki `_liczby.sql` zawierają wszystkie liczby i słowa powiadomień naraz, więc prawdziwy jest tylko ostatni z nich.
- **Luki w numerach są zwykłe** (0050, 0053, 0054, 0067 nie istnieją). Niczego nie brakuje.
- **Przy następnych wgraniach** lista pokaże tylko nowe pliki. Gdy jest wśród nich numer niższy od czegoś, co już jest na serwerze, `db push` odmówi. Dopisz wtedy `--include-all`, a potem dodaj nowy `_liczby.sql` z najwyższym numerem (jak, mówi „Warto wiedzieć”), żeby ostatnie słowo miały aktualne liczby.
- **Najpierw baza, potem aplikacja.** Nowa aplikacja pyta o rzeczy, których stara baza nie zna.

> **Tylko stary projekt.** `npx supabase migration list --remote` pokaże, co już w nim jest. Jeśli tabele z plików 0001–0005 istnieją, a lista ich nie zna, powiedz to bazie: `npx supabase migration repair --remote --status applied 0001 0002 0003 0004 0005`. Dopiero potem `db push`. Wiersze starych tabel zostają w schemacie `legacy`.

## 3. Logowanie kodem

```
npx supabase config push
```

Ustawia sześciocyfrowy kod i mail po polsku, angielsku i włosku (`supabase/templates/kod.html`). Bez tego Supabase wysyła link i nikt się nie zaloguje. To samo polecenie włącza zmianę adresu jednym kodem, na nowy adres, i list na stary (`adres.html`).

**Własna poczta jest konieczna.** Wbudowana poczta Supabase pisze tylko do osób z Twojego zespołu, kilka razy na godzinę. Authentication → Emails → SMTP Settings: wpisz dane od dostawcy poczty. Potem Authentication → Rate Limits: podnieś liczbę maili na godzinę.

Guziki Google i Apple są osobno, w `docs/LOGOWANIE.md`. Można je dodać kiedy indziej.

## 4. Funkcje i zegar

```
npx supabase functions deploy --use-api --prune
```

`--prune` usuwa z serwera stare funkcje, których nie ma już w projekcie.

Potem w przeglądarce SQL Editor:

1. `select vault.create_secret('https://TWOJ_PROJEKT.supabase.co', 'PROJECT_URL');`
2. Wklej cały plik `supabase/cron.sql` i uruchom. Hasło między zegarem a funkcjami powstaje samo.

Czytanie karty dań ze zdjęcia i ładniejsze opisy planu są dodatkiem. Chcesz je mieć: `npx supabase secrets set GEMINI_API_KEY=… GEMINI_MODEL=…`, a potem włącz „Menu ze zdjęcia” w panelu admina (`Biznes`).

## 5. Aplikacja i Ty jako admin

1. Skopiuj `.env.example` do `.env.local`. Wpisz adres projektu i klucz `sb_publishable_…` (Project Settings → API Keys). Klucza `sb_secret_…` nigdy tu nie wpisuj.
2. `npm start`, zaloguj się swoim mailem. Na serwer budujący EAS plik `.env.local` nie trafia, więc przed pierwszym `eas build` wyślij go osobno: `npx eas-cli@latest env:push preview` i to samo z `production`.
3. SQL Editor, z Twoim adresem:

```sql
insert into public.app_admins (user_id) select id from auth.users where email = 'twoj@adres.pl';
```

## 6. Pięć minut sprawdzania

W SQL Editor:

```sql
select * from private.health();
```

Każdy wiersz ma mieć `ok` = true. Gdy nie ma, obok stoi, co zrobić. Wiersze „Zegar bazy” i „Funkcja push odpowiada” potrzebują dwóch minut od kroku 4.

Potem dwa telefony i dwa różne maile:

1. Pierwszy: „Mój lokal” → dodaj lokal ze zdjęciem → w panelu admina przyjmij go.
2. Drugi: znajdź ten lokal i zarezerwuj stolik.
3. Pierwszy: przyjmij rezerwację. Na drugim zmieni się sama po chwili.
4. Drugi: `Profil` → ustaw zdjęcie. Zdjęcie widać też po zamknięciu i otwarciu aplikacji.
5. Oba: dodajcie się do znajomych i napiszcie do siebie. Wiadomość przychodzi po dwóch sekundach, zdjęcie i głosówka otwierają się u obu osób.

Powiadomienia na zablokowany ekran wymagają jeszcze zbudowanej aplikacji: `docs/PUSH.md`.

## 7. Rozmowy

We dwoje, grupa i wieczór to jedna tabela rozmów (`rooms`, pole `kind`) i jedna tabela wiadomości (`room_messages`). Osobno stoją reakcje (`talk_reactions`), głosy w ankietach (`talk_votes`) i to, kto z grupy wyszedł albo został usunięty (`talk_left`). Wszystko jest w plikach od `0019` do `0022`. Tabel nie czyta nikt z zewnątrz, tylko funkcje `api_talks_*` i `api_rooms_*`.

Kto co widzi:

- Rozmowę we dwoje zaczynają tylko znajomi. Koniec znajomości: zostaje do czytania. Blokada: znika obu osobom razem ze zdjęciami, głosówkami i wpisami w skrzynce. Po odblokowaniu wraca do czytania, a gdy znów są znajomymi, także do pisania.
- Do grupy dodaje znajomy albo link. Kto dołącza, nie widzi tego, co było przed nim. Kto wychodzi, od razu nie widzi niczego.
- Kogo usunął założyciel grupy albo wieczoru, tego wpuści tylko założyciel. Nowy link też nie pomoże, ani wyjście chwilę przed usunięciem.
- Zdjęcia i głosówki leżą w kuble `private`. Adres pliku dostaje tylko ktoś, kto widzi wiadomość, i ten adres działa krótko. Admin otworzy plik dopiero wtedy, gdy ktoś go zgłosi.

Co kasuje się samo:

| Co | Kiedy |
|---|---|
| Słowa usuniętej wiadomości, także w cytatach i powiadomieniach | od razu |
| Zdjęcie albo głosówka usuniętej wiadomości | nikt ich nie otworzy od razu, a z dysku znikają przy nocnym sprzątaniu, najpóźniej drugiej nocy |
| Treść usunięta przez admina | po godzinie, żeby zdążyć z „Cofnij” |
| Punkt na mapie z „Jestem tu” | po 24 godzinach, wiadomość zostaje |
| Wiadomości we dwoje i w grupie | po 365 dniach |
| Wieczór razem ze wszystkim | po czasie z `ROOM.keepDays` |
| Usunięte konto: wiadomości, reakcje, głosy i rozmowy we dwoje | razem z kontem, pliki przy nocnym sprzątaniu |

Liczby (osoby w grupie, wiadomości na minutę, zdjęcia na dzień, długość głosówki) stoją w `TALK` w `src/view/config/business.ts`.

Dla kogoś, kto to rozwija:

- Każda zmiana w rozmowie dostaje kolejny numer (`rooms.change_no`). Numer nadają wyzwalacze, nie funkcje. Telefon pyta `talks.sync` „co nowego od mojego numeru” i dostaje tylko to. Numer do przodu bez zmiany treści: `update room_messages set change_no = 0`. Zmiana samej rozmowy: `private.talk_changed`.
- Po blokadzie, odblokowaniu, wyczyszczeniu i powrocie do rozmowy rośnie `room_members.epoch` (kto wyszedł, tego epoka czeka w `talk_left`). Telefon zapomina wtedy wszystko i zaczyna od nowa.
- Kolejność blokad: licznik zapisów tej osoby (`throttle`), osoby (po numerze), plan, rozmowy (po numerze, `private.talk_lock`), miejsca w rozmowie, powiadomienia. Inna kolejność to zakleszczenie, a testy je łapią. Kto kasuje więcej naraz (konto, stare wieczory), bierze najpierw wszystkie rozmowy i miejsca w nich.
- Klucz wysyłki zostaje przy wiadomości (`room_messages.key`). `once_keys` pamięta go dobę, a telefon może wrócić po kilku dniach.
- Losowanie liczy baza, raz, przy wysłaniu. Powtórka po zgubionej odpowiedzi oddaje tę samą wiadomość i ten sam wynik.
- Testy: `npm run test:db -- rozmowy` (zasady, wyścigi, szybkość, włamywacz), `npm test -- backend/zgodnosc` (pokaz i baza odpowiadają tak samo).

## 8. Miasto, część druga

Pliki `0024` (tabele) i `0025` (funkcje). Trzy nowe tabele: `follows` (kto co obserwuje i od kiedy ma dzwonek), `news_sent` (co już komu powiedzieliśmy, znika po ośmiu dniach) i `venue_recommendations` (kto kogo poleca). Tabel nie czyta nikt z zewnątrz. Wszystko, co dotyczy osoby, kasuje się z jej kontem.

- Wiersz polecenia zostaje po wycofaniu (`is_on = false`), bo musi pamiętać „nie pokazuj mnie tam”.
- Kiedy lokal znika na zawsze, znikają jego obserwujący i polecenia w obie strony. Lokal ukryty na chwilę wraca ze wszystkim.
- Nowości wysyła `private.tick()`, nowe miejsca i wydarzenia też. Wysłanie drugi raz jest niemożliwe: pilnuje tego klucz w `news_sent`.
- `0025` zmienia kilka starszych funkcji małą poprawką (`pg_temp.patch`): bierze funkcję z bazy, podmienia jedno zdanie i zatrzymuje wgrywanie, gdy tego zdania nie ma dokładnie raz. Dzięki temu nie nadpisuje poprawek z innych plików. Kolejność plików ma znaczenie.
- Sprawdzenie: `npm test -- backend/miasto-zgodnosc` gra kilka dni trzech lokali w pokazie i w bazie i porównuje każdą odpowiedź.

## 9. Firma, część druga

Pliki `0029` (tabele) i `0030` (funkcje). Jedna nowa tabela: `venue_views`, ile razy danego dnia otwarto wizytówkę, bez żadnej osoby. Reszta to nowe kolumny w tabelach lokalu, oferty, kuponu, zamówienia i zespołu.

- Starsze funkcje zmienia tak jak `0025`, małą poprawką na istniejącej treści. Kto w późniejszym pliku pisze od nowa którąś z nich, musi zostawić nowe pola, inaczej panel przestanie je dostawać. Pilnuje tego `npm test -- backend/firma-zgodnosc`: sześć tygodni jednego lokalu w pokazie i w bazie, krok po kroku.
- Dwa nowe zadania w `private.tick()`: `months` (raport pierwszego dnia miesiąca o 10:00, raz na lokal) i `taps` (zbiorcze powiadomienie o stuknięciach). `supabase/cron.sql` się nie zmienia.
- E-mail lokalu, NIP, dane do faktury i średni rachunek kasują się, gdy właściciel usuwa lokal albo konto. Są w jego paczce z danymi.
- Menu w PDF leży w prywatnym kuble i znika w nocy, jak każdy plik, którego nikt nie użył.
- **Czytanie menu włącza się w trzech krokach.** Klucz: `npx supabase secrets set GEMINI_API_KEY=… GEMINI_MODEL=…`. Funkcja: `npx supabase functions deploy biz-menu-scan --use-api`. Przełącznik „Menu ze zdjęcia” w panelu admina. Bez klucza aplikacja mówi, że czytanie jest wyłączone, i proponuje wpisanie ręczne. Każda strona to jedno płatne pytanie u dostawcy, najwyżej `LIMITS.menuScansPerDay` dziennie na lokal.

## 9a. Kto i co

Plik `0080`. Jedna nowa tabela: `usage_daily`, ile razy danego dnia otwarto którą część TAPI. Kolumny to dzień, miejscowość, część, czynność i liczba: nie ma w niej osoby, telefonu ani adresu, więc przy kasowaniu konta nie ma czego kasować. Tabeli nie czyta nikt z zewnątrz, a wiersze starsze niż 400 dni kasuje `private.tick()`. W `profiles` przybyły `goes_with` i `home`.

- Limit na `usage.add` jest wspólny dla wszystkich (1200 paczek na minutę), bo licznik na osobę musiałby wiedzieć, kto pyta.
- Słowa, które wolno liczyć, są w `USAGE` (`config/business.ts`) i drugi raz w `private.usage_words`. Pilnuje ich `npm test -- backend/kto-i-co`.

## 10. Plan dnia

Plik `0028`, potem `0055` (kwota), `0061` (kolejność i posiłki), `0064` (wyjazdy) i `0069` (szybciej). Bez nowych tabel: plan leży w `plans` razem z pytaniem, a atrakcje w `spots` dostały rodzaj, dzielnicę, link i `checks` (co gość ma sprawdzić u nich). Pytanie to też „z kim” i „co lubię”: widzi je tylko autor, jest w jego paczce z danymi i znika z kontem.

- Układanie to `private.plan_generate`, te same zasady co w pokazie. Zmieniasz zasadę w jednym miejscu, zmień w drugim: `npm test -- plan-zgodnosc` losuje plany i porównuje każdą odpowiedź.
- **Większa kwota nigdy nie daje tańszego planu**, także na kilka dni i przy jednym dniu od nowa. Jak to działa, mówi „Kwota” w `docs/KONTRAKT.md`. Liczby są w `PLANNER` (`rungs`, `rich`, `stepDays`).
- Plik wgrywa 60 atrakcji Krakowa. Położenia wpisano ręcznie, dokładność to około 100 metrów. Godziny i ceny uzupełnia człowiek w panelu admina, wtedy zdejmuje „sprawdź u nich”.
- Szybkość na 1000 lokali w jednym mieście: jeden dzień w pół sekundy, tydzień w jednej, 60 dni w dwie do trzech. Dłużej niż 3 sekundy baza nie pozwala pytać nikomu bez konta. Gdy jedno miasto będzie miało więcej lokali, najprościej zmniejszyć `PLANNER.stepDays`.

## 11. Ja, znajomi i czat, część druga

Pliki `0026` (profil, znajomi, listy, urządzenia, konto) i `0027` (karty, przekazywanie, szukanie, „Jestem tu”). Cztery nowe tabele: `friend_asks` (prośby po nicku), `handle_holds` (porzucone nicki, zajęte jeszcze przez jakiś czas), `collections` (listy miejsc) i `wishes` (o jakie miasto albo język ktoś prosi). Tabel nie czyta nikt z zewnątrz, wszystko kasuje się z kontem.

- **Każde pytanie sprawdza sesję** w `auth.sessions`. Token działa jeszcze do godziny po wylogowaniu, ale baza widzi, że sesji już nie ma, i odmawia. Lista urządzeń bierze się z tej samej tabeli.
- Kto czeka na usunięcie konta z wyboru (`profiles.deletion_why = 'chosen'`), ten „śpi”: `private.is_asleep`. Powiadomienia i telefony takiej osoby odrzuca wyzwalacz, więc nowa funkcja nie musi o tym pamiętać.
- Odmówiona prośba zostaje w tabeli do końca terminu. Inaczej dałoby się poznać odmowę po tym, że prośba znikła.
- Karta w rozmowie trzyma numer wydarzenia, oferty albo rezerwacji, nie jej treść. `private.tend_cards()` co minutę daje nowy numer wiadomościom, których karta się zmieniła, żeby otwarte rozmowy to zobaczyły.
- Przekazane zdjęcie to ten sam plik. Znika z dysku dopiero, gdy nie pokazuje go żadna wiadomość.
- Adres e-mail zmienia Supabase. Wyzwalacz na `auth.users` przepisuje go do profilu i zostawia wiadomość w skrzynce.
- `0075` dokłada kontu trzy pola: `look` (przepis na narysowany awatar), `about` i `birthday`. Przepis to krótkie słowo `face:…`, a baza wpuszcza tylko znaki z tego samego wzoru, który ma `src/view/config/face.ts`; `guest/awatar/recipe.test.ts` pilnuje, że oba są równe.
- `0026` i `0027` zmieniają starsze funkcje tą samą małą poprawką co `0025` i muszą stać po nim.
- Sprawdzenie: `npm run test:db -- ja.sql`, `npm test -- backend/telefon` (urządzenia i adres na prawdziwych sesjach), `npm test -- backend/zgodnosc`.

## 12. Miejscowości

Pliki `0031` (lista) i `0032` (funkcje), atrakcje Bolonii w `0037`. Jedna nowa tabela: `towns`, miejscowości Polski i Włoch z GeoNames (CC BY 4.0). Ta sama lista jest w telefonie (`src/view/api/towns/list.ts`), obie robi `supabase/towns/make.mjs`.

- Numeru miejscowości nie zmieniamy nigdy: stoi przy lokalach i kontach.
- Lokal, wydarzenie miasta i atrakcja dostają miejscowość i strefę z pinezki. Robią to wyzwalacze `venues_place`, `events_place` i `spots_place`, więc działa także przy wpisaniu wiersza ręcznie.
- Pinezka dalej niż 25 km od każdej naszej miejscowości jest odrzucana. Nowy kraj = wiersz w `COUNTRIES` w `business.ts`, nowa lista i nowa migracja.
- Prośby „Daj znać, gdy tu będziemy” obsługuje `private.tell_towns()` w `private.tick()`, nigdy w nocy, raz na osobę i miejscowość.
- Logo leży w publicznym kuble (`public/logo/…`). Baza przyjmuje tylko kwadrat o boku do 512 pikseli, wagi (do 512 kB) pilnuje telefon. Zastąpione znika w nocy razem z innymi plikami, których nikt nie używa.
- Sprawdzenie: `npm run test:db -- miejscowosci atrakcje`, `npm test -- backend/miasto-zgodnosc backend/plan-zgodnosc towns`, w telefonie `npm run e2e -- miejscowosci`.

## 13. Relacje znajomych, kapsuła czasu, grupy

Pliki `0034` (tabele), `0035` (funkcje) i `0036` (liczby). Zachowanie: `docs/KONTRAKT.md`, „Relacje znajomych”, „Kapsuła czasu” i „Grupy”.

| Tabela | Co trzyma |
|---|---|
| `moments`, `moment_seen`, `moment_hidden` | relacje na dobę, kto widział, kto nigdy nie widzi moich |
| `capsules`, `capsule_people`, `capsule_things` | kapsuły, kto w nich jest, co jest w środku |
| `open_groups`, `group_asks` | co grupa mówi o sobie miejscowości i prośby o wejście |

- **Telefon nie dotknie tych tabel wprost**, ma do nich zero praw. Do treści są jedne drzwi: `private.sees_moment`, `private.sees_thing`, `private.capsule_of` i `private.group_for`. Pytają je listy, pliki i zgłoszenia. Nowa funkcja, która coś z tego pokazuje, też musi je zapytać.
- **Kapsuła przed otwarciem** nie wychodzi z żadnej funkcji i z magazynu, także do autora i admina. Kto ma klucz do całej bazy (Ty w panelu Supabase), technicznie widzi wszystko, tak jak rozmowy. Polityka prywatności mówi to wprost.
- **Kolejność blokad:** licznik osoby, osoby po numerze, rozmowy po numerze, potem relacja albo kapsuła, na końcu skrzynka. Kto ją zmieni, zakleszczy usuwanie konta z odpowiedzią na relację.
- **Zegar:** `private.tick_social()` w `private.tick()`, co minutę: koniec relacji i cytatów, zamknięcie kapsuł po terminie, wieść „czeka na otwarcie”, stare prośby do grup.
- **Pliki** `private/moment/…` i `private/capsule/…`, głosówki z kapsuły w `private/talk/…`. Pusty wiersz nie kasuje pliku: robi to nocna funkcja brzegowa.
- Sprawdzenie: `npm run test:db -- spolecznosc` (84 próby: zajrzeć przed czasem, zobaczyć ukryte, wejść bez pytania, wszystko naraz, usunięcie konta) i `npm test -- backend/zgodnosc`.

## 14. Lokale z listy

Plik `0040`. Trzy kolumny w `venues`: `listing` (skąd i kiedy to wiemy; null = zwykły lokal), `kind_name` (własne słowo na rodzaj, na przykład „Restauracja i pizzeria”) i `alcohol`. Zachowanie: `docs/KONTRAKT.md`, „Lokal z listy”.

- Wpisuje je tylko admin, przez `api_admin_venues_save_listed`. Każde pole jest sprawdzane od nowa, bo plik przychodzi z czyjegoś komputera.
- Na prawdziwym serwerze lista jest na początku pusta. Lokale wstawia się w panelu: Lokale, plus, „Z pliku”, a w nim po kolei `src/view/assets/lokale/skoczow.json`, `krakow.json` i `santa-teresa-gallura.json`. Zdjęcia nie idą z plikiem.
- `town` ustawia wyzwalacz z pinezki, a plik może to poprawić. Gdy właściciel przejmie lokal i przesunie pinezkę, znów decyduje pinezka.
- `private.tell_towns()` i `private.tell_curious()` pomijają te lokale: nikt nie dostanie wieści „TAPI już u Ciebie jest”, dopóki nie ma tam prawdziwego uczestnika.
- Sprawdzenie: `npm run test:db -- katalog`, `npm test -- backend/miasto-zgodnosc demo`, w telefonie `npm run e2e -- skoczow`.

## Warto wiedzieć

- Darmowy projekt Supabase zasypia po tygodniu bez ruchu. Przed otwarciem dla gości przejdź na płatny: ma też codzienne kopie.
- Zmieniasz cenę albo limit w `src/view/config/business.ts`? `node supabase/tests/app-config.mjs > supabase/migrations/00NN_liczby.sql` (NN to kolejny wolny numer, wyższy od ostatniego pliku), potem `npx supabase db push --remote`.
- Wgranych migracji nie zmieniaj. Każda poprawka to nowy plik z następnym numerem.
- `npm run test:db` sprawdza całą bazę na komputerze programisty, na pustym PostgreSQL, nigdy na prawdziwym projekcie.

Sprawdzone na zwykłym PostgreSQL 16 z atrapą Supabase: wgranie wszystkich migracji poleceniem `db push` (Supabase CLI 3.8), także na bazę ze starymi plikami 0001–0005, reguły zdjęć, zegar i funkcje. Rozmowy: 200 rozmów i 50 tysięcy wiadomości jednej osoby, lista w kilkadziesiąt milisekund. Nie sprawdzone na działającym projekcie Supabase: rozmowy i ich pliki, `config push`, wgranie funkcji, prawdziwa poczta.
