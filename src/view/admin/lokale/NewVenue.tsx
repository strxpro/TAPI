import { useCallback, useRef, useState } from 'react';
import { isApiError, useMutation, useProblem, useQuery } from '../../api';
import type { LatLng, VenueKind } from '../../api/contract';
import { CITY, TEXT, VENUE_KINDS } from '../../config/business';
import { dateKey, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, Chips, feel, Field, KIND_ICON, Line, say, Screen, SwitchRow, Text, TextButton, Word } from '../../kit';
import { router, sheets, useBlock } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Where } from '../kolejka/Card';
import { Refused } from '../ludzie/shared';
import { Group, Lead, Note, Title } from '../parts';
import { copy } from './copy';
import { listedByHand } from './listed';
import './lokale.css';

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
  /** From public data: the place itself is not in TAPI, so its card says where we know it from and since when. */
  const list = useMutation('admin.venues.saveListed');
  const [today] = useState(() => dateKey(Date.now(), CITY.timezone));
  const [listed, setListed] = useState(false);
  const [website, setWebsite] = useState('');
  const [phone, setPhone] = useState('');
  const [checkedOn, setCheckedOn] = useState(today);
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState(false);
  const { error, busy } = listed ? list : create;
  const problem = useProblem(error);
  const twinId = isApiError(error, 'conflict') && error.details.reason === 'duplicate_venue' ? error.details.id : null;
  const refused: Record<string, string> = isApiError(error, 'invalid') ? (problem?.fields ?? {}) : {};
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
    const card = { name: name.trim(), kind, address: address.trim(), ...at };
    if (listed && !website.trim()) return;
    const made = listed
      ? await list.run({ place: listedByHand(card, website, phone, checkedOn), ...(notDuplicate && { notDuplicate }) })
      : await create.run({ ...card, ...(notDuplicate && { notDuplicate }) });
    if (!made.ok) return;
    const id = 'venue' in made.value ? made.value.venue.id : made.value.id;
    free.current = true;
    setDone(true);
    say(t('added'));
    router.replace('admin.venue', { venueId: id });
  };
  return (
    <Screen scroll nav={false} onClose={() => router.back()} footer={leaving ? (
      <Line>
        <Button look="quiet" onPress={drop}>{t('drop')}</Button>
        <Button onPress={() => setLeaving(false)}>{t('stay')}</Button>
      </Line>
    ) : twinId ? undefined : <Button busy={busy} onPress={() => void send()}>{t('put')}</Button>}>
      <Title>{t('newTitle')}</Title>
      <Field look="word" label={t('name')} value={name} onChange={setName} maxLength={TEXT.venueName} autoComplete="off" autoCapitalize="words" error={need(name) ?? refused.name} />
      <Group title={t('kind')}>
        <Chips<VenueKind> label={t('kind')} value={kind ? [kind] : []} onChange={(next) => setKind(next.at(-1) ?? null)} options={KINDS.map((id) => ({ id, name: words.venueKinds[id], icon: KIND_ICON[id] }))} />
        {tried && !kind ? <Note alert>{words.fields.required}</Note> : null}
      </Group>
      <Group title={t('pin')}>
        <Field label={t('street')} value={address} onChange={setAddress} maxLength={TEXT.address} autoComplete="off" error={need(address) ?? refused.address} />
        {at ? (
          <>
            <Where at={at} pins={[]} zoom={16} />
            <TextButton onPress={() => void pin()}>{t('pinSet')}</TextButton>
          </>
        ) : <Lead look="paper" icon="pin" title={t('pinAsk')} sub={t('pinNeeded')} label={t('pinAsk')} onPress={() => void pin()} />}
        {tried && !at ? <Note alert>{words.fields.required}</Note> : null}
      </Group>
      <SwitchRow icon="globe" sub={t('listedSub')} value={listed} onChange={setListed}>{t('listed')}</SwitchRow>
      {listed ? (
        <div className="lo-form">
          <Field label={t('website')} value={website} onChange={setWebsite} type="url" inputMode="url" autoCapitalize="none" autoComplete="off" maxLength={500} error={need(website) ?? refused.website ?? refused.sources} />
          <Field label={t('phone')} value={phone} onChange={setPhone} type="tel" inputMode="tel" autoComplete="off" maxLength={30} error={refused.phone} />
          <Field label={t('checkedOn')} value={checkedOn} onChange={setCheckedOn} type="date" max={today} error={need(checkedOn) ?? refused.checkedOn} />
        </div>
      ) : <TextButton onPress={() => router.replace('admin.venue-file')}>{t('file')}</TextButton>}
      {twinId ? <Twin id={twinId} busy={busy} onAnother={() => void send(true)} /> : <Refused error={error} />}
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
      <Block tone="open" role="alert" morph={`venue-${id}`} onPress={(press) => router.push('admin.venue', { venueId: id }, press)}>
        <Word heading={2}>{name ? t('exists', { name }) : t('exists', { name: '' }).replace(/:\s*$/, '')}</Word>
        <Text kind="small">{t('existsBody')}</Text>
      </Block>
      <Button look="quiet" busy={busy} onPress={onAnother}>{t('another')}</Button>
    </>
  );
}
