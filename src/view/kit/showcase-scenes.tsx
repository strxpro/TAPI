import { useRef, useState, type ReactNode } from 'react';
import type { World } from '../shell/routes';
import {
  Area, Bars, BigToggle, Block, Button, Chip, Chips, Choice, Days, Decide, Digits, Empty, EventCard, EventRow, Eyebrow, Field, Hold, Icon, ICON_NAMES, IconButton, Item, Line, List,
  Messages, Offline, OptionCard, PageHead, Pair, Person, Photo, Problem, Qr, Rail, say, ScanFrame, Screen, SearchField, SectionHead, Segments, SheetHead, Slide, Stack, Stamp, Stat,
  Stepper, Steps, SwitchRow, Text, TextButton, Times, Toggle, toneFor, VenueRow, Wait, Word, type DecideHandle, type Tone,
} from './index';
import { Grid, Tiles, Windows } from './showcase-okno';
import { Signs } from './showcase-znak';
import { Acts, Cards, Floors, Papers, Tables } from './showcase-rzeczy';
import { sampleLogo } from './znak/samples';

/** A tab: the head with its small bar, the search, a rail, rows of places and events. */
function City() {
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('all');
  const [saved, setSaved] = useState(false);
  return (
    <>
      <Screen scroll>
        <PageHead eyebrow="Czwartek, 18:24 · Kraków" title="Dobry wieczór" small="12 miejsc" tool={<IconButton icon="search" size={36} label="Szukaj wyżej" onPress={() => {}} />} />
        <Line><SearchField label="Szukaj" placeholder="Szukaj lokalu, kuchni, wydarzenia" clearLabel="Wyczyść" value={q} onChange={setQ} /><IconButton icon="filter" size={48} badge={2} label="Filtry" onPress={() => {}} /></Line>
        <SectionHead live aside={2}>Dziś w mieście</SectionHead>
        <Rail label="Dziś w mieście">
          <EventCard id="a" title="Silent disco, 3 kanały" photo={null} icon="music" tag="Teraz" live time="do 23:00" place="Hala Forum · 45 zł" label="Silent disco" onPress={() => {}} />
          <EventCard id="b" title="Nowa karta jesienna" photo={null} icon="fork" tag="Dziś" time="18:00" place="Ostra Kuchnia" label="Nowa karta" onPress={() => {}} turn={1} />
        </Rail>
        <SectionHead aside="900 m">Blisko ciebie</SectionHead>
        <div className="k-chips" data-line="">{[['all', 'Wszystko'], ['food', 'Restauracje'], ['cafe', 'Kawiarnie'], ['shop', 'Sklepy i pracownie']].map(([id = '', name]) => <Chip key={id} on={kind === id} onPress={() => setKind(id)}>{name}</Chip>)}</div>
        <VenueRow id="mlynek" sign={{ name: 'Kawiarnia Pod Ogonkiem i Złotym Gęsiem', kind: 'cafe' }} name="Kawiarnia Pod Ogonkiem i Złotym Gęsiem" photo={null} icon="cup" kind="Kawiarnia" price={2} rating={{ average: '4,9', count: '431' }} open={{ text: 'Otwarte do 21:00', now: true }} place="Kazimierz · 400 m" ad="Reklama" label="Kawiarnia Pod Ogonkiem" morph="venue-mlynek" onPress={() => {}} saved={saved} onSave={() => setSaved(!saved)} saveLabel="Zapisz Kawiarnię" />
        <VenueRow id="knotek" sign={{ name: 'Knotek', kind: 'restaurant', logo: sampleLogo('knotek') }} name="Knotek" photo={null} icon="fork" kind="Restauracja" open={{ text: 'Zamknięte do jutra, 08:00', now: false }} place="Podgórze" label="Knotek" onPress={() => {}} turn={1} />
        <EventRow title="Kwartet smyczkowy na dziedzińcu" date={{ month: 'gru', day: '31', weekday: 'czw' }} tag="Muzyka" time="Jutro, 20:00" place="Brama 7" price="45 zł" label="Kwartet" onPress={() => {}} saved={false} onSave={() => {}} saveLabel="Zapisz Kwartet" />
      </Screen>
      <Messages />
    </>
  );
}

