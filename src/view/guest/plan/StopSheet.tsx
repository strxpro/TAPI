import { useState } from 'react';
import { useFormat, useT } from '../../i18n/core';
import { open } from '../../feel/bridge';
import { Block, Button, feel, Line, Photo, say, Stepper, Text, toneFor, Word } from '../../kit';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { Gap } from '../ekipa/parts';
import { useBenchOf } from './bench';
import { copy } from './copy';
import { clockOf, SHORTEST } from './times';

/** Everything the fingers can do on the pile, once more as buttons. */
export default function StopSheet({ params: { board, at }, close }: SheetProps<'plan-stop'>) {
  const t = useT(copy);
  const f = useFormat();
  const bench = useBenchOf(board);
  const [key, setKey] = useState(at);
  const [busy, setBusy] = useState(false);
  const [none, setNone] = useState(false);
  const index = bench?.slots.findIndex((slot) => slot.key === key) ?? -1;
  const slot = bench?.slots[index];
  if (!bench || !slot) return <Block height={180}><h2 className="k-text k-row k-mid">{t('emptyPlan')}</h2></Block>;
  const { place, costGrosze } = slot.stop;
  const name = f.pick(place.name);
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
  return (
    <Gap>
      <Block tone={toneFor(place.id)} height={230} pad="18px 20px 20px">
        <Text kind="small">{`${clockOf(slot.from)}–${clockOf(slot.to)}${warning ? `. ${t(warning)}` : ''}`}</Text>
        <Word heading={2} valign="middle" style={{ marginRight: place.cover ? 118 : 0 }}>{name}</Word>
        <Text kind="small" style={{ marginRight: place.cover ? 118 : 0 }} lines={2}>{f.pick(place.note) || place.address}</Text>
        {place.cover ? <Photo photo={place.cover} shape="round" size={112} style={{ position: 'absolute', right: 14, bottom: 14 }} /> : null}
      </Block>
      <Block grow={0} pad="12px 14px">
        {slot.fixed ? <Text kind="small">{t('eventTime')}</Text> : <Stepper label={t('stayLabel')} value={slot.to - slot.from} min={SHORTEST} max={720} step={15} onChange={(minutes) => bench.stay(index, minutes)} text={f.duration(slot.to - slot.from)} />}
      </Block>
      <Button onPress={() => void swap()} busy={busy}>{t('swap')}</Button>
      {none ? <Text kind="small" style={{ padding: '2px 14px' }}><span role="status">{t('swapNone')}</span></Text> : null}
      <Line height={68}>
        <Button tone="block" size="small" grow={1} disabled={index === 0} onPress={() => bench.move(index, index - 1)}>{t('earlier')}</Button>
        <Button tone="block" size="small" grow={1} disabled={index === bench.slots.length - 1} onPress={() => bench.move(index, index + 1)}>{t('later')}</Button>
      </Line>
      <Line height={68}>
        <Button tone="block" size="small" grow={1} onPress={() => void open.maps(place.lat, place.lng)}>{t('go')}</Button>
        {place.type === 'venue' ? <Button tone="block" size="small" grow={1} onPress={() => { close(); router.push('guest.venue', { venueId: place.id }); }}>{t('open')}</Button> : place.type === 'event' ? <Button tone="block" size="small" grow={1} onPress={() => { close(); router.push('guest.event', { eventId: place.id }); }}>{t('open')}</Button> : null}
      </Line>
      <Button tone="block" size="small" onPress={remove}>{t('remove')}</Button>
      {costGrosze !== null ? <Text kind="note" align="middle">{t('costPerson', { money: f.money(costGrosze) })}</Text> : null}
    </Gap>
  );
}
