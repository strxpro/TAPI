/** One dish, open in its own place on the list. The price is the big thing. */
import { useEffect, useState } from 'react';
import { useMutation, useProblem } from '../../api';
import type { Allergen, DietTag, Id, L10n, Locale, MenuItem, MenuSection } from '../../api/contract';
import { ALLERGENS, TEXT } from '../../config/business';
import { LOCALES, useFormat, useLocale, useT } from '../../i18n/core';
import { BigToggle, Button, Chips, feel, Line, Photo, Segments, SwitchRow, TextButton } from '../../kit';
import { Ask, Input, noText, PhotoSource, Refused, usePhoto } from '../lokal/common';
import { DragNumber } from '../lokal/DragNumber';
import { readMoney, writeMoney } from '../lokal/money';
import { copy } from './copy';

const DIET: readonly DietTag[] = ['vegetarian', 'vegan', 'gluten_free', 'spicy'];

export interface DishProps {
  venueId: Id;
  sections: MenuSection[];
  sectionId: Id;
  item: MenuItem | null;
  onDirty(dirty: boolean): void;
  /** There is none of it today, or there is again. Said at once, without saving the rest. */
  onAvailable?(): void;
  onClose(): void;
  onRemove(): void;
}
export function Dish({ venueId, sections, sectionId, item, onDirty, onAvailable, onClose, onRemove }: DishProps) {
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
    <section className="b-dish k-rise" aria-label={f.pick(name) || t('newDish')}>
      <Input label={t('name')} focus={!item} example={t('nameExample')} value={name[language]} max={TEXT.menuItem} onChange={(text) => setName({ ...name, [language]: text })} error={wrong.name ?? problem?.fields[`name.${language}`]} />
      {item && onAvailable ? <BigToggle label={t('todayIs')} value={item.available} onChange={onAvailable} on={[t('there'), t('soldOut')]} off={[t('back'), t('soldOut')]} /> : null}
      <Ask name={t('price')}><DragNumber label={t('price')} value={price} onChange={setPrice} min={0} max={100_000} step={100} major={5} px={10} none="start" text={(value) => (value === null ? t('noPrice') : f.money(value))} read={readMoney} write={(value) => writeMoney(value, comma)} /></Ask>
      {more ? (
        <>
          <Segments label={t('language')} value={language} onChange={setLanguage} options={LOCALES.map((id) => ({ id, name: id.toUpperCase() }))} />
          <Input label={t('note')} example={t('noteExample')} rows={2} max={TEXT.menuNote} value={note[language]} onChange={(text) => setNote({ ...note, [language]: text })} error={problem?.fields[`note.${language}`]} />
          <SwitchRow value={alcohol} onChange={setAlcohol} icon="glass" sub={t('alcoholWhat')}>{t('alcohol')}</SwitchRow>
          {picked.preview ? <img className="b-pic" src={picked.preview} alt="" /> : photo ? <Photo photo={photo} height={170} radius={16} /> : null}
          <PhotoSource picked={picked} quiet onPhoto={() => setNoPhoto(false)} />
          {photo || picked.preview ? <TextButton onPress={() => (picked.clear(), setNoPhoto(true))}>{t('removePhoto')}</TextButton> : null}
          <Ask name={t('diet')}><Chips label={t('diet')} value={diet} onChange={setDiet} options={DIET.map((id) => ({ id, name: t(id) }))} /></Ask>
          <Ask name={t('allergens')}>
            <Segments label={t('allergens')} value={listing ? 'known' : allergens === null ? 'unknown' : 'none'}
              onChange={(id) => (setListing(id === 'known'), setAllergens(id === 'unknown' ? null : id === 'none' ? [] : allergens))}
              options={[{ id: 'unknown', name: t('unknown') }, { id: 'none', name: t('none') }, { id: 'known', name: t('known') }]} />
            {listing ? <Chips label={t('allergens')} value={allergens ?? []} onChange={(next) => setAllergens(next.length ? next : null)} options={(Object.keys(ALLERGENS) as Allergen[]).map((id) => ({ id, name: f.pick(ALLERGENS[id]) }))} /> : null}
          </Ask>
          {alcohol ? null : (
            <Line>
              <Input label={t('discount')} example="25" inputMode="decimal" value={regular} onChange={setRegular} error={wrong.regular ?? problem?.fields['discount.regularGrosze']} />
              <Input label={t('lowest')} example="22" inputMode="decimal" value={lowest} onChange={setLowest} error={problem?.fields['discount.lowest30Grosze']} />
            </Line>
          )}
          {sections.length > 1 ? <Ask name={t('section')}><Chips label={t('section')} value={[section]} onChange={(next) => setSection(next.find((id) => id !== section) ?? section)} options={sections.map((one) => ({ id: one.id, name: f.pick(one.name) }))} /></Ask> : null}
        </>
      ) : null}
      {save.error && !Object.keys(problem?.fields ?? {}).length ? <Refused error={save.error} /> : null}
      <Button busy={save.busy || picked.busy} onPress={() => (dirty || !item ? void send() : onClose())}>{dirty || !item ? t('save') : t('done')}</Button>
      <div className="b-dish-row">
        <TextButton onPress={() => setMore(!more)}>{more ? t('less') : t('more')}</TextButton>
        {item ? <TextButton onPress={onRemove}>{t('remove')}</TextButton> : <TextButton onPress={onClose}>{t('cancel')}</TextButton>}
      </div>
    </section>
  );
}

/** What the staff may say about a dish: there is some today, or there is none. */
export function DishToday({ item, onAvailable, onClose }: { item: MenuItem; onAvailable(): void; onClose(): void }) {
  const t = useT(copy);
  const f = useFormat();
  return (
    <section className="b-dish k-rise" aria-label={f.pick(item.name)}>
      <h3>{f.pick(item.name)}</h3>
      <BigToggle label={t('todayIs')} value={item.available} onChange={onAvailable} on={[t('there'), t('soldOut')]} off={[t('back'), t('soldOut')]} />
      <Button onPress={onClose}>{t('done')}</Button>
    </section>
  );
}
