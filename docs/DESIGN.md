# Design TAPI: papier i las

To jest **pierwotny design właściciela**, ulepszony, nie wymyślony od nowa. Wzorem jest stary szablon (`git show ee19ea8:src/app/template.html`) i jego zdjęcia. Kto maluje ekran, zaczyna od starego układu, starych proporcji i starych rysunków, a dopiero potem poprawia to, co jest na liście „Co ulepszamy”. Nowy pomysł na wygląd = najpierw pytanie do właściciela.

## Co zostaje bez dyskusji

- **Papier.** Ciepłe tło `--paper`, na nim białe karty `--surf` z cienką linią `--hair` i miękkim cieniem. Dużo powietrza, margines strony 20 px.
- **Jeden akcent.** Gość: Las (ciemna zieleń). Firma: Kobalt. Admin: Śliwka. Gość może w ustawieniach wybrać sobie Las, Kobalt, Glinę albo Śliwkę. Akcent znaczy „to jest główne” i „to jest wybrane”. Reszta jest spokojna.
- **Czerń atramentu** `--ink` dla wybranego chipa, wybranej części przełącznika i plusa.
- **Dwa kroje.** Archivo w tytułach (400–500, ciasno: `letter-spacing: -0.03em`), Plus Jakarta Sans we wszystkim innym.
- **Nadpis z danymi** nad tytułem: małe, rozstrzelone wersaliki („CZWARTEK, 18:24 · KAZIMIERZ”). Tylko prawdziwe dane, nigdy ozdobnik.
- **Pływający pasek** na dole: szkło, pigułka 62 px, soczewka, która płynie za palcem i pęcznieje po drodze. Pięć zakładek gościa: Odkrywaj, Mapa, Skanuj, Znajomi, Profil.
- **Awatar z pierścieniem punktów** w prawym górnym rogu i panel szybkich ustawień, który z niego wyrasta (profil, punkty z paskiem, Zapisane, Powiadomienia, Konto, Nagrody, Ustawienia, Ciemny, język).
- **Arkusze** z uchwytem, rogi 28 px, tytuł Archivo, główny przycisk na całą szerokość na dole. Powiadomienia zjeżdżają z góry.
- **Skaner i odbiór nagrody są ciemne**, z miętowymi narożnikami i linią skanu.
- **Rysunki kreską** (logo, trasa planera, krążek stojaka), które się same rysują. Logo „tapi” z pinezką.
- **Karta wydarzenia z kaflem daty**, lista lokali z kwadratowym zdjęciem i zakładką, karta oferty z licznikiem i **suwakiem „Przesuń”**, liczby w kafelkach, wykres słupkowy z zaokrąglonymi słupkami.
- **Ruch:** `cubic-bezier(0.16, 1, 0.3, 1)`, wejścia 0,4–0,7 s z lekkim schodkowaniem, sprężyna `(0.28, 1.4, 0.4, 1)` dla soczewki i przełączników. Zakładki zjeżdżają w bok w stronę, w którą się idzie.

## Co ulepszamy

1. **Nic niczego nie zasłania.** Awatar i strzałka mają swoje miejsce w nagłówku i chowają się w zwarty pasek przy przewijaniu. Tytuł, chipy i karty nigdy nie wchodzą pod nie. Lista kończy się nad paskiem.
2. **Większe litery.** Tytuł ekranu 36–44 px, tytuł sekcji 26 px, najważniejsza liczba ekranu 56–72 px. Tekst 15 px, drobny 13 px, nadpis 11 px. Mniejszych nie ma (w starym były 9 px).
3. **Prawdziwe zdjęcia** zamiast szarych gradientów. Bez zdjęcia: spokojne pole w kolorze miejsca z rysunkiem kategorii.
4. **Jeden ekran, jedna rzecz.** Najpierw to, po co się przyszło. Mniej małych napisów, mniej pigułek obok siebie, mniej ramek w ramkach.
5. **Płynne przejścia.** Karta rośnie w wizytówkę (zdjęcie i nazwa jadą razem), przycisk zmienia się w potwierdzenie, soczewka idzie za palcem 1:1, arkusz da się złapać w locie.
6. **Wibracja w chwili zdarzenia**, jedna na raz, z tabeli w `src/view/feel`.
7. **Bez emoji.** Ikony kreską 1,8 px z zaokrąglonymi końcami, z jednego zestawu.
8. **Nic nie udajemy.** Zmyślone liczby, rankingi i napisy ze starego szablonu znikają: ekran pokazuje dane z `api` albo spokojny pusty stan z jednym następnym krokiem.
9. **Ciemny motyw „Noc”** jest równie dopracowany jak papier.

## Miary

| Rzecz | Miara |
|---|---|
| margines strony / odstęp kart | 20 / 10 px |
| róg: arkusz / karta / przycisk / małe | 28 / 20 / 16 / 12 px, w środku róg = zewnętrzny − odstęp |
| przycisk główny | 56 px wysokości, 16 px/600, akcent, cień `--lift-button` |
| chip | 40 px, pole dotyku 44 px |
| pasek | 62 px, 12 px od brzegów |
| zdjęcie na liście | 72 × 84 px |

Kolory, kroje, miary i czasy są zmiennymi w `src/view/theme` pod starymi nazwami: `--paper --ink --sub --surf --hair --acc --acct --accl --soft --onacc`. Litery w kolorze akcentu to zawsze `--acct`, pole akcentu to `--acc`. W komponentach nie ma kolorów wpisanych na sztywno.

## Dotyk i dostępność

- Cele dotyku ≥ 44 px, główna rzecz w zasięgu kciuka.
- Naciśnięcie odpowiada w jednej klatce: `scale(0.97)` karty, `scale(0.94)` ikony.
- Ruszamy tylko `transform` i `opacity`. Szkło (rozmycie) mają wyłącznie pasek i soczewka, i tylko gdy telefon to udźwignie.
- `prefers-reduced-motion`: nic nie jeździ, wszystko pojawia się łagodnie.
- Kontrast tekstu ≥ 4,5 : 1 w obu motywach, 320 px szerokości i litery 130 % bez uciętych słów.
