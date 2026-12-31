# Dane: jak ekran czyta i zapisuje

Wszystko z jednego miejsca: `import { useQuery, useMutation, … } from '../../api'`. Nazwy metod, dane wejściowe i wyniki podpowiada TypeScript z `contract.ts`. Ekran nigdy nie woła `fetch`, `supabase`, `api.call` ani silnika pokazu.

Pamięć odpowiedzi, ponawianie, klucze powtórzeń, odświeżanie po zapisie i sesja dzieją się same. Nie trzymaj kopii danych w `useState`.

## Czytanie i cztery stany

```tsx
function Venue({ venueId }: { venueId: Id }) {
  const venue = useQuery('venues.get', { venueId });
  const problem = useProblem(venue.error);

  if (venue.status === 'loading') return <p>…</p>;                      // szkielet, nie kręciołek
  if (venue.status === 'error') return <button onClick={venue.refetch}>{problem?.title}</button>;
  return <h1>{venue.data.name}{venue.old && ' (z pamięci telefonu)'}</h1>;
}
```

| Stan | Skąd wiadomo | Co pokazać |
|---|---|---|
| ładowanie | `status === 'loading'` | miejsce na treść w docelowym rozmiarze |
| pusto | `status === 'ready'` i pusta lista | jedno zdanie i jeden następny krok |
| błąd | `status === 'error'` | `useProblem(error)`: `title`, `body`, `button`; ponowienie tylko gdy `retry` |
| bez sieci, są dane | `ready` i `old` | dane oraz dyskretne „bez sieci”; dla całej aplikacji `useOnline()` |

- `ready` z `error` znaczy: dane są, ostatnie odświeżenie się nie udało. Nie zasłaniaj danych błędem.
- `refreshing` nie jest ładowaniem. Nie migaj ekranem.
- Bez konta metoda dla konta daje od razu `error.code === 'not_signed_in'`, bez pytania serwera i bez arkusza. Pokaż zaproszenie z przyciskiem.
- Jasna odmowa (`not_found`, `not_allowed`…) usuwa stare dane i nie jest ponawiana. `offline` i `server` ponawiają się same, z rosnącą przerwą.
- Opcje: `{ enabled: false }` nie pyta · `{ keepPrevious: true }` zostawia stary wynik przy zmianie filtra · `{ staleMs }` (domyślnie 30 s).

## Odświeżanie co jakiś czas

Metody na żywo (rezerwacje, czat, skrzynka) mają `pollMs` w kontrakcie i pytają same, tylko gdy ekran jest widoczny. Inaczej: `useQuery('bookings.get', { bookingId }, { pollMs: 5_000 })`, `false` wyłącza. Własny `setInterval` jest zbędny.

## Listy po kawałku

```tsx
const venues = usePages('venues.list', { q });
venues.data?.items           // wszystkie wczytane strony jako jedna lista
venues.hasMore               // jest co doczytać
venues.loadMore()            // wołaj przed końcem listy, można kilka razy
venues.moreError             // następna strona nie przyszła: przycisk na dole, lista zostaje
```

## Zapisywanie

```tsx
const book = useMutation('bookings.create', { onSuccess: () => feel('zgoda') });
const problem = useProblem(book.error);

const send = async () => {
  const done = await book.run({ venueId, date, time, party, name });   // nigdy nie rzuca wyjątku
  if (done.ok) router.push('guest.booking', { bookingId: done.value.id });
};
<button disabled={book.busy} onClick={send} />
{problem?.fields.name}      {/* zdanie pod polem formularza */}
```

- Sukces pokazuj dopiero po `done.ok`. `done.error === null` = ktoś zamknął arkusz logowania: nic się nie stało, nic nie mów.
- Podwójne stuknięcie to jedno żądanie. Zapis nie ponawia się sam za plecami; „Spróbuj ponownie” woła `run` z **tymi samymi** danymi i niesie ten sam klucz, więc nic nie zrobi się dwa razy.
- Po zapisie odświeżają się wszystkie ekrany, których dotyczy (`invalidates` w kontrakcie). W pokazie odświeża się wszystko, co widać.

Zmiana widoczna od razu (serce, głos, przełącznik). Funkcja musi dać to samo zastosowana dwa razy, więc ustawiaj wartość, nie odwracaj jej:

```tsx
const save = useMutation('saves.set', {
  optimistic: (change, { id, saved }) =>
    change('venues.list', (page) => ({ ...page, items: page.items.map((v) => (v.id === id ? { ...v, saved } : v)) })),
});
```

Gdy serwer odmówi, zmiana cofa się sama. Nie używaj tego do punktów, kuponów, rezerwacji i pieniędzy: tam mówi tylko serwer.