/** Everything one chooses with. */
function Choosing() {
  const [part, setPart] = useState<'day' | 'week' | 'month'>('day');
  const [sort, setSort] = useState('best');
  const [on, setOn] = useState(false);
  const [people, setPeople] = useState(2);
  return (
    <Screen scroll left="Wybieranie" onClose={() => {}}>
      <Steps at={2} of={4} label="Krok 2 z 4" />
      <SheetHead title="Filtruj i sortuj" action={<TextButton onPress={() => {}}>Wyczyść</TextButton>} />
      <Eyebrow>Okres</Eyebrow>
      <Segments label="Okres" value={part} onChange={setPart} options={[{ id: 'day', name: 'Dzień' }, { id: 'week', name: 'Tydzień' }, { id: 'month', name: 'Miesiąc' }]} />
      <Eyebrow>Sortuj według</Eyebrow>
      <div role="radiogroup" aria-label="Sortuj" style={{ display: 'grid', gap: 7 }}>
        <OptionCard id="best" value={sort === 'best'} onPress={() => setSort('best')} sub="Dopasowane do tego, co lubisz">Polecane</OptionCard>
        <OptionCard id="near" icon="near" value={sort === 'near'} onPress={() => setSort('near')} sub="Od najkrótszego dystansu">Najbliżej</OptionCard>
      </div>
      <SwitchRow value={on} onChange={setOn} sub="Stolik bez dzwonienia">Rezerwuj online</SwitchRow>
      <Block><Stepper size="big" label="Ile osób" value={people} onChange={setPeople} min={1} max={12} /></Block>
      <Button onPress={() => {}} arrow>Dalej</Button>
      <Button look="ink" icon="scan" onPress={() => {}}>Skanuj</Button>
      <Line><Button look="quiet" icon="phone" onPress={() => {}}>Zadzwoń</Button><Button look="soft" icon="route" onPress={() => {}}>Trasa</Button><IconButton icon="share" size={56} label="Wyślij" onPress={() => {}} /></Line>
      <Button busy onPress={() => {}}>Wysyłam</Button>
      <Button disabled onPress={() => {}}>Jeszcze nie</Button>
    </Screen>
  );
}

/** Numbers of a venue: tiles, bars, slide to confirm. */
function Today() {
  const [value, setValue] = useState(48);
  const [bar, setBar] = useState<string | null>('5');
  const [done, setDone] = useState(0);
  return (
    <Screen scroll>
      <PageHead eyebrow="Czwartek, 18:24" title="Młynek" />
      <Line><Stat icon="tap" name="Wizyty" value={value} note="+3 dziś" onPress={() => setValue(value + 1)} /><Stat icon="ticket" name="Kupony" value={7} note={done ? `wydane: ${done}` : 'bez zmian'} /></Line>
      <Block><Bars label="Wizyty w tym tygodniu" value={bar} onSelect={setBar} height={190} bars={[['pn', 12], ['wt', 18], ['śr', 9], ['cz', 22], ['pt', 41], ['sb', 58], ['nd', 0]].map(([n, v], i) => ({ id: String(i), name: String(n), value: Number(v) }))} /></Block>
      <Slide label="Odbierz kawę" onDone={() => setDone(done + 1)}>Przesuń, żeby odebrać</Slide>
    </Screen>
  );
}

const Scanner = () => (
  <Screen nav={false} style={{ background: '#101215', color: '#EDECE8' }} scroll><div style={{ margin: 'auto 0' }}><ScanFrame /></div></Screen>
);

