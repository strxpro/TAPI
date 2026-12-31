/**
 * One dish, open in its own place on the list, put together from the things themselves: its picture on a coloured table,
 * the name and the price written beside it, the signs of a diet that jump onto the table. Pushed off it, there is none today.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMutation, useProblem } from '../../api';
import type { Allergen, DietTag, Id, L10n, Locale, MenuItem, MenuSection } from '../../api/contract';
import { Written } from '../../guest/ustawienia/Pole';
import { SIGNS, Thingy } from '../../guest/lokal/Dish';
import { Thing } from '../../guest/lokal/menu-art';
import { ALLERGENS, TEXT } from '../../config/business';
import { LOCALES, useFormat, useLocale, useT } from '../../i18n/core';
import { BigToggle, Button, Chips, feel, Icon, Line, Photo, Segments, SwitchRow, TextButton } from '../../kit';
import { clamp, onDraw, rubber, Spring, SPRINGS, useDrag } from '../../motion';
import { Ask, Input, noText, PhotoSource, Refused, useBiz, usePhoto } from '../lokal/common';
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
  const [shooting, setShooting] = useState(false);
  const { venue } = useBiz();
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
  const missing = wrong.name ?? problem?.fields[`name.${language}`];
  const place = sections.find((one) => one.id === section)?.name ?? noText();
  /** Drawn from what has just been written: „Zupa” is a bowl before it is saved. */
  const drawn: MenuItem = { id: item?.id ?? 'new', name, note, priceGrosze: price, discount: null, allergens, diet, photo, available: item?.available ?? true, alcohol };
  const turn = (one: DietTag) => {
    const on = !diet.includes(one);
    feel(on ? 'klocek' : 'cofnij');
    setDiet(on ? [...diet, one] : diet.filter((id) => id !== one));
  };

  return (
    <section className="b-dish bd k-rise" aria-label={f.pick(name) || t('newDish')}>
      <div className="bd-table">
        <Written label={t('name')} autoFocus={!item} autoCapitalize="sentences" enterKeyHint="done" example={t('nameExample')} value={name[language]} max={TEXT.menuItem} onChange={(text) => setName({ ...name, [language]: text })} wrong={missing} />
        {missing ? <p role="alert">{missing}</p> : null}
        <div className="bd-row">
          <Plate available={item?.available ?? true} onAvailable={item ? onAvailable : undefined} label={t('photo')} open={shooting} onPhoto={() => setShooting(!shooting)}>
            {picked.preview ? <img src={picked.preview} alt="" /> : photo ? <Photo photo={photo} radius={20} /> : <Thingy dish={drawn} section={place} kind={venue?.kind ?? 'other'} />}
          </Plate>
          <div className="bd-signs" role="group" aria-label={t('diet')}>
            {DIET.map((id) => (
              <button key={id} type="button" role="checkbox" aria-checked={diet.includes(id)} aria-label={t(id)} data-press="" onClick={() => turn(id)}>
                <Thing name={SIGNS[id]} /><small aria-hidden="true">{t(id)}</small>
              </button>
            ))}
          </div>
        </div>
        {shooting ? (
          <div className="bd-shoot k-quick">
            <PhotoSource picked={picked} quiet onPhoto={() => (setNoPhoto(false), setShooting(false))} />
            {photo || picked.preview ? <TextButton onPress={() => (picked.clear(), setNoPhoto(true), setShooting(false))}>{t('removePhoto')}</TextButton> : null}
          </div>
        ) : null}
        <DragNumber label={t('price')} value={price} onChange={setPrice} min={0} max={100_000} step={100} major={5} px={10} none="start" text={(value) => (value === null ? t('noPrice') : f.money(value))} read={readMoney} write={(value) => writeMoney(value, comma)} />
      </div>
      {item && onAvailable ? <BigToggle label={t('todayIs')} value={item.available} onChange={onAvailable} on={[t('there'), t('soldOut')]} off={[t('back'), t('soldOut')]} /> : null}
      {more ? (
        <div className="bd-more">
          <Segments label={t('language')} value={language} onChange={setLanguage} options={LOCALES.map((id) => ({ id, name: id.toUpperCase() }))} />
          <Input label={t('note')} example={t('noteExample')} rows={2} max={TEXT.menuNote} value={note[language]} onChange={(text) => setNote({ ...note, [language]: text })} error={problem?.fields[`note.${language}`]} />
          <SwitchRow value={alcohol} onChange={setAlcohol} icon="glass" sub={t('alcoholWhat')}>{t('alcohol')}</SwitchRow>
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
        </div>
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

/** How far the dish goes when there is none of it: a corner stays on the table, so it can be pulled back. */
const AWAY = 0.74;

/** The dish on the table. The finger pushes it off to the left and pulls it back; the big switch below says the same in words. */
function Plate({ available, onAvailable, label, open = false, onPhoto, children }: { available: boolean; onAvailable?: (() => void) | undefined; label?: string; open?: boolean; onPhoto?(): void; children: ReactNode }) {
  const thing = useRef<HTMLSpanElement>(null);
  const [at] = useState(() => new Spring(available ? 0 : 1, SPRINGS.tab));
  const from = useRef({ p: 0, far: 1, side: 0 });
  useEffect(() => {
    const draw = () => {
      const el = thing.current;
      if (!el) return;
      el.style.transform = `translateX(${(-at.p * AWAY * 100).toFixed(1)}%) rotate(${(-at.p * 16).toFixed(1)}deg)`;
      el.style.opacity = (1 - clamp(at.p, 0, 1) * 0.45).toFixed(2);
    };
    const off = onDraw(draw);
    draw();
    return () => {
      off();
      at.stop();
    };
  }, [at]);
  const place = available ? 0 : 1;
  useEffect(() => void (at.t !== place && at.tune(SPRINGS.tab).to(place)), [at, place]);
  const drag = useDrag({
    axis: 'x',
    disabled: !onAvailable,
    onStart() {
      from.current = { p: at.p, far: (thing.current?.offsetWidth ?? 1) * AWAY, side: place };
      feel('dotyk');
    },
    onMove({ dx }) {
      const goal = from.current.p - dx / from.current.far;
      const inside = clamp(goal, 0, 1);
      at.set(inside + (goal === inside ? 0 : rubber(goal - inside, 0.16)));
      const side = inside > 0.5 ? 1 : 0;
      if (side === from.current.side) return;
      from.current.side = side;
      feel(side === place ? 'przeskok' : 'prog');
    },
    onEnd({ vx, cancelled }) {
      const v = -vx / from.current.far;
      const next = cancelled ? place : at.p + v * 0.12 > 0.5 ? 1 : 0;
      at.tune(next === place ? SPRINGS.recoil : SPRINGS.tab).to(next, v);
      if (next !== place) onAvailable?.();
    },
  });
  return (
    <div className="bd-plate" data-own-drag="" onPointerDown={drag.onPointerDown} style={onAvailable ? drag.style : undefined}>
      <span ref={thing} className="bd-thing" aria-hidden="true">{children}</span>
      {onPhoto ? <button type="button" className="bd-camera" data-press="" aria-label={label} aria-expanded={open} onPointerDown={(event) => event.stopPropagation()} onClick={() => { feel('dotyk'); onPhoto(); }}><Icon name={open ? 'close' : 'camera'} size={20} weight={2.3} /></button> : null}
    </div>
  );
}

/** What the staff may say about a dish: there is some today, or there is none. */
export function DishToday({ item, section, onAvailable, onClose }: { item: MenuItem; section: L10n; onAvailable(): void; onClose(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const { venue } = useBiz();
  return (
    <section className="b-dish bd k-rise" aria-label={f.pick(item.name)}>
      <div className="bd-table">
        <h3>{f.pick(item.name)}</h3>
        <div className="bd-row"><Plate available={item.available} onAvailable={onAvailable}>{item.photo ? <Photo photo={item.photo} radius={20} /> : <Thingy dish={item} section={section} kind={venue?.kind ?? 'other'} />}</Plate></div>
      </div>
      <BigToggle label={t('todayIs')} value={item.available} onChange={onAvailable} on={[t('there'), t('soldOut')]} off={[t('back'), t('soldOut')]} />
      <Button onPress={onClose}>{t('done')}</Button>
    </section>
  );
}
