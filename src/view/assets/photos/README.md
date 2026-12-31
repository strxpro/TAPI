# Zdjęcia przykładowe

26 zdjęć, 10 rzeczy wyciętych ze zdjęć (`wycinek-…`, przezroczyste tło) i 10 rzeczy do kategorii i pustych miejsc (`rzecz-…`). Razem 1.4 MB, limit 1,7 MB. Każdy obejrzany na jasnym i na ciemnym tle.

- `photos.json`: lista zdjęć (`id`, plik, wymiary, temat, kolor, `hue`: odcień policzony przez `src/view/api/tint.ts`, `focal`: punkt, który zostaje przy cięciu, `cut`: rzecz przed oknem) i rzeczy (`things`).
- `outlines.json`: obrysy rzeczy i wycinków jako ścieżki SVG w wymiarach pliku. Do pustych miejsc „tu wkleisz swoje”.
- `placeholders.json`: rozmyte miniatury 24 px jako data URI, klucz = `id`.

W kodzie: `<Okno picture="burger-1" />` bierze wycinek samo, rzeczy są w `THINGS` w `src/view/kit/samples.ts`. Dwa lokale nie mają wycinka (Wieloryb, Hortensja), a Ulep nie ma żadnego zdjęcia: tak ma być, żeby było widać, jak wygląda okno bez nich.