/** Every line drawing of the set. */
const Icons = () => (
  <Screen scroll left="Ikony" onClose={() => {}}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
      {ICON_NAMES.map((name) => <div key={name} style={{ display: 'grid', justifyItems: 'center', gap: 6, padding: '10px 0' }}><span className="k-square"><Icon name={name} /></span><Text kind="small" align="middle">{name}</Text></div>)}
    </div>
  </Screen>
);

function Venue() {
  const [held, setHeld] = useState(0);
  const [open, setOpen] = useState<'menu' | 'table' | null>(null);
  const [people, setPeople] = useState(2);
  const [time, setTime] = useState<string | null>(null);
  return (
    <Screen tone="amber" left="Ramen do 22:00" onClose={() => {}}>
      <Word height={112} heading={1} style={{ margin: '0 14px 8px' }}>Dymka</Word>
      <Stack>
        <Block tone="flip" grow={open ? 1 : 2.15} pad={0}><Photo photo="ramen-1" alt="Miska ramenu" /></Block>
        <Choice label="Co chcesz zobaczyć" value={open} onChange={setOpen} grow={open ? 2 : 1} tone="tint" options={[
          { id: 'menu', name: 'Menu', open: <div className="demo-rows">{[['Shoyu', '42 zł'], ['Miso', '44 zł'], ['Gyoza', '24 zł']].map(([a, b]) => <Pair key={a} kind="row"><span>{a}</span><span>{b}</span></Pair>)}</div> },
          { id: 'table', name: 'Stolik', open: <div className="demo-rows"><Stepper label="Ile osób" value={people} onChange={setPeople} min={1} max={12} text={`${people} os.`} /><Times label="Godzina" columns={2} value={time} onChange={setTime} times={[{ time: '18:00' }, { time: '18:30', disabled: true }, { time: '19:00' }, { time: '20:00' }]} /></div> },
        ]} />
        <Hold grow={1.25} label="Odbierz Gyoza za 80 punktów" onDone={() => setHeld(held + 1)} pad="18px 22px 20px">
          <Word>Gyoza</Word>
          <Pair><span>80 pkt</span><span>{held ? 'Twoje' : 'Przytrzymaj'}</span></Pair>
        </Hold>
      </Stack>
    </Screen>
  );
}

const CASES = [
  { id: 'bulka', photo: 'burger-2' as const, ask: 'Wpuścić\nBułkę?', about: 'Burgery, Krowoderska', yes: 'Jest w TAPI' },
  { id: 'regal', photo: 'ksiazki-2' as const, ask: 'Wysłać\n3 stojaki?', about: 'Regał, opłacone', yes: 'W drodze' },
  { id: 'galka', photo: 'lody-1' as const, ask: 'Wpuścić\nGałkę?', about: 'Lody, Karmelicka', yes: 'Jest w TAPI' },
];
function Queue() {
  const [at, setAt] = useState(0);
  const card = useRef<DecideHandle>(null);
  const now = CASES[at];
  return (
    <>
      <Screen>
        {now ? (
          <Decide
            ref={card}
            id={now.id}
            yes="Tak"
            no="Nie"
            yesDone={now.yes}
            noDone="Odmowa"
            waiting={CASES.slice(at + 1).map((_, i): Tone => (['lemon', 'sky', 'pink'] as const)[i] ?? 'block')}
            onDecide={(side) => {
              setAt(at + 1);
              say(side === 'yes' ? now.yes : 'Odmowa', { at: 'top', tone: side, undo: () => { card.current?.back(side); setAt(at); } });
            }}
          >
            <Photo photo={now.photo} radius={34} grow={2.6} />
            <Word grow={2} valign="middle" heading={1} style={{ margin: '0 12px' }}>{now.ask}</Word>
            <Text style={{ margin: '0 14px 4px' }}>{now.about}</Text>
          </Decide>
        ) : <Empty title="Pusto" next={{ name: 'Od nowa', onPress: () => setAt(0) }}>Wszystko zrobione.</Empty>}
      </Screen>
    </>
  );
}

