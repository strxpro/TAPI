# Mapy zapisane w aplikacji

`wytnij.py` wycina środek miejscowości z mapy świata Protomaps (dane OpenStreetMap, licencja ODbL: na mapie zawsze stoi „© OpenStreetMap”), upraszcza ją i zapisuje jako tekst w `src/view/assets/mapy/`. Czyta z sieci tylko potrzebne kawałki, około 2 MB na miejscowość. Dookoła środka dokłada kilka kilometrów samej wody, zieleni i głównych dróg (`around`), żeby mapa po oddaleniu nie kończyła się linią; domy przy brzegu wycinka rzedną.

```
python3 -m venv /tmp/mapy && /tmp/mapy/bin/pip install pmtiles mapbox-vector-tile shapely numpy
/tmp/mapy/bin/python tools/mapy/wytnij.py pl-skoczow --source=https://build.protomaps.com/RRRRMMDD.pmtiles
```

- Co i jak daleko wyciąć: `miejscowosci.py` (środek, zasięg na zachód, północ, wschód i południe w km).
- Nowa miejscowość: wpis tam, linijka w `src/view/map/minis.ts` i w `src/view/map/cities.ts`, potem `npm test -- view/map` i `node tools/waga.mjs`.
- Wydanie z danego dnia leży na build.protomaps.com kilka dni; weź najnowsze.
