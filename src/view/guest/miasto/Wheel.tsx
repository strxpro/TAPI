/** The wheel behind the edges of the unfolded map: the same one as on „W pobliżu”. */
import { useImperativeHandle, useMemo, useRef, useState, type Ref, type RefObject } from 'react';
import { metresBetween } from '../../api';
import type { VenueCard } from '../../api/contract';
import type { CityMapHandle, PieceHandle } from '../../map';
import { Dial, levelOf, type DialHandle } from '../mapa/Dial';
import type { Room } from './data';

export interface WheelHandle {
  /** The map has come to rest at this zoom. */
  moved(zoom: number): void;
}
interface Props {
  ref?: Ref<WheelHandle>;
  piece: RefObject<PieceHandle | null>;
  room: Room;
  chosen: VenueCard;
  venues: readonly VenueCard[];
  free: { top: number; bottom: number };
  onEnter(venue: VenueCard): void;
  onHold(held: boolean): void;
}

export default function Wheel({ ref, piece, room, chosen, venues, free, onEnter, onHold }: Props) {
  const map = useMemo<RefObject<CityMapHandle | null>>(() => ({
    get current() {
      return piece.current?.map ?? null;
    },
  }), [piece]);
  const dial = useRef<DialHandle>(null);
  const [level, setLevel] = useState(() => levelOf(map.current?.zoom() ?? 15));
  useImperativeHandle(ref, () => ({
    moved(zoom) {
      setLevel(levelOf(zoom));
      dial.current?.follow(zoom);
    },
  }), []);
  /** The chosen one while it is seen, otherwise the nearest to the middle. */
  const aim = () => {
    const at = map.current?.point(chosen);
    const centre = map.current?.center();
    const seen = at && at.x > 0 && at.x < room.width && at.y > free.top && at.y < room.height - free.bottom;
    const one = seen || !centre ? chosen : venues.reduce((best, next) => (metresBetween(centre, next) < metresBetween(centre, best) ? next : best), chosen);
    return { id: one.id, name: one.name, lat: one.lat, lng: one.lng, district: one.district ?? null };
  };
  const enter = (id: string) => {
    const venue = venues.find((one) => one.id === id);
    if (venue) onEnter(venue);
  };
  return <Dial ref={dial} map={map} level={level} hue={chosen} free={free} hangs={24} aim={aim} onEnter={enter} onHold={onHold} hint={1200} />;
}
