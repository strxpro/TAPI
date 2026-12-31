# Czat: jak zbudować ekran

Silnik robi wszystko oprócz wyglądu: pyta o nowe, wysyła po kolei, czeka na zasięg, pamięta zaczęty tekst, łączy to, co napisałem, z tym, co przyszło. Ekran dostaje gotową listę i kilka funkcji.

| Szukasz | Jest w |
|---|---|
| zasad: kto co widzi, kiedy znika, jakie limity | `docs/KONTRAKT.md`, „Rozmowa” |
| typów | `src/view/api/contract.ts`, część „conversations” |
| liczb i nazw (reakcje, kolory, naklejki) | `src/view/config/business.ts`: `TALK`, `REACTIONS`, `TALK_THEMES`, `TALK_SIGNS`, `TALK_EFFECTS`, `STICKERS` |
| najmniejszego działającego ekranu | `tests/e2e/talk/page.tsx` |

## Najkrótszy ekran

```tsx
import { useMedia, useProblem, useTalk, useTalkDraft, type TalkEvent, type TalkItem } from '../../api';

export function Conversation({ talkId, active }: { talkId: string; active: boolean }) {
  const onEvent = (event: TalkEvent) => {
    if (event.type === 'came') feel('przyszlo');
    if (event.type === 'effect') play(event.effect);
  };
  const talk = useTalk(talkId, { active, onEvent });
  const problem = useProblem(talk.error);
  if (talk.status === 'loading') return <Skeleton />;
  if (talk.status === 'error') return <button onClick={talk.retry}>{problem?.title}</button>;
  return (
    <>
      <ol>{talk.items.map((item) => <Bubble key={item.key} item={item} />)}</ol>
      <Field talkId={talkId} onSend={(text) => talk.send({ type: 'text', text })} />
    </>
  );
}

function Bubble({ item }: { item: TalkItem }) {
  const { content } = item.message;
  // The address from the server is asked for only when there is no file in this phone.
  const media = useMedia(content.type === 'photo' && !item.file ? content.photo.ref : null);
  if (content.type === 'photo') return <img src={item.file ?? media.url ?? undefined} alt={content.text ?? ''} />;
  if (content.type === 'text') return <p>{content.text}</p>;
  return null;
}

/** On its own, so that a key does not draw the whole conversation again. */
function Field({ talkId, onSend }: { talkId: string; onSend: (text: string) => void }) {
  const [text, write] = useTalkDraft(talkId);
  return (
    <form onSubmit={(event) => { event.preventDefault(); onSend(text); write(''); }}>
      <input value={text} onChange={(event) => write(event.target.value)} />
    </form>
  );
}
```

`active: false`, gdy ekran jest pod innym ekranem albo jeszcze wjeżdża. Rysuje się wtedy normalnie, ale o nic nie pyta i niczego nie oznacza jako przeczytane.

`Bubble` owiń w `memo`. Silnik oddaje ten sam obiekt `item`, dopóki nic się w nim nie zmieniło, więc przy nowej wiadomości rysuje się jeden dymek, a nie sto.

## Skąd się wchodzi

| Skąd | Co wołać |
|---|---|
| lista rozmów | `usePages('talks.list')`. Kolejność gotowa: przypięte, potem najnowsze. `useUnsent(id)` mówi, że coś jeszcze nie wyszło. |
| „Napisz” przy znajomym | `useMutation('talks.openPair').run({ personId })` → `value.id` |
| nowa ekipa | `useMutation('talks.create').run({ name, personIds, sign, theme })` |
| link `/c/<kod>` | `useQuery('talks.preview', { code })`, po zgodzie `talks.join` |
| link do wieczoru `/p/<kod>` | jak dotąd `invites.preview` i `rooms.join`. `talkId` = `roomId` |
| powiadomienie | `AppLink` `{ to: 'talk', talkId }` |

Link do wysłania: `makeLink('crew', talk.code)`.

## Co stoi na ekranie

`talk.items` idą od najstarszej do najnowszej, moje niewysłane są na końcu.

| Pole | Co z nim zrobić |
|---|---|
| `key` | klucz Reacta. Nie zmienia się po potwierdzeniu, więc dymek nie skacze |
| `message` | treść, autor, cytat, reakcje. Moje zmiany są już naniesione |
| `state` | `waiting`: blado albo z zegarkiem. `failed`: „Ponów” i „Usuń” |
| `error` | powód przy `failed`: `useProblem(item.error)`. `null`: osoba zamknęła okno logowania albo minęła doba |
| `file` | mój plik z tego telefonu. Pokazuj go zamiast `useMedia`, także po wysłaniu, inaczej zdjęcie mrugnie |
| `day` | nowy dzień: data nad dymkiem |
| `firstNew` | linia „nowe” nad dymkiem |
| `above`, `below` | ten sam blok co sąsiad: sklej rogi, awatar tylko przy ostatnim |
| `readBy` | osoby, które doczytały dokładnie dotąd: małe awatary pod dymkiem |