Pytanie zadane przyciskiem („Nie wiem”, skan kuponu, nowy plan): `const ask = useAsk('venues.surprise'); await ask.run({ kinds })`. Wynik jak w `run`, bez pamięci.

## Konto w środku czynności

`useMutation` i `useAsk` same otwierają arkusz logowania albo regulaminu, a potem kończą to, co zaczęto. Ręcznie tylko wtedy, gdy konto jest potrzebne **przed** zapisem, np. żeby otworzyć formularz:

```tsx
const opened = await requireSession(() => sheets.open('book', { venueId }), 'booking');
```

`undefined` = zamknięto arkusz. Kto jest zalogowany: `useSession()?.me` (`undefined` = jeszcze nie wiadomo, `null` = nikt). Formularz logowania: `useSignIn(locale)`. Wyjście: `signOut()`.

## Zdjęcia, odliczanie, czas lokalu

```tsx
const { url, error } = useMedia(venue.cover?.ref);       // przykładowe i wysłane tak samo; dopóki null, kolor `cover.color`
const left = useCountdown(coupon.expiresAt);             // ms według zegara serwera, 0 = koniec
toUtc('2026-12-30', '19:00', zone)                       // '2026-12-30T18:00:00.000Z'
toVenueTime('2026-12-30T18:00:00.000Z', zone)            // { date: '2026-12-30', time: '19:00' }
venueToday(data.serverNow(), zone)                       // „dziś” w lokalu
isRealTime('2027-03-28', '02:30')                        // false: tej godziny zegar nie pokaże
```

Nie licz dat przez `new Date(rok, miesiąc, dzień)`: telefon może być w innej strefie. Do pokazywania służy `format()` z `i18n/core`. Wysłanie zdjęcia: `data.engine.media.upload(file, 'story')` w `try`, a dopiero potem metoda z otrzymanym `ref`.

## Wygląd zdjęcia, wycinek, kontakt

Odcień (`hue`), środek kadru (`focal`) i przybliżenie (`zoom`) liczą się same przy `media.upload`: przekaż dalej cały wynik, nie przepisuj pól. Właściciel może je poprawić w `biz.photos.setLook`, a odcień całego lokalu w `biz.venue.update` (`patch: { hue }`, `null` = z pierwszego zdjęcia; `hueChosen` mówi, czy wybrał go sam).

**Wycinek od właściciela.** Na iPhonie przytrzymuje się rzecz na zdjęciu, a potem wybiera „Kopiuj” albo „Udostępnij → Zachowaj obrazek”. Obie drogi prowadzą do tego samego:

```tsx
const got = await getPhoto({ from: 'clipboard', cut: true });   // albo from: 'library'
if (got.status !== 'photo') return;                             // 'empty' = w schowku nie ma obrazka
const { media } = data.engine;
const { ref, width, height } = await media.upload(got.file, 'cut');   // zdjęcie z tłem → invalid { photo: 'format' }
const at = await findCut(await media.url(photo.ref), await media.url(ref));   // z api/picture; null = rzecz z innego zdjęcia
await setLook.run({ venueId, photoId: photo.id, cut: { ref, width, height, ...(at && { at }) } });   // cut: null usuwa
```

Bez `at` rzecz staje przed oknem w zwykłym ustawieniu; inne podaje `pose`. `getPhoto` bez `cut: true` robi JPEG, czyli dokleja tło.

**E-wizytówki.** `venues.cards` daje je w kolejności, której nie wolno zmieniać ani niczym wyróżniać: najpierw otwarte, dalej codzienne losowanie. Obok stoi zdanie, skąd ta kolejność, i „Dane podaje lokal, zmienione …” z `updatedAt`. Nigdy „dane z Google”.

```tsx
await shareContact(card, { page: makeLink('venue', card.slug), note });   // kontakt do telefonu, plik .vcf
await shareImage(blob, fileNameOf(card.name));                            // obraz, np. relacja 1080 × 1920
await sharePdf(await pdfOf(blob, 'A5'), 'kod-na-szybe');                  // strona do druku: A5 albo A6 (feel/paper)
```

## Prawdziwe dane albo pokaz

Wybór zapada raz, przy starcie: serwer jest ustawiony i odpowie w 2,5 s → na żywo, inaczej pokaz ze znacznikiem (`engineInfo()`). Telefon, który już rozmawiał z tym serwerem, zostaje przy nim także bez sieci i pokazuje ostatnie odpowiedzi, nigdy przykłady. `switchEngine('live' | 'demo')` uruchamia widok od nowa. Sesja leży w sejfie telefonu, reszta w zwykłej pamięci i znika, gdy zmienia się osoba. Cudzych rzeczy (czat, goście lokalu, panel admina) na telefonie nie zapisujemy.

Podłączenie w `main.tsx`: `const api = await startApi({ demo: createDemo })`, potem `startShell({ api, features, onSessionNeeded })`.
