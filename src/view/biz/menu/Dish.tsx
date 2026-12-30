/** One dish, open in its own place on the list. The price is the big thing. */
import { useEffect, useState } from 'react';
import { useMutation, useProblem } from '../../api';
import type { Allergen, DietTag, Id, L10n, Locale, MenuItem, MenuSection } from '../../api/contract';
import { ALLERGENS, TEXT } from '../../config/business';
import { LOCALES, useFormat, useLocale, useT } from '../../i18n/core';
import { Area, BigToggle, Button, Chips, Choice, feel, Field, Photo, Text, TextButton, Toggle, Word, type Tone } from '../../kit';
import { noText, PhotoSource, Refused, usePhoto, Write } from '../lokal/common';
import { DragNumber } from '../lokal/DragNumber';
import { readMoney, writeMoney } from '../lokal/money';
import { copy } from './copy';

const DIET: readonly DietTag[] = ['vegetarian', 'vegan', 'gluten_free', 'spicy'];

export interface DishProps {
  venueId: Id;
  sections: MenuSection[];
  sectionId: Id;
  item: MenuItem | null;
  tone: Tone;
  onDirty(dirty: boolean): void;
  /** There is none of it today, or there is again. Said at once, without saving the rest. */
  onAvailable?(): void;
  onClose(): void;
  onRemove(): void;
}
export function Dish({ venueId, sections, sectionId, item, tone, onDirty, onAvailable, onClose, onRemove }: DishProps) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const comma = locale === 'en' ? '.' : ',';
  const [language, setLanguage] = useState<Locale>('pl');
  const [name, setName] = useState<L10n>(item?.name ?? noText());
  const [note, setNote] = useState<L10n>(item?.note ?? noText());
  const [price, setPrice] = useState<number | null>(item ? item.priceGrosze : 2000);
  const [regular, setRegular] = useState(item?.discount ? writeMoney(item.discount.regularGrosze, comma) : '');
  const [lowest, setLowest] = useState(item?.discount ? writeMoney(item.discount.lowest30Grosze, comma) : '');
  const [allergens, setAllergens] = useState<Allergen[] | null>(item?.allergens ?? null);
  const [listing, setListing] = useState(Boolean(item?.allergens?.length));
  const [diet, setDiet] = useState<DietTag[]>(item?.diet ?? []);
  const [alcohol, setAlcohol] = useState(item?.alcohol ?? false);
  const [section, setSection] = useState(sectionId);
  const [more, setMore] = useState(false);
  const [noPhoto, setNoPhoto] = useState(false);
  const [wrong, setWrong] = useState<{ name?: string; regular?: string }>({});
  const picked = usePhoto('menu');
  const save = useMutation('biz.menu.saveItem');
  const problem = useProblem(save.error);

  const now = JSON.stringify([name, note, price, regular, lowest, allergens, diet, alcohol, section, noPhoto, picked.photo?.ref]);
  const [start] = useState(now);
  const dirty = now !== start;
  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  const send = async () => {
    // Alcohol is never sold cheaper.
    const usual = alcohol ? null : readMoney(regular);
    const low = alcohol ? null : readMoney(lowest);
    const bad = { ...(!name.pl.trim() && { name: t('name') }), ...((usual === undefined || low === undefined || (usual === null) !== (low === null) || (usual !== null && usual <= (price ?? Infinity))) && { regular: t('badPrice') }) };
    setWrong(bad);
    if (Object.keys(bad).length) {
      if (bad.name) setLanguage('pl');
      if (bad.regular) setMore(true);
      feel('opor');
      return;
    }
    const done = await save.run({
      venueId,
      sectionId: section,
      ...(item && { itemId: item.id }),
      item: {
        name, note, priceGrosze: price, allergens, diet, alcohol, available: item?.available ?? true,
        discount: !alcohol && usual != null && low != null ? { regularGrosze: usual, lowest30Grosze: low } : null,
        ...(picked.photo ? { photo: picked.photo } : noPhoto ? { photo: null } : {}),
      },
    });
    if (!done.ok) return;
    feel('zgoda');
    onClose();
  };
  const photo = noPhoto ? null : item?.photo ?? null;

  return (
    <section className="b-dish b-own-in" data-tone={tone} aria-label={f.pick(name) || t('newDish')}>
      <div className="b-own">
      <Write height={76} autoFocus={!item} label={t('name')} value={name[language]} max={TEXT.menuItem} onChange={(text) => setName({ ...name, [language]: text })} error={wrong.name ?? problem?.fields[`name.${language}`]} />
      {item && onAvailable ? <BigToggle label={t('todayIs')} height={76} tone="tint" value={item.available} onChange={onAvailable} on={[t('there'), t('soldOut')]} off={[t('back'), t('soldOut')]} offTone="flip" /> : null}
      <DragNumber height={150} label={t('price')} value={price} onChange={setPrice} min={0} max={100_000} step={100} major={5} px={10} none="start" text={(value) => (value === null ? t('noPrice') : f.money(value))} read={readMoney} write={(value) => writeMoney(value, comma)} />
      <Toggle label={t('alcoholWhat')} height={60} value={alcohol} onChange={setAlcohol} on={[t('alcohol'), t('noAlcohol')]} off={[t('alcohol'), t('noAlcohol')]} onTone="flip" offTone="flip" />
      {more ? (
        <>
          <Choice label={t('language')} height={56} tone="tint" activeTone="flip" value={language} onChange={setLanguage} options={LOCALES.map((id) => ({ id, name: id.toUpperCase() }))} />
          <Area label={t('note')} tone="tint" rows={2} max={TEXT.menuNote} value={note[language]} onChange={(text) => setNote({ ...note, [language]: text })} error={problem?.fields[`note.${language}`]} />
          {picked.preview ? <img className="b-pic" src={picked.preview} alt="" /> : photo ? <Photo photo={photo} height={170} radius={28} /> : null}
          <PhotoSource picked={picked} height={72} quiet onPhoto={() => setNoPhoto(false)} />
          {photo || picked.preview ? <TextButton onPress={() => (picked.clear(), setNoPhoto(true))}>{t('removePhoto')}</TextButton> : null}
          <Text kind="small">{t('diet')}</Text>
          <Chips label={t('diet')} value={diet} onChange={setDiet} options={DIET.map((id) => ({ id, name: t(id) }))} />
          <Text kind="small">{t('allergens')}</Text>
          <Choice label={t('allergens')} letters="text" height={60} tone="tint" activeTone="flip" value={listing ? 'known' : allergens === null ? 'unknown' : 'none'}
            onChange={(id) => (setListing(id === 'known'), setAllergens(id === 'unknown' ? null : id === 'none' ? [] : allergens))}
            options={[{ id: 'unknown', name: t('unknown') }, { id: 'none', name: t('none') }, { id: 'known', name: t('known') }]} />
          {listing ? <Chips label={t('allergens')} value={allergens ?? []} onChange={(next) => setAllergens(next.length ? next : null)} options={(Object.keys(ALLERGENS) as Allergen[]).map((id) => ({ id, name: f.pick(ALLERGENS[id]) }))} /> : null}
          {alcohol ? null : (
            <>
              <Text kind="small">{t('discount')}</Text>
              <Field label={t('discount')} tone="tint" inputMode="decimal" value={regular} onChange={setRegular} error={wrong.regular ?? problem?.fields['discount.regularGrosze']} />
          <Field label={t('lowest')} tone="tint" inputMode="decimal" value={lowest} onChange={setLowest} error={problem?.fields['discount.lowest30Grosze']} />
            </>
          )}
          {sections.length > 1 ? <Chips label={t('section')} value={[section]} onChange={(next) => setSection(next.find((id) => id !== section) ?? section)} options={sections.map((one) => ({ id: one.id, name: f.pick(one.name) }))} /> : null}
        </>
      ) : null}
      {save.error && !Object.keys(problem?.fields ?? {}).length ? <Refused error={save.error} /> : null}
      <Button tone="flip" busy={save.busy || picked.busy} onPress={() => (dirty || !item ? void send() : onClose())}>{dirty || !item ? t('save') : t('done')}</Button>
      <div className="k-text k-small b-dish-row">
        <TextButton onPress={() => setMore(!more)}><u>{more ? t('less') : t('more')}</u></TextButton>
        {item ? <TextButton onPress={onRemove}>{t('remove')}</TextButton> : <TextButton onPress={onClose}>{t('cancel')}</TextButton>}
      </div>
      </div>
    </section>
  );
}

/** What the staff may say about a dish: there is some today, or there is none. */
export function DishToday({ item, tone, onAvailable, onClose }: { item: MenuItem; tone: Tone; onAvailable(): void; onClose(): void }) {
  const t = useT(copy);
  const f = useFormat();
  return (
    <section className="b-dish b-own-in" data-tone={tone} aria-label={f.pick(item.name)}>
      <div className="b-own">
        <Word height={76} valign="middle" heading={2}>{f.pick(item.name)}</Word>
        <BigToggle label={t('todayIs')} height={96} tone="tint" value={item.available} onChange={onAvailable} on={[t('there'), t('soldOut')]} off={[t('back'), t('soldOut')]} offTone="flip" />
        <Button tone="flip" onPress={onClose}>{t('done')}</Button>
      </div>
    </section>
  );
}
