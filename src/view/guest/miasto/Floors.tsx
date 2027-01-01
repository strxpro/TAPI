/** Everything under the first screen, one floor after another. */
import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import type { VenueCard } from '../../api/contract';
import { Button, feel } from '../../kit';
import { useT } from '../../i18n/core';
import { whenCalm } from '../../shell/calm';
import type { City, Room } from './data';
import { Cards } from './Cards';
import { Dial } from './Dial';
import { EventsFloor } from './EventsFloor';
import { PlanFloor } from './PlanFloor';
import { Picks } from './Picks';
import { Rings, Voices } from './Rings';
import { Table } from './Table';
import { TableFloor } from './TableFloor';
import { words } from './words';

export interface FloorsProps {
  city: City;
  room: Room;
  /** The place in the middle of the first screen. */
  venue: VenueCard | null;
  box: RefObject<HTMLElement | null>;
  onTop(): void;
}

export default function Floors({ city, room, venue, onTop }: FloorsProps) {
  const t = useT(words);
  const floors: ReactNode[] = [
    <Rings key="rings" city={city} room={room} hue={92} />,
    <Table key="kinds" city={city} room={room} hue={230} />,
    <Dial key="now" city={city} room={room} hue={330} />,
    <Voices key="voices" city={city} hue={60} />,
    <PlanFloor key="plan" city={city} hue={244} />,
    <EventsFloor key="events" city={city} hue={296} />,
    <Picks key="picks" city={city} hue={350} beside={venue?.id ?? null} />,
    <TableFloor key="table" city={city} hue={30} start={venue?.id ?? null} />,
    <Cards key="cards" city={city} hue={91} />,
  ];
  const ready = useOneByOne(floors.length);
  return (
    <>
      {floors.slice(0, ready)}
      {ready < floors.length ? <div className="od-below" /> : <Button look="soft" className="od-up" icon="up" onPress={() => { feel('rosnie'); onTop(); }}>{t('up')}</Button>}
    </>
  );
}

/** One more after each quiet moment, so that no single task holds the phone. */
function useOneByOne(all: number): number {
  const [ready, setReady] = useState(2);
  useEffect(() => {
    if (ready >= all) return;
    let off = (): void => undefined;
    let here = true;
    // Not while the welcome plays over the first screen.
    void whenCalm().then(() => {
      if (!here) return;
      const more = () => setReady(ready + 1);
      const idle = window.requestIdleCallback as typeof window.requestIdleCallback | undefined;
      if (idle) {
        const id = idle(more, { timeout: 300 });
        off = () => cancelIdleCallback(id);
      } else {
        const id = setTimeout(more, 30);
        off = () => clearTimeout(id);
      }
    });
    return () => {
      here = false;
      off();
    };
  }, [ready, all]);
  return ready;
}
