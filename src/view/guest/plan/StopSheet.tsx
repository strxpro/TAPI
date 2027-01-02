import { useState } from 'react';
import { useFormat, useT } from '../../i18n/core';
import { open } from '../../feel/bridge';
import { Button, Chip, Empty, feel, Item, List, say, SheetHead, Stepper } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { overFoot } from '../miasto/foot';
import { useBenchOf } from './bench';
import { hueOf, Thing } from './Board';
import { copy } from './copy';
import { usePlanCurrency } from './Purse';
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
  const currency = usePlanCurrency(bench?.draft);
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
    say(t('removed', { name }), { undo: () => bench.put(refs, stays), ...overFoot() });
  };
  const page = place.type === 'venue' ? () => router.push('guest.venue', { venueId: place.id }) : place.type === 'event' ? () => router.push('guest.event', { eventId: place.id }) : null;
  const checks = place.check ?? [];
  return (
    <div className="pl-sheet pl-one" {...hueOf(place)}>
      <div key={slot.key} className="pl-one-head">
        <span aria-hidden="true"><Thing place={place} size={148} /></span>
        <SheetHead eyebrow={`${clockOf(slot.from)}–${clockOf(slot.to)}${warning ? ` · ${t(warning)}` : ''}`} title={name} sub={[note, costGrosze === null ? t('priceThere') : costGrosze ? t('costPerson', { money: f.money(costGrosze, { currency }) }) : t('free')].filter(Boolean).join(' · ') || undefined} />
      </div>
      {slot.fixed ? <p className="pl-fine">{t('eventTime')}</p> : <Stepper label={t('stayLabel')} value={slot.to - slot.from} min={SHORTEST} max={720} step={15} onChange={(minutes) => bench.stay(index, minutes)} text={f.duration(slot.to - slot.from)} />}
      <Button icon="swap" onPress={() => void swap()} busy={busy}>{t('swap')}</Button>
      {none ? <p className="pl-fine" role="status">{t('swapNone')}</p> : null}
      <div className="pl-two">
        <Button look="quiet" icon="up" disabled={index === 0} onPress={() => bench.move(index, index - 1)}>{t('earlier')}</Button>
        <Button look="quiet" icon="down" disabled={index === bench.slots.length - 1} onPress={() => bench.move(index, index + 1)}>{t('later')}</Button>
      </div>
      {bench.days.length > 1 ? (
        <div className="pl-tools" role="group" aria-label={t('otherDay')}>
          {bench.days.filter((one) => one.day !== bench.day && !one.full).slice(0, 6).map((one) => <Chip key={one.day} icon="calendar" onPress={() => { feel('klocek'); bench.carry(index, one.day); close(); say(t('carried', { day: f.day(one.date) })); }}>{f.date(one.date)}</Chip>)}
        </div>
      ) : null}
      <List>
        <Item icon="route" onPress={() => sheets.open('way', { lat: place.lat, lng: place.lng, name: f.pick(place.name), distanceM: null })}>{t('go')}</Item>
        {page ? <Item icon="info" onPress={() => { close(); page(); }}>{t('open')}</Item> : null}
        {place.link && checks.length ? <Item icon="globe" onPress={() => void open.url(place.link!)}>{t(checks.length > 1 ? 'checkBoth' : checks[0] === 'hours' ? 'checkHours' : 'checkPrice')}</Item> : null}
        <Item icon="trash" arrow={false} onPress={remove}>{t('remove')}</Item>
      </List>
    </div>
  );
}