const DAYS = Array.from({ length: 9 }, (_, i) => ({ date: `2027-01-${String(i + 4).padStart(2, '0')}`, disabled: i === 3, ...(i === 1 && { note: '4 rez.' }) }));
function Form() {
  const [mail, setMail] = useState('');
  const [name, setName] = useState('Zażółć gęślą jaźń');
  const [note, setNote] = useState('');
  const [code, setCode] = useState('482');
  const [day, setDay] = useState<string | null>('2027-01-05');
  const [likes, setLikes] = useState<string[]>(['kawa']);
  const [error, setError] = useState('');
  return (
    <Screen scroll left="Rezerwacja" onClose={() => {}} footer={<Button onPress={() => setError(mail.includes('@') ? '' : 'Tu brakuje małpy.')}>Zapisz</Button>}>
      <Field label="E-mail" type="email" inputMode="email" autoComplete="email" value={mail} onChange={(v) => { setMail(v); setError(''); }} error={error} />
      <Field label="Imię" value={name} onChange={setName} end="zł" hint="Tak Cię zawołamy." />
      <Area label="Kilka słów" value={note} onChange={setNote} max={120} />
      <Digits label="Kod z e-maila" value={code} onChange={setCode} error={code === '000000' ? 'Ten kod wygasł.' : undefined} />
      <Days label="Dzień" today="2027-01-04" days={DAYS} value={day} onChange={setDay} />
      <Chips label="Co lubisz" value={likes} onChange={setLikes} options={['Kawa', 'Ramen', 'Winyle', 'Kino', 'Ogród'].map((n) => ({ id: n.toLowerCase(), name: n }))} />
      <Choice label="Powiadomienia" height={76} value={likes.length > 1 ? 'on' : 'off'} onChange={(v) => setLikes(v === 'on' ? ['kawa', 'kino'] : ['kawa'])} options={[{ id: 'on', name: 'Włączone' }, { id: 'off', name: 'Cisza' }]} />
    </Screen>
  );
}

const PEOPLE = ['Kasia Nowak', 'Marek', 'Zoë Łęcka-Wiśniewska z Podgórza', 'Ola', 'Ćma'];
function Dense() {
  const [bar, setBar] = useState<string | null>('sb');
  const [gone, setGone] = useState<string[]>([]);
  return (
    <>
      <Screen scroll left="Wyniki" right={<TextButton onPress={() => say('Skopiowane')}>Kopiuj</TextButton>}>
        <Block tone="number" height={300} pad={16}>
          <Bars label="Stuknięcia w tym tygodniu" value={bar} onSelect={setBar} height={268} bars={[['pn', 12], ['wt', 18], ['śr', 9], ['cz', 22], ['pt', 41], ['sb', 58], ['nd', 0]].map(([n, v]) => ({ id: String(n), name: String(n), value: Number(v) }))} />
        </Block>
        <List title="Goście" aside="5">
          {PEOPLE.filter((p) => !gone.includes(p)).map((p, i) => (
            <Item key={p} start={<Person name={p} silent />} sub={i % 2 ? undefined : 'dziś, 18:30'} end={i === 2 ? '+50 pkt' : `${i + 2} os.`} strong={i === 0} onPress={() => {}}
              swipe={{ name: 'Usuń', tone: 'flip', onAct: () => { setGone([...gone, p]); say('Usunięte', { undo: () => setGone(gone) }); } }}>{p}</Item>
          ))}
        </List>
        <Line height={190}>
          <Block tone="card" pad={14}><div style={{ margin: 'auto' }}><Qr value="https://tapi.city/k/7K2MQX" size={150} /></div></Block>
          <Block tone={toneFor('mlynek')} pad={14}><div style={{ margin: 'auto' }}><Stamp hit date="12 gru">Młynek</Stamp></div></Block>
        </Line>
      </Screen>
      <Messages />
    </>
  );
}

