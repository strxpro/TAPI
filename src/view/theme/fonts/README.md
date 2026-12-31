# TAPI Sans

Mona Sans (GitHub i Degarism Studio, licencja OFL 1.1, `OFL.txt`), wariant standardowy z osią szerokości 75–125 i grubości 200–900, przycięty do liter polskich, angielskich i włoskich. Licencja zastrzega nazwę „Mona” dla oryginału, dlatego przycięty krój ma własną.

Od nowa: `python3 cut.py "MonaSans[wdth,wght].ttf" tapi-sans.woff2` (fonttools, brotli). Skrypt robi dwie rzeczy poza przycinaniem: odstępy między parami liter są jedne dla wszystkich grubości (oszczędza 30 kB), a cyfry równej szerokości dostają zwykłe 0 i 1 zamiast „komputerowych”.