Reszta z `useTalk`:

| | |
|---|---|
| `talk` | nazwa, kolor (`theme`), ludzie, przypięta (`pin`), `can`. Przy `can.write: false` schowaj pole i powiedz dlaczego (`closed`) |
| `doing` | kto teraz pisze albo nagrywa |
| `old` | brak zasięgu: powiedz to, ale nie blokuj pisania |
| `hasOlder`, `loadOlder()`, `loadingOlder`, `olderError` | starsze przy przewijaniu w górę. Po dołożeniu utrzymaj miejsce, w którym ktoś czyta |
| `find(messageId)` | stuknięcie w cytat albo w przypiętą: doczytuje i oddaje `key`. `null` = za daleko, żeby doczytywać |
| `seen(no)` | wołaj z `no` najnowszej wiadomości, którą naprawdę widać. Ktoś, kto czyta starsze, nie przeczytał nowych |

Pomocnicy: `tally(reactions)` liczy reakcje, `mentionsIn(text, mentions)` tnie tekst na zwykły i wzmianki, `readersOf(message, reads, people)` daje listę „przeczytali”, `wordsOf(content)` jedną linię do cytatu.

Nieznany rodzaj wiadomości: neutralna linia, nigdy błąd. Serwer może być nowszy niż aplikacja.

## Wysyłanie

`send(co, { replyTo, effect, mentions })`. Dymek stoi od razu, także w piwnicy. Oddaje `key` nowego dymku albo `null` przy pustym tekście.

| Co | Skąd wziąć | `send(…)` |
|---|---|---|
| tekst | pole | `{ type: 'text', text }` |
| zdjęcie | `getPhoto` z mostu | `{ type: 'photo', file, width, height, text }` |
| głosówka | `useRecorder`, niżej | `{ type: 'voice', file, seconds, wave }` |
| lokal | lista lokali | `{ type: 'venue', venue }` |
| plan | `plans.mine` | `{ type: 'plan', plan }` |
| ankieta „Dokąd?” | lokale lub tekst | `{ type: 'poll', topic: 'where', many, options: [{ venue }, { text }] }` |
| ankieta „Kiedy?” | chwile | `{ type: 'poll', topic: 'when', many, options: [{ at }] }` |
| własne pytanie | | `{ type: 'poll', topic: 'own', question, many, options: [{ text }] }` |
| „Będę za 15 min” | | `{ type: 'eta', arriveAt, venue }`, chwila z `data.serverNow()` + 15 min |
| „Jestem tu” | lokal po stuknięciu albo punkt z mapy | `{ type: 'here', venue }` albo `{ type: 'here', point }` |
| naklejka | `STICKERS`, `talks.stickers` | `{ type: 'sticker', key }` albo `{ type: 'sticker', venue }` |
| losowanie | miejsca albo ludzie z rozmowy | `{ type: 'draw', venues }` albo `{ type: 'draw', people }` |

Podajesz całe obiekty (lokal, osobę, plan), nie same numery: dymek musi się narysować, zanim serwer się odezwie.

**Głosówka.** Wszystko w `src/view/feel/voice.ts`, działający przykład w `tests/e2e/bridge/voice.tsx`.

- Rysuj mikrofon tylko, gdy `boot.can.voice`. Pierwsze `start()` pokazuje pytanie systemu, więc wcześniej powiedz, po co mikrofon.
- `useRecorder({ onMoment, onEnd })` daje `state`, `start()`, `stop()`, `cancel()`. „Nagrywam” pokaż dopiero przy `state === 'recording'`.
- `onMoment({ level, seconds })` przychodzi 12 razy na sekundę: pisz do `ref`, nie do stanu. Po minucie nagranie kończy się samo.
- `onEnd(end)`: przy `recorded` wołaj `talk.send({ type: 'voice', ...end })`. Gdy `end.ending === 'interrupted'` (telefon, blokada ekranu), najpierw zapytaj. W pozostałych przypadkach `voiceWords(end)` oddaje gotowe zdanie albo `null`.
- Wibrację startu zagraj przed `start()`: iPhone nie wibruje, gdy nagrywa.
- `usePlayer(item.key)`: `toggle(adres)`, `seek(sekundy)`, `nextRate()` (1, 1,5, 2, zapamiętane), `state`, `at`. Długość bierz z `voice.seconds`. Adres: `item.file` albo `useMedia(voice.ref).url`. `player.stop()` przy wyjściu z rozmowy, `player.onEnd(key)` mówi, kiedy puścić następną.

