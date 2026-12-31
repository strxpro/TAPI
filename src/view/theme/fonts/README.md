# TAPI Sans

Mona Sans (GitHub i Degarism Studio, licencja OFL 1.1, `OFL.txt`), przycięty do liter polskich, angielskich i włoskich. Licencja zastrzega nazwę „Mona” dla oryginału, dlatego przycięty krój ma własną.

Cztery stałe pliki, po jednym na grubość (560, 700, 800, 900), wszystkie o jednej szerokości liter: 96 na osi 75–125 oryginału. Osi nie ma, więc żaden ekran nie rozciągnie ani nie ścieśni liter. Które wagi CSS bierze który plik: `../fonts.ts`.

Od nowa: `python3 cut.py "MonaSans[wdth,wght].ttf" .` (fonttools, brotli; oryginał z repozytorium google/fonts, `ofl/monasans`). Skrypt robi dwie rzeczy poza przycinaniem: cyfry równej szerokości dostają zwykłe 0 i 1 zamiast „komputerowych”, a odstępy między parami liter są zaokrąglone do 4/1000 firetu, bo ważyły tyle co litery.