Licencja: [Pexels License](https://www.pexels.com/license/): bezpłatne użycie, także komercyjne, bez obowiązku podpisu. Nie wolno sprzedawać niezmienionych zdjęć ani sugerować, że widoczne osoby lub marki polecają TAPI.

Zdjęcia przykładowych lokali **nie przedstawiają prawdziwych lokali w Krakowie**. Zdjęcia miasta pokazują Kraków.

Co zmienione: wszystkie przycięte i zmniejszone, część ma lekko zmienioną jasność i nasycenie. Wycinki mają usunięte tło i oczyszczone brzegi. W `wycinek-burger` domalowany kawałek rękawa pod talerzem, w `wycinek-plyta` etykieta w kolorze TAPI, w `wycinek-ramen` wyczyszczone drewno przy misce, w `rzecz-ksiazki` skrócony stos.

| Plik | Co na nim jest | Wymiary | Waga | Źródło |
|---|---|---|---|---|
| kawiarnia-1.webp | Zielona boazeria, dwie lampy i marmurowy stolik w kawiarni | 823 × 1289 | 66 KB | https://www.pexels.com/photo/13959380/ |
| kawiarnia-2.webp | Serduszko w mleku, różowa filiżanka z góry | 640 × 647 | 22 KB | https://www.pexels.com/photo/36094445/ |
| piekarnia-1.webp | Bułki cynamonowe na blasze, z góry | 960 × 970 | 51 KB | https://www.pexels.com/photo/35968816/ |
| wieczor-1.webp | Świece i różowe hortensje na stole | 960 × 1354 | 48 KB | https://www.pexels.com/photo/35981643/ |
| ramen-1.webp | Ramen z jajkiem na pomarańczowym stole, z góry | 1000 × 987 | 51 KB | https://www.pexels.com/photo/36511368/ |
| pizza-1.webp | Pizzerka w czerwonej chustce podrzuca ciasto | 960 × 1382 | 56 KB | https://www.pexels.com/photo/41049112/ |
| pizza-2.webp | Pizza neapolitańska wyjęta z pieca | 660 × 825 | 29 KB | https://www.pexels.com/photo/13946695/ |
| lody-1.webp | Lody w wafelku na tle błękitu | 900 × 1202 | 23 KB | https://www.pexels.com/photo/9227762/ |
| winyle-1.webp | Skrzynki pełne płyt pod turkusową ścianą | 823 × 858 | 62 KB | https://www.pexels.com/photo/13125962/ |
| ksiazki-1.webp | Wysoka, jasna księgarnia ze złotymi lampami | 772 × 780 | 68 KB | https://www.pexels.com/photo/3952071/ |
| ksiazki-2.webp | Miodowa kanapa i regały w księgarni | 542 × 677 | 33 KB | https://www.pexels.com/photo/30574285/ |
| burger-1.webp | Burger na talerzu niesionym na dłoni, żółte tło | 1000 × 1438 | 43 KB | https://www.pexels.com/photo/16767766/ |
| burger-2.webp | Burger z frytkami na czerwonym tle | 583 × 729 | 26 KB | https://www.pexels.com/photo/16767767/ |
| ogrod-1.webp | Ogród z lampkami: białe krzesła i fioletowe kwiaty | 806 × 1209 | 67 KB | https://www.pexels.com/photo/29190252/ |
| ogrod-2.webp | Stoliki w ogrodzie pod girlandą światełek | 514 × 643 | 31 KB | https://www.pexels.com/photo/9843184/ |
| scena-1.webp | Mikrofon w różowych i fioletowych światłach sceny | 1000 × 1010 | 33 KB | https://www.pexels.com/photo/4269570/ |
| scena-2.webp | Zespół jazzowy na małej scenie | 720 × 900 | 17 KB | https://www.pexels.com/photo/9419224/ |
| wydarzenie-targ.webp | Warzywa i pomidorki w kilku kolorach na straganie | 433 × 483 | 42 KB | https://www.pexels.com/photo/31979013/ |
| wydarzenie-film.webp | Rzędy czerwonych foteli w kinie | 640 × 647 | 21 KB | https://www.pexels.com/photo/7991582/ |
| oferta-lemoniada.webp | Lemoniada z cytryną i miętą w wysokiej szklance | 640 × 826 | 20 KB | https://www.pexels.com/photo/27548800/ |
| oferta-ciasto.webp | Sernik z sosem truskawkowym w ostrym słońcu | 640 × 802 | 25 KB | https://www.pexels.com/photo/33980034/ |
| miasto-mariacki.webp | Kościół Mariacki na Rynku Głównym w Krakowie | 480 × 591 | 26 KB | https://www.pexels.com/photo/46273/ |
| miasto-wawel.webp | Katedra na Wawelu | 433 × 534 | 25 KB | https://www.pexels.com/photo/4552456/ |
| miasto-wisla.webp | Łabędzie na Wiśle w Krakowie po zachodzie słońca | 480 × 593 | 22 KB | https://www.pexels.com/photo/37115347/ |
| miasto-panorama.webp | Zachód słońca i balon widokowy nad Krakowem | 600 × 741 | 10 KB | https://www.pexels.com/photo/37569463/ |
| miasto-florianska.webp | Ulica Floriańska w Krakowie rano, latarnia i wieże Mariackie | 560 × 694 | 18 KB | https://www.pexels.com/photo/971512/ |
| wycinek-kawa.webp | Filiżanka kawy z góry | 600 × 573 | 25 KB | https://www.pexels.com/photo/544113/ |
| wycinek-croissanty.webp | Dwa croissanty | 700 × 497 | 32 KB | https://www.pexels.com/photo/5436438/ |
| wycinek-swieca.webp | Świeca na mosiężnym kole | 342 × 620 | 19 KB | https://www.pexels.com/photo/8085960/ |
| wycinek-ramen.webp | Miska ramenu z łyżką | 760 × 607 | 32 KB | https://www.pexels.com/photo/36511368/ |
| wycinek-pizza.webp | Pizza z góry | 632 × 640 | 42 KB | https://www.pexels.com/photo/19260786/ |
| wycinek-lody.webp | Lody w rożku, w ręce | 542 × 634 | 20 KB | https://www.pexels.com/photo/9227762/ |
| wycinek-plyta.webp | Płyta winylowa | 640 × 639 | 30 KB | https://www.pexels.com/photo/3391925/ |
| wycinek-burger.webp | Burger na talerzu, w ręce | 768 × 860 | 36 KB | https://www.pexels.com/photo/16767766/ |
| wycinek-trabka.webp | Złota trąbka | 720 × 448 | 38 KB | https://www.pexels.com/photo/12266889/ |
| wycinek-lemoniada.webp | Szklanka lemoniady | 243 × 520 | 15 KB | https://www.pexels.com/photo/27548800/ |
| rzecz-lody.webp | Rożek z kilkoma gałkami lodów | 347 × 460 | 18 KB | https://www.pexels.com/photo/38947720/ |
| rzecz-kawa.webp | Cappuccino w błękitnej filiżance | 420 × 299 | 10 KB | https://www.pexels.com/photo/1714950/ |
| rzecz-burger.webp | Wysoki burger z czterema kotletami | 362 × 400 | 25 KB | https://www.pexels.com/photo/12325114/ |
| rzecz-latarnia.webp | Zapalona latarnia naftowa | 219 × 480 | 17 KB | https://www.pexels.com/photo/3163880/ |
| rzecz-ksiazki.webp | Wieża książek na stołku | 248 × 520 | 13 KB | https://www.pexels.com/photo/7034645/ |
| rzecz-mariacki.webp | Wieże kościoła Mariackiego | 253 × 520 | 24 KB | https://www.pexels.com/photo/46273/ |
| rzecz-hortensje.webp | Bukiet hortensji | 393 × 440 | 24 KB | https://www.pexels.com/photo/36186130/ |
| rzecz-rower.webp | Zielony rower miejski | 420 × 259 | 29 KB | https://www.pexels.com/photo/6630622/ |
| rzecz-tort.webp | Kawałek tęczowego tortu | 440 × 299 | 20 KB | https://www.pexels.com/photo/22674098/ |
| rzecz-kapelusz.webp | Słomkowy kapelusz | 220 × 174 | 8 KB | https://www.pexels.com/photo/4394267/ |

Nazwy ze szkicu, z którego pochodzi wygląd: `f-mlask`, `w-mlask` → `wycinek-burger`, `burger-1`; `f-siorb` → `wycinek-ramen`; `f-galgan` → `wycinek-lody`; `f-kromus` → `wycinek-croissanty`; `c-kawa`, `c-pizza`, `c-swieca`, `c-winyl`, `c-trabka` → `wycinek-kawa`, `-pizza`, `-swieca`, `-plyta`, `-trabka`; `c-capp` → `rzecz-kawa`; `c-burger`, `c-lody`, `c-latarnia`, `c-ksiazki`, `c-mariacki`, `c-rower`, `c-kapelusz` → `rzecz-…`; `c-hortensja` → `rzecz-hortensje`; `c-ciasto` → `rzecz-tort`; `p-ogrod`, `p-scena`, `p-wisla` → `ogrod-2`, `scena-2`, `miasto-wisla`.
