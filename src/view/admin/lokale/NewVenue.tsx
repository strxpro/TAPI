import { useCallback, useRef, useState } from 'react';
import { isApiError, useMutation, useProblem, useQuery } from '../../api';
import type { LatLng, VenueKind } from '../../api/contract';
import { TEXT, VENUE_KINDS } from '../../config/business';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, Chips, feel, Field, Line, say, Screen, Text, toneFor, Word } from '../../kit';
import { router, sheets, useBlock } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Where } from '../kolejka/Card';
import { Refused } from '../ludzie/shared';
import { copy } from './copy';

const KINDS = Object.keys(VENUE_KINDS) as VenueKind[];

/** From the street, in under a minute: name, kind, address, pin. */
export default function NewVenue({ entryKey }: ScreenProps<'admin.venue-new'>) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  const create = useMutation('admin.venues.create');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<VenueKind | null>(null);
  const [address, setAddress] = useState('');
  const [at, setAt] = useState<LatLng | null>(null);
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState(false);
  const problem = useProblem(create.error);
  const twinId = isApiError(create.error, 'conflict') && create.error.details.reason === 'duplicate_venue' ? create.error.details.id : null;
  const refused = isApiError(create.error, 'invalid') ? (problem?.fields ?? {}) : {};
  const [leaving, setLeaving] = useState(false);
  const free = useRef(false);
  const ask = useCallback(() => {
    if (free.current) return false;
    feel('opor');
    setLeaving(true);
    return true;
  }, []);
  useBlock(entryKey, !done && Boolean(name.trim() || address.trim() || at), ask);
  const drop = () => {
    free.current = true;
    router.back();
  };

  const need = (text: string) => (tried && !text.trim() ? words.fields.required : undefined);
  const pin = async () => {
    const point = await sheets.ask('city-pin', { at });
    if (point) setAt(point);
  };
  const send = async (notDuplicate = false) => {
    setTried(true);
    if (!name.trim() || !kind || !address.trim() || !at) return;
    const made = await create.run({ name: name.trim(), kind, address: address.trim(), ...at, ...(notDuplicate && { notDuplicate }) });
    if (!made.ok) return;
    free.current = true;
    setDone(true);
    say(t('added'));
    router.replace('admin.venue', { venueId: made.value.id });
  };
  return (
    <Screen scroll nav={false} onClose={() => router.back()} left={t('newTitle')} footer={leaving ? (
      <Line height={84}>
        <Block tone="no" pad="16px 18px" onPress={drop}><Word align="middle" valign="middle">{t('drop')}</Word></Block>
        <Block tone="yes" grow={1.4} pad="16px 18px" onPress={() => setLeaving(false)}><Word align="middle" valign="middle">{t('stay')}</Word></Block>
      </Line>
    ) : twinId ? null : <Button busy={create.busy} onPress={() => void send()}>{t('put')}</Button>}>
      <Block tone="number" grow={0} pad={0} morph="venue-new">
        <Field tone="number" look="word" label={t('name')} value={name} onChange={setName} maxLength={TEXT.venueName} autoComplete="off" autoCapitalize="words" error={need(name) ?? refused.name} />
      </Block>
      <div style={{ flex: 'none', margin: '10px 0 8px' }}>
        <Text kind="small" style={{ margin: '0 16px 10px' }}>{tried && !kind ? `${t('kind')}. ${words.fields.required}` : t('kind')}</Text>
        <Chips<VenueKind> label={t('kind')} value={kind ? [kind] : []} onChange={(next) => setKind(next.at(-1) ?? null)} options={KINDS.map((id) => ({ id, name: words.venueKinds[id] }))} />
      </div>
      <Field label={t('street')} value={address} onChange={setAddress} maxLength={TEXT.address} autoComplete="off" error={need(address) ?? refused.address} />
      <Block tone={at ? 'block' : tried ? 'open' : 'sky'} height={at ? 210 : 112} pad={at ? 8 : '18px 24px'} label={t(at ? 'pinSet' : 'pinAsk')} onPress={() => void pin()}>
        {at ? <Where at={at} pins={[]} zoom={16} /> : <Word align="middle" valign="middle">{t('pinAsk')}</Word>}
        {at ? <Text kind="small" style={{ margin: '8px 14px 4px' }}>{t('pinSet')}</Text> : tried ? <Text kind="small">{t('pinNeeded')}</Text> : null}
      </Block>
      {twinId ? <Twin id={twinId} busy={create.busy} onAnother={() => void send(true)} /> : <Refused error={create.error} />}
    </Screen>
  );
}

/** The venue that is there already, not a message about it. */
function Twin({ id, busy, onAnother }: { id: string; busy: boolean; onAnother(): void }) {
  const t = useT(copy);
  const twin = useQuery('admin.venues.get', { venueId: id });
  const name = twin.data?.venue.name;
  return (
    <>
      <Block tone={toneFor(id)} height={190} pad="20px 24px 18px" role="alert" morph={`venue-${id}`} onPress={(press) => router.push('admin.venue', { venueId: id }, press)}>
        <Word valign="middle" style={{ marginBottom: 8 }}>{name ? t('exists', { name }) : t('exists', { name: '' }).replace(/:\s*$/, '')}</Word>
        <Text kind="small">{t('existsBody')}</Text>
      </Block>
      <Button tone="block" busy={busy} onPress={onAnother}>{t('another')}</Button>
    </>
  );
}
