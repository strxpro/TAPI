import { useEffect, useRef, useState } from 'react';
import { useMutation, useProblem, useQuery } from '../../api';
import type { InterestId, L10n, LatLng, Locale, Mood, NewPhoto, Spot, WeekHours } from '../../api/contract';
import { TEXT } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Area, Block, Button, Chips, Choice, Empty, feel, Field, say, Screen, Stack, Stepper, Text, Toggle, Wait } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Refused, Trouble, useWords } from '../ludzie/shared';
import { copy } from './copy';
import { Cover, DraftNote, groszeOf, Languages, NO_TEXT, PinBlock, priceText, SecondThought, showWrong, useDraft, wrongLanguage } from './form';
import { usualWeek, Week } from './Week';

interface SpotForm {
  name: L10n;
  note: L10n;
  pin: LatLng | null;
  address: string;
  price: string;
  stay: number;
  moods: Mood[];
  interests: InterestId[];
  week: WeekHours | null;
  cover: NewPhoto | null;
  active: boolean;
}

function formOf(spot: Spot | null): SpotForm {
  if (!spot) return { name: NO_TEXT, note: NO_TEXT, pin: null, address: '', price: '0', stay: 30, moods: [], interests: [], week: null, cover: null, active: true };
  const cover: NewPhoto | null = spot.cover && { ref: spot.cover.ref, width: spot.cover.width, height: spot.cover.height, color: spot.cover.color, focal: spot.cover.focal };
  return { name: spot.name, note: spot.note, pin: { lat: spot.lat, lng: spot.lng }, address: spot.address ?? '', price: priceText(spot.priceGrosze), stay: spot.stayMin, moods: spot.moods, interests: spot.interests, week: spot.week, cover, active: spot.active };
}

export default function SpotEdit({ params: { spotId }, entryKey }: ScreenProps<'admin.spot-edit'>) {
  const t = useT(copy);
  const words = useWords();
  const spots = useQuery('admin.spots.list', {}, { enabled: spotId !== undefined });
  const back = () => router.back();
  if (spotId === undefined) return <Editor spot={null} entryKey={entryKey} />;
  if (spots.status === 'loading') return <Screen onClose={back}><Wait blocks={[1.6, 0.6, 1, 0.6]} /></Screen>;
  if (spots.status === 'error') return <Screen onClose={back}><Trouble error={spots.error} onAgain={spots.refetch} /></Screen>;
  const spot = spots.data.find(({ id }) => id === spotId);
  if (!spot) return <Screen onClose={back}><Stack><Empty title={t('gone')} next={{ name: words.buttons.back, onPress: back }}>{t('goneText')}</Empty></Stack></Screen>;
  return <Editor key={spot.id} spot={spot} entryKey={entryKey} />;
}