**Wynik losowania.** Do odpowiedzi serwera `draw.winner` to `null`: niech się kręci, ale nie wolno pokazać wyniku. Zatrzymaj na `winner`, gdy przyjdzie zdarzenie `draw`.

**Na wysłanych**

| | |
|---|---|
| `react(id, key)` | `null` zdejmuje |
| `edit(id, text, mentions)` | przez 15 minut od `message.at`, licz z `data.serverNow()` |
| `remove(id)` | swoje |
| `vote(id, optionIds)` | cała moja odpowiedź. `[]` cofa |
| `closePoll(id)` | gdy `poll.canClose` |
| `setEta(id, arriveAt)` | `null` = „Jestem” |
| `change('talks.pin', { messageId })` | tak samo `talks.update`, `talks.setPrefs`, `talks.addPeople`, `talks.removePerson`, `talks.renewCode` |

Zmianę widać od razu. Każda funkcja oddaje `{ ok: true, value }` albo `{ ok: false, error }`. Przy odmowie ekran sam wraca do poprzedniego stanu, zostaje powiedzieć dlaczego. `error: null` = osoba zamknęła okno logowania, nic nie mów. Na `item.state !== 'sent'` tych funkcji nie wołaj.

`talks.leave` nie wraca do rozmowy, więc idzie zwykłym `useMutation`, a potem zamknij ekran.

## Bez zasięgu

Nic nie trzeba robić. Tekst, naklejka, ankieta i reszta bez pliku czekają, także po zamknięciu aplikacji, i wychodzą po kolei, każda raz. Zdjęcie i głosówka czekają, dopóki aplikacja żyje. Po dobie wiadomość zmienia się w `failed`: nikt nie wie, czy doszła, więc decyduje osoba. Wylogowanie kasuje wszystko z telefonu.

Reakcje, głosy i edycje nie czekają: bez zasięgu odmawiają od razu.

## Zdarzenia: ruch i wibracje

`onEvent` dostaje każde zdarzenie raz i tylko w otwartej rozmowie. Do narysowania listy nie są potrzebne.

| Zdarzenie | Kiedy | Propozycja wibracji |
|---|---|---|
| `came` | ktoś napisał | `przyszlo` |
| `sent` | moja doszła | `poszlo`, a przy naklejce `naklejka` |
| `failed` | nie wyszła | `odmowa` |
| `effect` | zagraj efekt. Mój od razu przy wysłaniu, cudzy, gdy przyjdzie | `glosno` przy `loud`, `mgla` przy `whisper`, `konfetti` przy konfetti, `rozped` przy reszcie |
| `reaction` | ktoś zareagował | `reakcja` |
| `draw` | jest wynik: kręć i zatrzymaj na `winner` | `losowanie`: tyka coraz wolniej, wynik pokaż po `DRAW_MS` (`src/view/feel/patterns.ts`) |
| `pollClosed` | ankieta zamknięta | `stempel` |
| `arrived` | ktoś jest na miejscu | `zgoda` |
| `gone` | nie ma mnie już w tej rozmowie: zamknij ekran i powiedz | `cofnij` |

Otwierając rozmowę, zawołaj `notify.clear(talkId)` z mostu: zdejmie z ekranu blokady tylko jej powiadomienia. Jedna chwila = jedna wibracja: gdy przychodzi wiadomość z efektem, zagraj efekt, bez `przyszlo`.

Po otwarciu nie ma serii wibracji za wszystko, co przyszło wcześniej: silnik oddaje tylko najnowszy efekt i najnowsze losowanie z nieprzeczytanych. To, co robi palec (przytrzymanie, wybór reakcji, przeciągnięcie do odpowiedzi, start nagrywania), ekran czuje sam, w chwili dotyku.

## Dostępność

- Reakcja, kolor, znak, efekt i naklejka mają nazwę w trzech językach w `business.ts`. Rysunek bez nazwy jest niewidzialny dla czytnika.
- Efekt przy `prefers-reduced-motion`: sama zmiana koloru albo nic. Treść musi być czytelna bez efektu.
- Kolor rozmowy nie jest jedyną informacją: mówią też nazwa i zdjęcie.
- „Jestem tu” zawsze pyta przed wysłaniem i mówi, że punkt zniknie po 24 godzinach.

## Karty, dalej, szukanie, zdjęcia

