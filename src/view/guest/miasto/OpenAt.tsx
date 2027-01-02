/** „Co jest otwarte o…”: the wheel of the day on a screen of its own, built only when somebody asks for it. */
import { useRef } from 'react';
import { useTown } from '../../api';
import { Screen, Wait } from '../../kit';
import { router, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { useCity, useRoom } from './data';
import { Dial } from './Dial';
import './miasto.css';

const PINK = 330;

export default function OpenAt({ entryKey, active }: ScreenProps<'guest.hours'>) {
  const { town } = useTown();
  const { city, venues } = useCity(town, active);
  const view = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLElement>(null);
  const room = useRoom(probe);
  useScroll(entryKey, view);
  useLight(entryKey, PINK);
  return (
    <div className="oh" {...barwa(PINK)}>
      <Screen ground="dusk" scroll scrollRef={view} className="od-screen" onClose={() => router.back()}>
        {room && venues.status !== 'loading' ? <Dial city={city} room={room} hue={PINK} /> : <Wait blocks={[2]} />}
      </Screen>
      <i ref={probe} className="od-probe" aria-hidden="true" />
    </div>
  );
}
