import { useState } from 'react';
import { useFormat, useT } from '../../i18n/core';
import { open } from '../../feel/bridge';
import { Button, Empty, feel, Item, List, Photo, say, SheetHead, Stepper, Text } from '../../kit';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { Gap } from '../ekipa/parts';
import { useBenchOf } from './bench';
import { copy } from './copy';
import { clockOf, SHORTEST } from './times';
import './plan.css';

/** Everything the fingers can do on the timeline, once more as buttons. */
export default function StopSheet({ params: { board, at }, close }: SheetProps<'plan-stop'>) {
  const t = useT(copy);
  const f = useFormat();
  const bench = useBenchOf(board);
  const [key, setKey] = useState(at);
  const [busy, setBusy] = useState(false);
  const [none, setNone] = useState(false);
  const index = bench?.slots.findIndex((slot) => slot.key === key) ?? -1;
  const slot = bench?.slots[index];
  if (!bench || !slot) return <Empty title={t('emptyPlan')} />;
  const { place, costGrosze } = slot.stop;
  const name = f.pick(place.name);
  const note = f.pick(place.note) || place.address;
  const warning = bench.warnings.get(slot.key);
  const swap = async () => {
    if (busy) return;
    setBusy(true);
    const next = await bench.swap(index);
    setBusy(false);
    setNone(next === null);
    if (!next) return feel('odmowa');
    feel('klocek');
    setKey(`${next.place.type}:${next.place.id}`);
  };
  const remove = () => {
    const { refs, stays } = bench;
    bench.remove(index);
    close();
    say(t('removed', { name }), { undo: () => bench.put(refs, stays) });
  };
  const page = place.type === 'venue' ? () => router.push('guest.venue', { venueId: place.id }) : place.type === 'event' ? () => router.push('guest.event', { eventId: place.id }) : null;
  return (
    <>
      <SheetHead key={slot.key} eyebrow={`${clockOf(slot.from)}–${clockOf(slot.to)}${warning ? ` · ${t(warning)}` : ''}`} title={name} sub={[note, costGrosze === null ? '' : costGrosze ? t('costPerson', { money: f.money(costGrosze) }) : t('free')].filter(Boolean).join(' · ') || undefined} />
      <Gap>
        {place.cover ? <div className="plan-cover k-rise" key={place.id}><Photo photo={place.cover} /></div> : null}
        <div className="pl-card pl-tight">{slot.fixed ? <Text kind="small">{t('eventTime')}</Text> : <Stepper label={t('stayLabel')} value={slot.to - slot.from} min={SHORTEST} max={720} step={15} onChange={(minutes) => bench.stay(index, minutes)} text={f.duration(slot.to - slot.from)} />}</div>
        <Button icon="swap" onPress={() => void swap()} busy={busy}>{t('swap')}</Button>
        {none ? <p className="pl-small" role="status">{t('swapNone')}</p> : null}
        <div className="pl-two">
          <Button look="quiet" icon="up" disabled={index === 0} onPress={() => bench.move(index, index - 1)}>{t('earlier')}</Button>
          <Button look="quiet" icon="down" disabled={index === bench.slots.length - 1} onPress={() => bench.move(index, index + 1)}>{t('later')}</Button>
        </div>
        <List>
          <Item icon="route" onPress={() => void open.maps(place.lat, place.lng)}>{t('go')}</Item>
          {page ? <Item icon="info" onPress={() => { close(); page(); }}>{t('open')}</Item> : null}
          <Item icon="trash" arrow={false} onPress={remove}>{t('remove')}</Item>
        </List>
      </Gap>
    </>
  );
}