| Co | Jak |
|---|---|
| wyślij wydarzenie, ofertę, moją rezerwację | `send({ type: 'event', eventId })`, `{ type: 'offer', offerId }`, `{ type: 'booking', bookingId }` |
| pokaż kartę | `content.event`, `content.offer`, `content.booking`. `null` albo `state` inny niż dobry: karta zostaje i mówi, że już nieaktualne |
| odpowiedź na relację | `content.type === 'moment'`: cytat z `content.moment` nad słowami albo reakcją. Wysyła ją `moments.reply` i `moments.react`, nie `talks.send`. `gone: true`: relacji już nie ma, zostają same słowa, bez powodu |
| podaj dalej | przycisk tylko przy `canForward(message)`, potem `useMutation('talks.forward').run({ talkId, messageId, to })`. Do `TALK.forwardTo` rozmów naraz |
| „podane dalej” | `message.forwarded` |
| szukaj | `usePages('talks.search', { talkId, text })` od `TALK.searchMin` liter. Podświetlenie: `highlight` z `src/view/api` |
| skok do znalezionej | najpierw `find(id)`. Gdy odda `null`: `talks.around` i osobny podgląd z sąsiednimi wiadomościami |
| wszystkie zdjęcia | `usePages('talks.photos', { talkId })`, adres pliku przez `useMedia` |
| idę do ciebie | `friends.comeOver` przy osobie z `friends.here`. Odmowa `expired`: już jej tam nie ma, odśwież |
| liczba na zakładce | `friends.badge`: `talks` + `asks`, mocniejsza przy `called`. `groupAsks` i `capsules` stoją przy swoich działach |
| przyjęcie do grupy | powiadomienie `group_accepted` prowadzi prosto do rozmowy i znika, gdy ktoś ją otworzy |

Do zrobienia przy nowym ekranie: adresy w `src/view/shell/deeplinks.ts`. Dziś `talk` otwiera ekran wieczoru, a link `/c/<kod>` zakładkę Znajomi. Potrzebny jest jeden ekran na wszystkie rodzaje (`talkId` wystarcza, wieczór ma ten sam numer co pokój) i zaproszenie do ekipy z `talks.preview`. Kto już jest w ekipie, dostaje z `talks.join` tę samą rozmowę.

## Kto robi resztę silnika

Trzy części, żaden plik nie jest wspólny. Każda dopisuje metodę i w tym samym commicie skreśla ją ze swojej listy.

| Część | Pliki | Co |
|---|---|---|
| **Baza** | `supabase/migrations/0019…`, `supabase/tests/`, `tests/backend/`, `src/view/api/building.ts` | tabele i funkcje `api_talks_*`, wieczory jako widok na to samo, `edge_push_take` z polem `silent`, magazyn na `talk`, `talk_picture` i głosówki, zegar, eksport, usunięcie konta, zgłoszenia |
| **Pokaz** | `src/view/api/demo/` | obsługa 26 metod, przykładowe rozmowy, `uploadVoice` w pamięci, testy |
| **Most i push** | `src/bridge/`, `src/native/`, `src/view/feel/`, `src/view/api/live.ts` (tylko `uploadVoice`), `supabase/functions/`, `app.json`, `web/` | nagrywanie z falą, wibracje czatu, zdejmowanie powiadomień jednej rozmowy, cichy push, link `/c/<kod>` w aplikacji i na stronie |

**Umowy między częściami**

1. Głosówka: most oddaje `{ file: Blob, seconds, wave }`. `seconds` to 1–60, `wave` to `TALK.waveBars` liczb 0–100, plik m4a (telefon) albo webm (przeglądarka), do `TALK.voiceBytes`.
2. Ścieżka głosówki: `private/talk/<losowe>.m4a` albo `.webm`, ten sam kubełek i te same zasady co zdjęcie z rozmowy. Baza rozszerza dozwolone typy i nazwy, most tylko wysyła.
3. Push: baza dodaje do wiadomości `silent: boolean`. Funkcja `push` wysyła wtedy `sound: null` i `priority: normal`. Brak pola znaczy „z dźwiękiem”, więc kolejność wgrania nie ma znaczenia.
4. Zdejmowanie z ekranu blokady po otwarciu rozmowy: po `link.talkId` albo `link.roomId` w danych powiadomienia. Wołają je ekrany, nie silnik.
5. Wynik w bazie i w pokazie jest ten sam: pilnuje tego `npm test -- backend/zgodnosc`. Kto skończy pierwszy, dopisuje kroki rozmowy do `tests/backend/wieczor.mjs` (plik bazy), gdy metoda zniknie z obu list.
