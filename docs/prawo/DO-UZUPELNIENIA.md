# Do uzupełnienia przez właściciela

Jedna kartka. Dopóki coś tu jest puste, w dokumentach widać „[do uzupełnienia: …]”.

**Gdzie wpisać:** `src/view/legal/operator.ts`, nigdzie indziej. **Jak sprawdzić, co zostało:** `node src/view/legal/check.mjs`.

## 1. Twoja firma

| Pole | Co wpisać |
| --- | --- |
| `name` | Pełna nazwa. Przy jednoosobowej działalności z imieniem i nazwiskiem. |
| `register` | „CEIDG” albo „KRS” z numerem i sądem. |
| `nip` | NIP. |
| `address` | Ulica, numer, kod, miasto. Będzie widoczny dla wszystkich. Jeśli nie chcesz podawać domowego, załatw adres do doręczeń. |
| `email` | Skrzynka, którą ktoś czyta codziennie. Reklamacja bez odpowiedzi przez 14 dni jest uznana. |
| `phone` | Telefon do kontaktu. |
| `reportsEmail` | Zgłoszenia treści i odwołania. Może być ten sam co `email`. |

## 2. Dostawcy

| Pole | Co wpisać |
| --- | --- |
| `databaseRegion` | Region projektu Supabase (Project Settings, General), na przykład miasto i kraj. Wybierz region w Unii. |
| `emailProvider` | Kto wysyła maile z kodem logowania. |
| `mapProvider` | Kto wysyła rysunek mapy. W projekcie nie jest jeszcze wybrany. |
| `menuScanProvider` | Tylko gdy włączasz czytanie menu ze zdjęcia. |

Z każdym podpisz umowę powierzenia danych (DPA). Zwykle klika się ją w panelu dostawcy.

## 3. Twoje decyzje (po polsku, angielsku i włosku)

| Pole | O co chodzi |
| --- | --- |
| `keepBackups` | Jak długo żyją kopie zapasowe. Sprawdź w planie Supabase. |
| `keepLogs` | Jak długo Supabase trzyma dzienniki serwera. Też zależy od planu. |
| `keepCases` | Jak długo trzymasz zgłoszenia, decyzje i dziennik. Zapytaj prawnika. |
| `keepVenueProof` | Jak długo trzymasz dokument, którym ktoś potwierdził swój lokal. Im krócej, tym lepiej. |

## 4. Obietnice, które ktoś musi spełniać

Wpisaliśmy je do dokumentów jako propozycje. Zgadzasz się? Jeśli nie, powiedz, co zmienić.

- Odpowiedź na odwołanie w 14 dni. Na odwołanie jest 6 miesięcy.
- Uprzedzenie o końcu programu punktów co najmniej 30 dni wcześniej.
- Oddanie punktów, gdy lokal nie uzna ważnego kuponu.
- Zwrot pieniędzy za niewykorzystane dni planu, gdy to my kończymy umowę, TAPI długo nie działa albo lokal nie zgadza się na zmianę regulaminu.
- Darmowa wymiana stojaka uszkodzonego w dostawie.
- Wiadomość do lokalu o wycieku danych w 48 godzin.
- Eksport danych lokalu na prośbę, przed usunięciem.
- Odpowiedzialność wobec lokali do kwoty z ostatnich 12 miesięcy.
- Ceny bez VAT: potwierdź zwolnienie z księgowym.

## 5. Prawnik

1. Daj mu ten folder: regulamin dla gości, regulamin dla lokali, politykę prywatności i `ZRODLA.md` z listą pytań.
2. Jego poprawki wchodzą do `src/view/legal/`, a pliki `.md` odświeża `node src/view/legal/check.mjs --export`.
3. Gdy zatwierdzi, wpisz w `APPROVED` (`operator.ts`) wersję, odcisk treści z polecenia sprawdzającego, kto i kiedy. Każda późniejsza zmiana słowa lub liczby zdejmie to zatwierdzenie.

## 6. Poza aplikacją

- Strony www z regulaminem, polityką prywatności i usuwaniem konta. Google Play wymaga linku do usuwania konta poza aplikacją.
- Formularze o danych w App Store i Google Play muszą mówić to samo co polityka.
- Rejestr czynności przetwarzania i ocena, czy potrzebna jest DPIA.
- Dostęp do KSeF przed pierwszą fakturą.
