# Prawdziwe lokale (Skoczów, Kraków, Santa Teresa Gallura)

Pliki robi `python3 tools/lokale.py <folder z danymi>`; ręcznie zmieniaj tylko dane albo narzędzie.

- `<miasto>.json`: co wiemy o każdym lokalu: źródła z datą, godziny albo zdanie zamiast nich, menu z uwagą, skąd są ceny. Ten sam plik wczytuje panel.
- `<miasto>/`: zdjęcia AVIF, 10–14 kB. Jedno na lokal; Zamkowa ma wszystkie swoje, bo właściciel dał je z własnego projektu.
- `spis.ts`: miejscowości, które zna pokaz, i okoliczne, którym je pokazuje.

**Zdjęcia.** `kind: mood` = zdjęcie poglądowe z Pexels (licencja Pexels), autor i adres stoją przy każdym w JSON i w aplikacji pod dużym zdjęciem. `kind: render` = wizualizacja albo grafika 3D od lokalu. Nie bierzemy zdjęć ze stron lokali, z Google ani z serwisów z opiniami.

**Lokale nie są w TAPI.** Nie mają punktów, nagród, stolików, relacji ani ocen i nigdzie ich nie udajemy. `alcohol: true`: lokal jest na liście, na mapie i w szukaniu, ale nigdy w polecanych, losowaniu, planie ani reklamie. Położenie: © OpenStreetMap.
