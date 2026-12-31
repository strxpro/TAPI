/** The paper things of the kit, with the sample photographs. Names and numbers are only for this page. */
import { sampleLogo } from './znak/samples';
import { useState } from 'react';
import { ApiError, type WeekHours } from '../api/contract';
import {
  Arkusz, Button, Count, Droga, Godziny, IconButton, IconWord, Kupon, Ocena, Pasek, Pietra, Pietro, Pinezki, say, Screen, Stack, Stol, Switch,
  SwitchRow, Talia, Tarcza, Text, useAct, Wait, Wiersz, type Karta,
} from './index';

const later = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const range = (open: string, close: string) => [{ open, close }];
const WEEK: WeekHours = { 1: [], 2: range('12:00', '22:00'), 3: range('12:00', '22:00'), 4: range('12:00', '23:00'), 5: range('12:00', '01:00'), 6: range('12:00', '01:00'), 7: [{ open: '10:00', close: '14:00' }, { open: '17:00', close: '21:00' }] };
const CARDS: readonly Karta[] = [
  { id: 'a', logo: sampleLogo('bruciapelo'), name: 'Ale Ciacho', what: 'Pizzeria', street: 'ul. Józefa 17', picture: 'pizza-1', kind: 'restaurant', hue: 37, phone: '12 345 67 89' },
  { id: 'b', logo: sampleLogo('hortensja'), name: 'Podwórko u Ciotki Hortensji', what: 'Kawiarnia', street: 'ul. Brzozowa 9', picture: 'wieczor-1', kind: 'cafe', hue: 350, phone: '12 222 33 44' },
  { id: 'c', logo: sampleLogo('trzask'), name: 'Trzask', what: 'Winyle', street: 'ul. Dietla 40', picture: 'winyle-1', kind: 'shop', hue: 214, phone: null },
  { id: 'd', logo: sampleLogo('galgan'), name: 'Gałgan', what: 'Lody', street: 'ul. Bracka 2', picture: 'lody-1', kind: 'sweets', hue: 218, phone: '12 111 22 33' },
  { id: 'e', name: 'Konstantynopolitańczykowianeczka', what: 'Uroda', street: 'ul. Świętego Wawrzyńca 114', kind: 'beauty', hue: 296, phone: '512 100 200' },
];

/** Every state of a button that waits for an answer. */
export function Acts() {
  const good = useAct(() => later(900), { done: 'Zapisane' });
  const bad = useAct(async () => {
    await later(700);
    throw new Error('no');
  });
  const off = useAct(async () => {
    await later(300);
    throw new ApiError('offline', {});
  });
  const small = useAct(() => later(700), { done: 'Masz' });
  const [on, setOn] = useState(true);
  const [sheet, setSheet] = useState(false);
  const [day, setDay] = useState<string>('d1');
  const [liked, setLiked] = useState(false);
  return (
    <Screen scroll ground="white">
      <Stack>
        <Button act={good}>Zapisz miejsce</Button>
        <Button act={bad}>Zarezerwuj</Button>
        <Button act={off}>Weź kupon</Button>
        <Button look="full" onPress={() => setSheet(true)}>Otwórz arkusz</Button>
        <Button look="soft" onPress={() => say('Usunięto z planu', { undo: () => say('Wróciło') })}>Usuń z planu</Button>
        <Button disabled>Wyślij</Button>
        <div style={{ display: 'flex', gap: 8 }}>
          <IconWord icon="route" onPress={() => {}}>Trasa</IconWord>
          <IconWord icon="phone" onPress={() => {}}>Dzwoń</IconWord>
          <IconWord icon="bookmark" act={small} on={liked} onPress={() => setLiked(!liked)}>Zapisz</IconWord>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <IconButton icon="back" label="Wróć" onPress={() => {}} />
          <IconButton icon="bookmark" label="Lubię" on={liked} onPress={() => setLiked(!liked)} />
          <IconButton icon="share" look="ink" label="Wyślij" onPress={() => {}} />
          <IconButton icon="plus" look="acc" label="Dodaj" onPress={() => {}} />
          <Switch value={on} onChange={setOn} label="Powiadomienia" />
        </div>
        <SwitchRow value={on} onChange={setOn} sub="Raz dziennie, rano">Co dziś w mieście</SwitchRow>
        <Pasek<string> label="Dzień" value={day} onChange={setDay} height={58} options={[{ id: 'd1', name: 'Dziś', note: '31' }, { id: 'd2', name: 'piątek', short: 'pt', note: '1' }, { id: 'd3', name: 'sobota', short: 'sob', note: '2' }, { id: 'd4', name: 'niedziela', short: 'nd', note: '3', disabled: true }, { id: 'd5', name: 'poniedziałek', short: 'pon', note: '4' }]} />
        <Arkusz open={sheet} onClose={() => setSheet(false)} title="Kto idzie?">
          <Stack>
            {CARDS.slice(0, 3).map(({ id, name, what, picture, kind, hue }) => <Wiersz key={id} sub={what} picture={picture ?? null} kind={kind!} hue={hue} onPress={() => setSheet(false)} arrow>{name}</Wiersz>)}
            <Button onPress={() => setSheet(false)}>Gotowe</Button>
          </Stack>
        </Arkusz>
      </Stack>
    </Screen>
  );
}

