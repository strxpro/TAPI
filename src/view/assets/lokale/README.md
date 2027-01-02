# Prawdziwe lokale (Skoczów, Kraków, Santa Teresa Gallura)

Pliki robi `python3 tools/lokale.py <folder z danymi> [miasto …]`; ręcznie zmieniaj tylko dane albo narzędzie. Z nazwą miasta rusza tylko to miasto.

- `<miasto>.json`: co wiemy o każdym lokalu: źródła z datą, godziny albo zdanie zamiast nich, menu z uwagą, skąd są ceny. `seasons` to godziny w innych miesiącach. Ten sam plik wczytuje panel, razem ze zdjęciami i logo.
- `<miasto>/`: **jedno zdjęcie główne na lokal**, AVIF, 10–22 kB. Jest w pliku aplikacji (`inside: true`), więc działa bez sieci.
- `assets/foto/<miasto>/`: cała galeria, zdjęcia dań i logo, każde pod swoim `ref`. Główne zdjęcie i logo też tu leżą, bo lokal dodany z pliku w panelu nie ma niczego w aplikacji. `tools/preview.mjs` kładzie je na wgrywanej stronie pod `/foto/`, a aplikacja bierze je z adresu w `src/view/config/foto.ts`. Bez sieci galeria ma samo zdjęcie główne, a danie pokazuje swoją wyciętą rzecz.
- `spis.ts`: miejscowości, które zna pokaz. Okoliczne dostają lokale najbliższej z nich same.

**Skąd zdjęcie** (`kind`), zawsze widać pod dużym zdjęciem:

| `kind` | co to jest | podpis |
|---|---|---|
| `place` | prawdziwe zdjęcie tego miejsca albo jego ulicy i placu, Wikimedia Commons, wolna licencja | co widać, autor, licencja, strona zdjęcia |
| `mood` | zdjęcie poglądowe: Pexels (licencja Pexels) albo danie z Commons | „zdjęcie poglądowe”, autor, strona zdjęcia |
| `render` | wizualizacja albo grafika 3D od lokalu (dziś tylko Zamkowa, za zgodą właściciela) | „grafika 3D dania” |

Zdjęcie dania pokazuje dokładnie to danie, nie podobne. Nie bierzemy zdjęć ze stron lokali, z Google, z Facebooka ani z serwisów z opiniami; jak o nie poprosić, mówi `docs/ZGODY-NA-ZDJECIA.md`.

**Lokale nie są w TAPI.** Nie mają punktów, nagród, stolików, relacji ani ocen i nigdzie ich nie udajemy. `alcohol: true`: lokal jest na liście, na mapie i w szukaniu, ale nigdy w polecanych, losowaniu, planie ani reklamie. Położenie: © OpenStreetMap.

**Miejsca za darmo** tych miejscowości (rynek, park, taras, spacer nad wodą) są w `src/view/api/demo/seed/spots-towns.ts` i w migracji `0068`. Nazwy i położenie: © autorzy OpenStreetMap, licencja ODbL, podpis jak na mapie. Godzin i cen, których nie sprawdziliśmy, nie podajemy.
