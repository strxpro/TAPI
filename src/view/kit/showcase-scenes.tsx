import { useRef, useState, type ReactNode } from 'react';
import type { World } from '../shell/routes';
import {
  Area, Bars, BigToggle, Block, Button, Chips, Choice, Count, Days, Decide, Digits, Empty, Field, Hold, Item, Line, List, Messages, Offline, Pair, Person,
  Photo, Problem, Qr, say, Screen, Stack, Stamp, Stepper, Text, TextButton, Times, Toggle, toneFor, Wait, Word, type DecideHandle, type Tone,
} from './index';

/** What the shell draws; here only so that the pictures compare. */
function Bar({ items, middle }: { items: [string, string, string, string]; middle: string }) {
  return (
    <div style={{ position: 'absolute', left: 8, right: 8, bottom: 'max(8px, var(--safe-bottom, 0px))', height: 58 }}>
      <Line height={58}>
        {items.slice(0, 2).map((item, i) => <Block key={item} tone={i ? 'nav' : 'active'} pad={0} radius={28} onPress={() => {}}><Text kind="note" align="middle" className="k-mid">{item}</Text></Block>)}
        <div style={{ flex: 'none', width: 90 }} />
        {items.slice(2).map((item) => <Block key={item} tone="nav" pad={0} radius={28} onPress={() => {}}><Text kind="note" align="middle" className="k-mid">{item}</Text></Block>)}
      </Line>
      <div style={{ position: 'absolute', left: '50%', bottom: -10, width: 96, height: 96, marginLeft: -48 }}>
        <Block tone="action" shape="round" pad={12} height={96} onPress={() => {}}><Word align="middle" valign="middle" maxSize={42}>{middle}</Word></Block>
      </div>
    </div>
  );
}

function City() {
  const [taps, setTaps] = useState(0);
  return (
    <>
      <Screen left="Kraków" right="Szukaj">
        <Stack>
          <Block tone="pink" radius={[44, 44, 86, 44]} grow={1.02} morph="venue-mlynek" onPress={() => setTaps(taps + 1)} pad="18px 20px 20px">
            <Word grow={1}>Młynek</Word>
            <div style={{ flex: '2 1 0', display: 'flex', alignItems: 'end' }}><Text>Kawa<br />do 20</Text></div>
            <Photo photo="kawiarnia-2" shape="round" style={{ position: 'absolute', right: 12, bottom: 12, height: '52%', aspectRatio: 1 }} />
          </Block>
          <Line>
            <Stack grow={1.04}>
              <Block tone="indigo" shape="round" grow={1.86} pad="9% 10%" onPress={() => {}}>
                <Text kind="small">Winyle</Text>
                <Word align="middle" valign="middle" height={76} grow={0} style={{ margin: '4px 0' }}>Rowek</Word>
                <Text kind="small">do 19</Text>
              </Block>
              <Block grow={0.92} onPress={() => {}}><Word align="middle" valign="middle">Nie wiem</Word></Block>
            </Stack>
            <Block tone="amber" shape="arch" pad={16} onPress={() => {}}>
              <Word height={64}>Dymka</Word>
              <Text kind="small">Ramen do 22</Text>
              <Photo photo="ramen-1" shape="round" style={{ flex: 'none', width: 'calc(100% + 12px)', aspectRatio: 1, margin: 'auto -6px -6px' }} />
            </Block>
          </Line>
          <Line height={9}><Block tone="forest" pad={0} radius={5} /><Block tone="teal" pad={0} radius={5} /></Line>
          <Block tone="lemon" pad={0} radius={5} height={9} />
        </Stack>
      </Screen>
      <Bar items={['Miasto', 'Mapa', 'Ekipa', 'Ja']} middle="Stuknij" />
    </>
  );
}

function Today() {
  const [value, setValue] = useState(48);
  const [open, setOpen] = useState(true);
  return (
    <>
      <Screen>
        <Stack>
          <Block tone="number" grow={1.62} onPress={() => setValue(value + 1)} pad="20px 18px 12px">
            <Pair><span>Młynek</span><span>stuknięć dziś</span></Pair>
            <Count value={value} align="middle" valign="middle" />
          </Block>
          <Block tone="card" grow={1.02} pad={10}>
            <div style={{ flex: 1, display: 'flex', padding: '8px 12px 0', gap: 12 }}><Word valign="middle">18:30</Word><Text align="end">Kasia<br />4 osoby</Text></div>
            <Line height={76}><Block tone="no" radius={34} pad="16px 18px" onPress={() => {}}><Word align="middle" valign="middle">Odmów</Word></Block><Block tone="yes" radius={34} pad="16px 18px" onPress={() => {}}><Word align="middle" valign="middle">Przyjmij</Word></Block></Line>
          </Block>
          <Toggle grow={0.4} label="Lokal" value={open} onChange={setOpen} on={['Otwarte', 'Zamknij']} off={['Otwórz', 'Zamknięte dziś']} onTone="open" offTone="open" />
        </Stack>
      </Screen>
      <Bar items={['Dziś', 'Rezerwacje', 'Oferty', 'Lokal']} middle="Odbierz" />
    </>
  );
}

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

const WORDS = ['A', '7', 'Ja', 'Święto', 'ŚŻĆŹÓ', 'ąęgjy', '1 210', 'Kawiarnia Pod Ogonkiem', 'Restauracja Hotelu Pod Różą i Złotym Gęsiem', 'Konstantynopolitańczykowianeczka'];
function Words() {
  return (
    <Screen scroll>
      <Stack>
        {WORDS.map((word, i) => <Block key={word} tone={(['pink', 'amber', 'indigo', 'forest', 'lemon', 'wine', 'teal', 'sky', 'lime'] as const)[i % 9] ?? 'pink'} height={i > 6 ? 118 : 96} pad={12}><Word valign={i % 2 ? 'middle' : 'bottom'}>{word}</Word></Block>)}
        <Line height={64}><Button onPress={() => {}} grow={1}>Zapisz</Button><Button busy onPress={() => {}} grow={1} tone="block">Wysyłam</Button></Line>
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
      <Bar items={['Kolejka', 'Lokale', 'Ludzie', 'Biznes']} middle="Wyślij" />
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

/** One block that comes apart into three on its first frame. */
function Apart() {
  return (
    <Screen>
      <Stack>
        {['Zmyślone', 'Obraża', 'Prywatność'].map((word, i) => <Block key={word} tone="yes" born={i ? 0.02 : 3}><Word>{word}</Word></Block>)}
      </Stack>
    </Screen>
  );
}

export const SCENES: Record<string, { world: World; View: () => ReactNode }> = {
  city: { world: 'guest', View: City },
  venue: { world: 'guest', View: Venue },
  form: { world: 'guest', View: Form },
  states: { world: 'guest', View: States },
  apart: { world: 'admin', View: Apart },
  hard: { world: 'guest', View: Hard },
  words: { world: 'guest', View: Words },
  today: { world: 'biz', View: Today },
  dense: { world: 'biz', View: Dense },
  queue: { world: 'admin', View: () => <><Queue /><Messages /></> },
};
