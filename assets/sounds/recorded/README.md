# Nagrania

Siedem dźwięków zrobionych w ElevenLabs (model `eleven_text_to_sound_v3`, 31.12.2026), w oryginale. `node assets/sounds/make.mjs --recorded` przycina je, wyrównuje głośność i zapisuje dla telefonu (`assets/sounds/*.wav`) oraz dla przeglądarki (`src/view/feel/recorded.ts`). Miejsca cięcia są w `make.mjs`.

| Plik | O co poproszono |
|---|---|
| `ice` | Thin sheet of ice cracking, then shattering into small glassy pieces, crisp, bright, close-mic, dry |
| `crack` | Single small crack running through thin ice, crisp snap, close-mic, dry |
| `stamp` | Rubber stamp pressed firmly onto a paper card on a wooden table, solid satisfying thump, close-mic, dry |
| `coin` | Two quick bright marimba notes going up, warm wooden coin pickup, dry |
| `success` | Joyful short success chime, kalimba and soft bells, rising major chord, warm, clean |
| `error` | Two soft low wooden marimba notes going down, gentle polite refusal, dry |
| `swoosh` | Quick light whoosh of a sheet of paper sliding past, airy, soft, dry |

Przed sprzedażą aplikacji sprawdź licencję planu, na którym powstały: darmowy plan może nie obejmować użycia komercyjnego. Bez nagrań zostają te same nazwy liczone w `src/bridge/synth.ts`: wystarczy opróżnić listę `RECORDED`.
