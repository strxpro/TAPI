# Oceny i zdjęcia z Google

Stan na 31 grudnia 2026. Ceny są w dolarach, bez podatku.

## Co działa już teraz, bez żadnego klucza

- Na karcie prawdziwego lokalu jest guzik **„Oceny i zdjęcia w Google”**. Otwiera wizytówkę tego miejsca w Google Maps. Nic nie kosztuje i zawsze jest dozwolone.
- W panelu firmy, w „Danych lokalu”, jest pole **„Wizytówka w Google Maps”**. Gdy lokal wklei tam swój link, guzik prowadzi dokładnie pod niego.
- Lokale zmyślone na potrzeby pokazu tego guzika nie mają.

## Co jest gotowe i czeka na klucz

Po włączeniu ten sam guzik otwiera arkusz w TAPI, a w nim **kartę, którą rysuje sam Google**: ocena, liczba opinii, zdjęcia z autorami, podpis Google. Nad nią jest zdanie, że to głosy z Google, a nie z TAPI. Gdy Google milczy dłużej niż 9 sekund, arkusz mówi to wprost i zostawia guzik do Google Maps.

Ocena z Google nigdy nie wchodzi do naszej średniej ani do kolejności lokali.

## Dlaczego tak, a nie po swojemu

W Polsce obowiązuje osobny regulamin Google dla Europy. Mówi on trzy rzeczy, które o wszystkim zdecydowały:

1. **Ocen, opinii i zdjęć pobranych przez Places API nie wolno pokazywać w takiej aplikacji jak TAPI.** Google podaje zamkniętą listę dozwolonych zastosowań i przewodnika po lokalach na niej nie ma.
2. **Wolno pokazać gotową kartę Google (Places UI Kit).** Jej te zakazy nie dotyczą. Jest też około 25 razy tańsza. Nie wolno jej przerabiać ani zasłaniać podpisu Google.
3. **Zapisać na stałe wolno tylko numer miejsca.** Dlatego w naszej bazie jest numer i nic więcej: żadnych ocen, opinii ani zdjęć.

Kopiowanie zdjęć i opinii z Google „ręcznie” albo programem łamie regulamin i prawa autorów. Tego nie robimy.

Źródła: [regulamin dla Europy](https://cloud.google.com/terms/maps-platform/eea/maps-service-terms) (punkty 15 i 16), [lista dozwolonych zastosowań](https://cloud.google.com/terms/maps-platform/eea-places-api-permitted-uses), [umowa](https://cloud.google.com/terms/maps-platform/eea) (punkt 3.2), [cennik](https://developers.google.com/maps/billing-and-pricing/pricing).

## Ile to kosztuje

Liczy się każde otwarcie karty, także drugie otwarcie tego samego lokalu. **Pierwsze 10 000 w miesiącu jest za darmo.** Dalej 1 dolar za 1000, a powyżej 100 000 miesięcznie 0,80 dolara. Szukanie samego numeru miejsca Google opisuje jako bezpłatne, a pytamy o niego raz na rok.

Przykład, gdy jedna osoba otwiera kartę 3 razy w miesiącu:

| Osób w miesiącu | Otwarć | Rachunek |
|---|---|---|
| 1 000 | 3 000 | 0 |
| 3 000 | 9 000 | 0 |
| 10 000 | 30 000 | około 20 dolarów |
| 100 000 | 300 000 | około 250 dolarów |

**Na start nie zapłacisz nic**, bo TAPI samo zatrzymuje się na 320 otwarciach na dobę (9920 w 31 dni). Jedna osoba może otworzyć 20 kart na dobę. Po limicie guzik dalej działa: prowadzi do Google Maps.

## Jak to włączyć

Około pół godziny. Karta płatnicza jest potrzebna nawet wtedy, gdy rachunek wynosi zero.

1. Wejdź na [console.cloud.google.com](https://console.cloud.google.com), zaloguj się i utwórz projekt „TAPI”.
2. W „Billing” podepnij kartę i polski adres.
3. W „APIs & Services → Library” włącz trzy rzeczy: **Maps JavaScript API**, **Places UI Kit API** i **Places API (New)**.
4. W „Credentials” utwórz **pierwszy klucz, do rysowania karty**. Ustaw mu od razu:
   - Application restrictions → Websites → `https://tapi-pokaz.vercel.app/*`,
   - API restrictions → tylko Maps JavaScript API i Places UI Kit API.
5. Utwórz **drugi klucz, do szukania numeru miejsca**. Ustaw mu API restrictions → tylko Places API (New). Ten klucz nigdy nie wychodzi z serwera.
6. **Limity, najważniejsze.** W „Google Maps Platform → Quotas” ustaw dzienny limit: Places UI Kit API na **320**, a w Places API (New) szukanie tekstowe (Text Search) na **300**. To jedyny hamulec, który naprawdę zatrzymuje licznik.
7. W „Billing → Budgets & alerts” dodaj budżet **5 dolarów** z mailem przy 50%, 90% i 100%. Uwaga: budżet tylko ostrzega, niczego nie wyłącza.
8. W Supabase, w „Edge Functions → Secrets”, wpisz `GOOGLE_CARD_KEY` (pierwszy klucz) i `GOOGLE_PLACES_KEY` (drugi). Nie wpisuj ich nigdzie indziej ani nie wysyłaj na czacie.
9. Wgraj stronę pokazu jeszcze raz (`node tools/preview.mjs`) i funkcję `venues-google`.
10. W panelu TAPI otwórz „Funkcje” i włącz **„Karta Google”**. Wyłączysz ją tym samym guzikiem.

Pierwszy klucz telefon musi dostać, bo inaczej Google nie narysuje karty. Dlatego jest zamknięty na adres naszej strony i ma dzienny limit: nawet podejrzany przez kogoś nie zrobi rachunku.

## Zanim włączysz

- W regulaminie i polityce prywatności TAPI musi być zdanie, że aplikacja pokazuje treści Google Maps i że obowiązują je [warunki Google Maps](https://maps.google.com/help/terms_maps/) oraz [polityka prywatności Google](https://policies.google.com/privacy). Wymaga tego Google. Oba linki są już w arkuszu.
- Obejrzyj kartę na własnym telefonie na trzech lokalach. Bez klucza nie dało się jej sprawdzić naprawdę: nasze testy podstawiają w miejsce Google własny rysunek.
- Zajrzyj jeszcze raz do cennika. Google zmienia go czasem w ciągu roku.

## Gdy TAPI urośnie

Liczby 320 i 20 są w `src/view/config/business.ts` (`GOOGLE_CARD`). Podnosząc je, podnieś też limit w Google z punktu 6. Gdy zmieni się adres strony, popraw `src/view/config/google.ts` i adres przy pierwszym kluczu.
