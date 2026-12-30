import { useState, type ReactNode } from 'react';
import type { World } from '../shell/routes';
import { Block, Button, Count, Hold, Line, Pair, Screen, Stack, Text, Word } from './index';

/** What the shell draws; here only so that the pictures compare. */
function Bar({ items, middle }: { items: [string, string, string, string]; middle: string }) {
  return (
    <div style={{ position: 'absolute', left: 8, right: 8, bottom: 'max(8px, var(--safe-bottom, 0px))', height: 58 }}>
      <Line height={58}>
        {items.slice(0, 2).map((item, i) => <Block key={item} tone={i ? 'nav' : 'active'} pad={0} radius={28} onPress={() => {}}><Text kind="note" align="middle" className="demo-mid">{item}</Text></Block>)}
        <div style={{ flex: 'none', width: 90 }} />
        {items.slice(2).map((item) => <Block key={item} tone="nav" pad={0} radius={28} onPress={() => {}}><Text kind="note" align="middle" className="demo-mid">{item}</Text></Block>)}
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
          <Block tone="pink" grow={1.02} morph="venue-mlynek" onPress={() => setTaps(taps + 1)} pad="18px 20px 20px">
            <Word grow={1}>Młynek</Word>
            <div style={{ flex: '2 1 0', display: 'flex', alignItems: 'end' }}><Text>Kawa<br />do 20</Text></div>
          </Block>
          <Line>
            <Stack grow={1.04}>
              <Block tone="indigo" shape="round" grow={1.86} pad="9% 10%" onPress={() => {}}>
                <Text kind="small">Winyle</Text>
                <Word align="middle" valign="middle" height={64} grow={0}>Rowek</Word>
                <Text kind="small">do 19</Text>
              </Block>
              <Block grow={0.92} onPress={() => {}}><Word align="middle" valign="middle">Nie wiem</Word></Block>
            </Stack>
            <Block tone="amber" shape="arch" pad={16} onPress={() => {}}>
              <Word height={64}>Dymka</Word>
              <Text kind="small">Ramen do 22</Text>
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
          <Line grow={0.4}><Block tone="open" grow={1.9}><Text align="middle" className="demo-mid">Otwarte</Text></Block><Block><Text align="middle" className="demo-mid">Zamknij</Text></Block></Line>
        </Stack>
      </Screen>
      <Bar items={['Dziś', 'Rezerwacje', 'Oferty', 'Lokal']} middle="Odbierz" />
    </>
  );
}

function Venue() {
  const [held, setHeld] = useState(0);
  return (
    <Screen tone="amber" left="Ramen do 22:00" onClose={() => {}}>
      <Word height={112} heading={1} style={{ margin: '0 14px 8px' }}>Dymka</Word>
      <Stack>
        <Block tone="flip" grow={2.15} pad={0} />
        <Line><Block tone="tint" onPress={() => {}} pad={16}><Word align="middle" valign="middle">Menu</Word></Block><Block tone="tint" onPress={() => {}} pad={16}><Word align="middle" valign="middle">Stolik</Word></Block></Line>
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

export const SCENES: Record<string, { world: World; View: () => ReactNode }> = {
  city: { world: 'guest', View: City },
  venue: { world: 'guest', View: Venue },
  today: { world: 'biz', View: Today },
  words: { world: 'guest', View: Words },
};