function Editor({ spot, entryKey }: { spot: Spot | null; entryKey: string }) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const { form, set, dirty, found, drop } = useDraft<SpotForm>(`admin.draft.spot.${spot?.id ?? 'new'}`, formOf(spot));
  const own = useLocale();
  const [locale, setLocale] = useState<Locale>(spot ? own : 'pl');
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const save = useMutation('admin.spots.save');
  const problem = useProblem(save.error);
  const remove = useMutation('admin.spots.remove', { onSuccess: () => { say(t('removedDone')); if (router.screen.key === entryKey) router.back(); } });
  const errors: Record<string, string | undefined> = { ...problem?.fields, ...wrong };
  useEffect(() => {
    const other = problem && wrongLanguage(problem.fields, locale);
    if (other) setLocale(other);
    if (problem) showWrong();
    // Once for every answer of the server.
  }, [save.error]);

  const change = (next: Partial<SpotForm>) => {
    set(next);
    if (Object.keys(wrong).length) setWrong({});
  };
  const send = async () => {
    const price = groszeOf(form.price) ?? 0;
    const missing: Record<string, string> = {};
    if (!form.pin) missing['pin'] = t('pinMissing');
    if (Number.isNaN(price)) missing['priceGrosze'] = words.fields.format;
    if (!form.name.pl.trim()) missing['name.pl'] = words.fields.required;
    setWrong(missing);
    if (Object.keys(missing).length || !form.pin) {
      if (missing['name.pl']) setLocale('pl');
      feel('odmowa');
      return showWrong();
    }
    const done = await save.run({
      ...(spot && { spotId: spot.id }),
      spot: { name: form.name, note: form.note, ...form.pin, address: form.address.trim() || null, priceGrosze: price, stayMin: form.stay, moods: form.moods, interests: form.interests, week: form.week, active: form.active, cover: form.cover },
    });
    if (!done.ok) return;
    feel('zgoda');
    drop();
    say(words.done.saved);
    router.back();
  };

  return (
    <Screen scroll scrollRef={box} left={spot ? t('spots') : t('newSpot')} onClose={() => router.back()} footer={<Button tone="yes" busy={save.busy} disabled={!dirty} onPress={() => void send()}>{t('save')}</Button>}>
      {found && dirty ? <DraftNote onDrop={drop} /> : null}
      <Block tone="number" grow={0} pad="10px 6px 14px" morph={spot ? `spot-${spot.id}` : 'spot-new'}>
        <Field look="word" tone="number" label={t('name')} value={form.name[locale]} onChange={(text) => change({ name: { ...form.name, [locale]: text } })} maxLength={TEXT.venueName} error={errors[`name.${locale}`]} autoComplete="off" />
      </Block>
      <Languages value={locale} onChange={setLocale} texts={[form.name, form.note]} />
      <Area label={t('note')} value={form.note[locale]} onChange={(text) => change({ note: { ...form.note, [locale]: text } })} max={TEXT.menuNote} rows={2} error={errors[`note.${locale}`]} />
      <Toggle label={t('inPlansLabel')} value={form.active} onChange={(active) => change({ active })} on={[t('inPlans'), t('hide')]} off={[t('show'), t('hidden')]} onTone="yes" offTone="no" />
      <Cover photo={form.cover} onChange={(cover) => change({ cover })} purpose="spot" title={form.name.pl} />
      <PinBlock at={form.pin} name={form.name[locale] || form.name.pl} onChange={(pin) => change({ pin })} error={errors['pin'] ?? errors['lat'] ?? errors['lng']} />
      <Field label={t('address')} value={form.address} onChange={(address) => change({ address })} maxLength={TEXT.address} error={errors['address']} autoComplete="street-address" />
      <Field label={t('priceSpot')} value={form.price} onChange={(price) => change({ price })} inputMode="decimal" end="zł" hint={t('priceSpotHint')} error={errors['priceGrosze']} />
      <Block tone="card" grow={0} pad="16px 20px">
        <Text kind="small">{t('stay')}</Text>
        <Stepper label={t('stay')} value={form.stay} min={5} max={480} step={form.stay >= 60 ? 15 : 5} onChange={(stay) => change({ stay })} text={f.duration(form.stay)} />
      </Block>
      <Text kind="small" style={{ padding: '8px 16px 0' }}>{t('moods')}</Text>
      <Chips<Mood> label={t('moods')} value={form.moods} onChange={(moods) => change({ moods })} options={(Object.keys(words.moods) as Mood[]).map((id) => ({ id, name: words.moods[id] }))} />
      <Text kind="small" style={{ padding: '8px 16px 0' }}>{t('interests')}</Text>
      <Chips<InterestId> label={t('interests')} value={form.interests} onChange={(interests) => change({ interests })} options={(Object.keys(words.interests) as InterestId[]).map((id) => ({ id, name: words.interests[id] }))} />
      <Choice label={t('hours')} height={64} letters="text" value={form.week ? 'hours' : 'always'} onChange={(next) => change({ week: next === 'hours' ? usualWeek() : null })} options={[{ id: 'always', name: t('always') }, { id: 'hours', name: t('withHours') }]} />
      {form.week ? <Week week={form.week} onChange={(week) => change({ week })} errors={errors} /> : null}
      <Refused error={save.error} />
      {spot ? (
        <>
          <Refused error={remove.error} />
          <SecondThought name={t('remove')} effect={t('removeEffect')} leaving={(count) => t('removing', { count })} busy={remove.busy} onGo={() => { drop(); void remove.run({ spotId: spot.id }); }} />
        </>
      ) : null}
    </Screen>
  );
}