function States() {
  return (
    <Screen scroll>
      <Wait blocks={[1.4, [1, 1.9]]} height={180} />
      <Empty height={300} title="Cicho tu" next={{ name: 'Znajdź kawę', onPress: () => {} }}>Tu pojawią się Twoje rezerwacje.</Empty>
      <Problem height={300} tone="tint" onAgain={() => {}}>Serwer nie odpowiedział. Nic nie przepadło.</Problem>
      <Offline height={300} onAgain={() => {}} />
    </Screen>
  );
}

/** Where things usually go wrong: long names, coloured blocks, a hold that is refused. */
function Hard() {
  const [name, setName] = useState('Kawiarnia Pod Psem');
  const [on, setOn] = useState(true);
  const [picked, setPicked] = useState<string[]>(['a']);
  const [day, setDay] = useState<string | null>('2027-01-05');
  const [held, setHeld] = useState(0);
  return (
    <Screen scroll left="Trudne" onClose={() => {}}>
      <Field look="word" label="Nazwa wydarzenia" value={name} onChange={setName} />
      <List>
        <Item end="gospodarz">Aleksandra Konstantynopolitańczykowianeczka</Item>
        <Item sub="Bartoszewicz-Kowalczykiewicz" end="+1 250 pkt" onPress={() => {}}>Rezerwacje na przyszły tydzień</Item>
        <Item end="Zatrzymana do piątku" start={<Person name="Młynek" silent />} onPress={() => {}}>Śródmiejska Piekarnia</Item>
        <Item end="12 zł" onPress={() => {}}>Rzodkiewka</Item>
      </List>
      <BigToggle height={96} label="Rezerwacje" value={on} onChange={setOn} on={['Przyjmujesz', 'Przerwij']} off={['Przyjmuj', 'Przerwa']} />
      <Toggle label="Krótko" value={on} onChange={setOn} on={['Widać', 'Ukryj']} off={['Pokaż', 'Ukryte']} />
      <Toggle label="Długo" value={on} onChange={setOn} on={['Dostajesz oferty', 'Nie chcę']} off={['Chcę oferty', 'Bez ofert']} />
      <Block tone="wine" grow={0} pad={12}>
        <div style={{ display: 'grid', gap: 8 }}>
          <Toggle tone="tint" onTone="flip" offTone="flip" label="W klocku" value={on} onChange={setOn} on={['Tak', 'Nie']} off={['Tak', 'Nie']} />
          <Chips tone="tint" activeTone="flip" label="Kiedy" value={picked} onChange={setPicked} options={[{ id: 'a', name: 'Rano' }, { id: 'b', name: 'Wieczorem' }]} />
        </div>
      </Block>
      <Block tone="sky" grow={0} pad={12}><Days tone="tint" activeTone="flip" label="Dzień" today="2027-01-04" days={DAYS} value={day} onChange={setDay} /></Block>
      <Hold height={96} label="Usuń" onDone={() => { setHeld(held + 1); return false; }}><Word align="middle" valign="middle">{`Razy ${held}`}</Word></Hold>
    </Screen>
  );
}

export const SCENES: Record<string, { world: World; View: () => ReactNode }> = {
  city: { world: 'guest', View: City },
  znak: { world: 'guest', View: Signs },
  okno: { world: 'guest', View: Windows },
  kafle: { world: 'guest', View: Tiles },
  siatka: { world: 'guest', View: Grid },
  guziki: { world: 'guest', View: () => <><Acts /><Messages /></> },
  papier: { world: 'guest', View: Papers },
  stolik: { world: 'guest', View: Tables },
  adresy: { world: 'guest', View: Cards },
  pietra: { world: 'guest', View: Floors },
  venue: { world: 'guest', View: Venue },
  form: { world: 'guest', View: Form },
  states: { world: 'guest', View: States },
  hard: { world: 'guest', View: Hard },
  choosing: { world: 'guest', View: Choosing },
  scanner: { world: 'biz', View: Scanner },
  icons: { world: 'guest', View: Icons },
  today: { world: 'biz', View: Today },
  dense: { world: 'biz', View: Dense },
  queue: { world: 'admin', View: () => <><Queue /><Messages /></> },
};