export function Papers() {
  const [stars, setStars] = useState(0);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [points, setPoints] = useState(120);
  const tear = (id: string, cost: number) => async () => {
    await later(500);
    setCodes((old) => ({ ...old, [id]: 'K7P4' }));
    setPoints((old) => old - cost);
  };
  return (
    <Screen scroll ground="white">
      <Stack>
        <Text kind="row"><Count value={points} /></Text>
        <Kupon title="Lemoniada za 0 zł" terms="Dziupla, do 19:00" cost={40} have={points} hue={91} kind="bar" picture="burger-1" code={codes.a ?? null} onTear={tear('a', 40)} />
        <Kupon title="Drugi croissant gratis" terms="Kromuś, do 11:00" cost={200} have={points} hue={350} kind="sweets" picture="piekarnia-1" code={null} onTear={tear('b', 200)} />
        <Kupon title="Seans za pół ceny" terms="Kino Pod Baranami" cost={0} have={points} hue={296} kind="culture" code="M2X9" onTear={tear('c', 0)} />
        <Ocena value={stars} onChange={setStars} label="Jak było?" />
        <Text>Mlask <Pinezki value={4.6} /> 4,6</Text>
        <Wiersz sub="Pizzeria, do 23:00" picture="pizza-1" kind="restaurant" hue={37} end="19:30" onPress={() => {}}>Ale Ciacho</Wiersz>
        <Wiersz sub="Kawiarnia przy ogrodzie, do 23:30" picture="ogrod-1" kind="cafe" hue={350} end="40 zł" onPress={() => {}}>Podwórko u Ciotki Hortensji</Wiersz>
        <Wiersz sub="Bar, od 17:00" kind="bar" hue={91} dim end="Zamknięte" onPress={() => {}}>Dziupla</Wiersz>
        <Wiersz sub="Stolik dla dwojga, dziś 19:00" picture="lody-1" kind="sweets" hue={218} code="K7P4" onPress={() => {}}>Gałgan</Wiersz>
        <Godziny week={WEEK} today={4} now={19 * 60 + 20} hue={37} />
      </Stack>
    </Screen>
  );
}

const open = (hour: number) => [6, 7, 8, 8, 10, 11, 12, 12, 12, 16, 17].filter((from, i) => hour >= from && hour < [15, 20, 22, 21, 23, 23.5, 23, 25, 22, 26, 29][i]!).length;
export function Tables() {
  const [people, setPeople] = useState(2);
  const [at, setAt] = useState(0);
  const [hour, setHour] = useState(20.5);
  const [time, setTime] = useState('19:00');
  const words = ['', 'jednej osoby', 'dwojga', 'trojga', 'czworga', 'pięciorga', 'sześciorga', 'siedmiorga', 'ośmiorga'];
  return (
    <Screen scroll ground="white">
      <Stack>
        <Stol label="Stolik" people={people} onPeople={setPeople} at={at} onAt={setAt} tables={[{ id: 'a', picture: 'pizza-1', kind: 'restaurant' }, { id: 'b', picture: 'ramen-1', kind: 'restaurant' }, { id: 'c', kind: 'cafe' }]}><b>{time}</b>, dla {words[people]}</Stol>
        <Pasek label="Godzina" value={time} onChange={setTime} height={50} share={0.26} options={['18:00', '18:30', '19:00', '19:30', '20:00', '20:30'].map((id) => ({ id, name: id, disabled: id === '18:30' }))} />
        <Tarcza label="O której" value={hour} onChange={setHour} now={20.5} count={open} />
        <Text kind="sub">Otwartych: {open(hour)}</Text>
      </Stack>
    </Screen>
  );
}

export function Cards() {
  return (
    <Screen scroll ground="white">
      <Stack>
        <Talia label="Adresy" cards={CARDS} onCall={() => {}} onSave={() => later(400)} acts={(card) => [{ id: 'r', icon: 'route', name: 'Trasa', onPress() {} }, ...(card.phone ? [{ id: 'w', icon: 'globe' as const, name: 'Strona', onPress() {} }] : []), { id: 'i', icon: 'next', name: 'Wejdź', onPress() {} }]} />
        <Wait rows={3} />
      </Stack>
    </Screen>
  );
}

export function Floors() {
  return (
    <Screen scroll ground="white">
      <Pietra>
        <Pietro hue={172} title="Dziś w Krakowie"><Text>Pierwsze piętro.</Text></Pietro>
        <Pietro hue={244} title="Twój plan">
          <Droga label="Twój plan" onStop={() => {}} height={440} stops={[{ id: '1', time: '18:00', name: 'Mlask', picture: 'burger-1', kind: 'restaurant' }, { id: '2', time: '19:30', ask: 'co tu?' }, { id: '3', time: '21:00', name: 'Podwórko u Ciotki Hortensji', picture: 'ogrod-1', kind: 'cafe' }]} />
          <Button onPress={() => {}}>Otwórz plan</Button>
        </Pietro>
        <Pietro hue={296} title="Wydarzenia"><Text>Trzecie piętro.</Text></Pietro>
        <Pietro hue={91} title="Adresy"><Text>Ostatnie piętro.</Text></Pietro>
      </Pietra>
    </Screen>
  );
}
