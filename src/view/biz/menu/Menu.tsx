/** The menu as the guest reads it: a section is a huge word, a dish is a row that opens where it stands. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { data, useMutation, useQuery, useSession } from '../../api';
import type { Id, MenuDraft, MenuItem, MenuSection } from '../../api/contract';
import { LIMITS, TEXT } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Block, Button, Empty, feel, Field, Item, Line, List, say, Screen, Stack, Text, TextButton, toneFor, Wait, Word } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { LeaveAsk, noText, PhotoSource, Refused, Trouble, useBiz, useLeave, usePhoto, useWords } from '../lokal/common';
import { readMoney, writeMoney } from '../lokal/money';
import { useGoing } from '../lokal/useGoing';
import { useOrder } from '../lokal/useOrder';
import { copy } from './copy';
import { Dish } from './Dish';
import { useRoom } from '../wyniki/room';
import './menu.css';

type Open = { section: Id; item: Id | 'new' } | null;

export default function Menu({ entryKey }: ScreenProps<'biz.menu'>) {
  const room = useRoom();
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const w = useWords();
  const scans = useSession()?.flags.menu_scan ?? false;
  const { venueId, owner, error, again } = useBiz();
  const menu = useQuery('biz.menu.get', { venueId }, { enabled: venueId !== '' });
  const [open, setOpen] = useState<Open>(null);
  const [dirty, setDirty] = useState(false);
  const [mode, setMode] = useState<'list' | 'arrange' | 'scan'>('list');
  const [naming, setNaming] = useState<Id | 'new' | null>(null);
  const setItem = useMutation('biz.menu.saveItem', {
    optimistic: (change, { itemId, item }) => change('biz.menu.get', (all) => all.map((section) => ({ ...section, items: section.items.map((one) => (one.id === itemId ? { ...one, available: item.available } : one)) }))),
  });
  const removeItem = useMutation('biz.menu.removeItem');
  const { going, remove } = useGoing((itemId) => removeItem.run({ venueId, itemId }));
  const leave = useLeave(entryKey, dirty);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const onDirty = useCallback((is: boolean) => setDirty(is), []);
  const back = () => router.back();

  if (error || menu.status === 'error') return <Screen left={t('title')} onClose={back}><Trouble error={error ?? menu.error} onAgain={() => (again(), void menu.refetch())} /></Screen>;
  if (!menu.data) return <Screen left={t('title')} onClose={back}><Wait rows={8} /></Screen>;

  const tone = toneFor(venueId);
  const sections = menu.data.map((section) => ({ ...section, items: section.items.filter(({ id }) => id !== going) }));
  const count = sections.reduce((sum, { items }) => sum + items.length, 0);
  const untold = locale === 'pl' ? sections.flatMap(({ items }) => items).filter(({ name }) => !name.en.trim() || !name.it.trim()).length : 0;
  /** What has run out stands first, so it can come back with one touch. */
  const gone = owner ? sections.flatMap(({ id, items }) => items.filter(({ id: itemId, available }) => !available && open?.item !== itemId).map((item) => ({ section: id, item }))) : [];
  /** An open dish with changes is never swept away by a tap on another one. */
  const go = (next: Open) => {
    if (dirty) {
      feel('opor');
      say(t('dirtyDish'));
      return;
    }
    setNaming(null);
    setOpen(next);
  };
  const toggle = async (section: Id, item: MenuItem) => {
    const available = !item.available;
    const { name, note, priceGrosze, discount, allergens, diet, alcohol } = item;
    const done = await setItem.run({ venueId, sectionId: section, itemId: item.id, item: { name, note, priceGrosze, discount, allergens, diet, alcohol, available } });
    // An open dish says it itself.
    if (done.ok && open?.item !== item.id) say(t(available ? 'isBack' : 'isOut', { name: f.pick(name) }));
  };

  if (mode === 'arrange') return <Arrange venueId={venueId} sections={sections} onDone={() => setMode('list')} />;
  if (mode === 'scan') return <Scan venueId={venueId} onDone={() => setMode('list')} />;

  const empty = !sections.length;
  return (
    <Screen
      scroll
      scrollRef={box}
      left={count ? t('dishes', { count }) : t('title')}
      onClose={back}
      footer={leave.asking ? <LeaveAsk onDrop={leave.go} onStay={leave.stay} /> : undefined}
    >
      {empty && naming === null ? (
        <>
          <Empty height={room(560)} title={w.empty.bizMenu.title} {...(owner && { next: { name: t('first'), onPress: () => setNaming('new') } })}>{scans ? w.empty.bizMenu.body : t('firstText')}</Empty>
          {owner && scans ? <Block tone="block" height={76} pad="14px 20px" onPress={() => setMode('scan')}><Word align="middle" valign="middle">{t('scan')}</Word></Block> : null}
        </>
      ) : null}
      {gone.length ? (
        <List tone="open" title={t('soldOut')} aside={t('backHow')}>
          {gone.map(({ section, item }) => <Item key={item.id} label={`${f.pick(item.name)}, ${t('back')}`} end={t('back')} disabled={setItem.busy} onPress={() => void toggle(section, item)}>{f.pick(item.name)}</Item>)}
        </List>
      ) : null}
      {setItem.error ? <Refused error={setItem.error} /> : null}
      {removeItem.error ? <Refused error={removeItem.error} /> : null}
      {sections.map((section) => (
        <div key={section.id} className="b-menu-section">
          {naming === section.id
            ? <Name venueId={venueId} section={section} onClose={() => setNaming(null)} />
            : (
              <button type="button" className="b-section-word" disabled={!owner} aria-label={`${t('section')}: ${f.pick(section.name)}`} onClick={() => dirty ? go(null) : (feel('dotyk'), setOpen(null), setNaming(section.id))}>
                <Word height={86} valign="bottom" heading={2} maxSize={96}>{f.pick(section.name)}</Word>
              </button>
            )}
          <List label={f.pick(section.name)}>
            {section.items.map((item) => open?.item === item.id ? (
              <li key={item.id}><Dish venueId={venueId} sections={sections} sectionId={section.id} item={item} tone={tone} onDirty={onDirty} onAvailable={() => void toggle(section.id, item)} onClose={() => (setDirty(false), setOpen(null))} onRemove={() => {
                setDirty(false);
                setOpen(null);
                remove(item.id, t('removed', { name: f.pick(item.name) }));
              }} /></li>
            ) : (
              <Item
                key={item.id}
                sub={item.available ? f.pick(item.note) || undefined : t('soldOut')}
                end={item.priceGrosze === null ? t('noPriceRow') : f.money(item.priceGrosze)}
                {...(owner && { onPress: () => go({ section: section.id, item: item.id }), swipe: { name: item.available ? t('soldOut') : t('back'), tone: item.available ? 'no' as const : 'yes' as const, onAct: () => void toggle(section.id, item) } })}
              >
                <span className={item.available ? undefined : 'b-off'}>{f.pick(item.name)}</span>
              </Item>
            ))}
            {open?.item === 'new' && open.section === section.id ? (
              <li><Dish venueId={venueId} sections={sections} sectionId={section.id} item={null} tone={tone} onDirty={onDirty} onClose={() => (setDirty(false), setOpen(null))} onRemove={() => setOpen(null)} /></li>
            ) : null}
          </List>
          {owner && !(open?.item === 'new' && open.section === section.id) ? (
            <Block tone="block" height={62} pad="12px 20px" disabled={count >= LIMITS.menuItems} onPress={() => go({ section: section.id, item: 'new' })}><Word align="middle" valign="middle">{t('newDish')}</Word></Block>
          ) : null}
        </div>
      ))}
      {count >= LIMITS.menuItems ? <Text kind="small" align="middle">{t('full', { max: LIMITS.menuItems })}</Text> : null}
      {naming === 'new' ? <Name venueId={venueId} section={null} onClose={() => setNaming(null)} /> : null}
      {owner && !empty ? (
        <>
          <div style={{ height: 10 }} />
          {naming !== 'new' ? <Block tone="active" height={92} pad="16px 22px" onPress={() => dirty ? go(null) : (setOpen(null), setNaming('new'))}><Word align="middle" valign="middle">{t('newSection')}</Word></Block> : null}
          <Line height={76}>
            <Block tone="block" pad="14px 18px" onPress={() => dirty ? go(null) : (setOpen(null), setMode('arrange'))}><Word align="middle" valign="middle">{t('arrange')}</Word></Block>
            {scans ? <Block tone="block" grow={1.5} pad="14px 18px" onPress={() => dirty ? go(null) : setMode('scan')}><Word align="middle" valign="middle">{t('scan')}</Word></Block> : null}
          </Line>
          {scans ? null : <Text kind="note" align="middle" style={{ padding: '10px 20px 0' }}>{t('scanOff')}</Text>}
          {untold ? <Text kind="note" align="middle" style={{ padding: '10px 20px' }}>{t('missing', { count: untold })}</Text> : null}
        </>
      ) : null}
    </Screen>
  );
}

/** The name of a section, in the three languages, where the big word was. */
function Name({ venueId, section, onClose }: { venueId: Id; section: MenuSection | null; onClose(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const [name, setName] = useState(section?.name ?? noText());
  const [asking, setAsking] = useState(false);
  const save = useMutation('biz.menu.saveSection');
  const remove = useMutation('biz.menu.removeSection');
  const send = async () => {
    const done = await save.run({ venueId, ...(section && { sectionId: section.id }), name });
    if (done.ok) (feel('klocek'), onClose());
  };
  const drop = async () => {
    if (!section) return onClose();
    if (section.items.length && !asking) return setAsking(true);
    const done = await remove.run({ venueId, sectionId: section.id });
    if (done.ok) (feel('odmowa'), onClose());
  };
  return (
    <section className="b-dish b-own-in" data-tone="active" aria-label={t('section')}>
      {asking && section ? (
        <Stack height={150}>
          <Word align="middle" valign="middle">{t('removeWith', { count: section.items.length })}</Word>
          <Line height={68}>
            <Block tone="tint" pad="12px 16px" onPress={() => setAsking(false)}><Word align="middle" valign="middle">{t('keep')}</Word></Block>
            <Block tone="flip" pad="12px 16px" disabled={remove.busy} onPress={() => void drop()}><Word align="middle" valign="middle">{t('removeNow')}</Word></Block>
          </Line>
        </Stack>
      ) : (
        <>
          {(['pl', 'en', 'it'] as const).map((id) => (
            <Field key={id} label={id === 'pl' ? t('section') : id.toUpperCase()} tone="tint" autoFocus={id === 'pl' && !section} maxLength={TEXT.menuSection} value={name[id]} onChange={(text) => setName({ ...name, [id]: text })} />
          ))}
          <Button tone="flip" busy={save.busy} disabled={!name.pl.trim()} onPress={() => void send()}>{t('save')}</Button>
          <div className="k-text k-small b-dish-row">
            <TextButton onPress={onClose}>{t('cancel')}</TextButton>
            {section ? <TextButton onPress={() => void drop()} label={`${t('removeSection')}: ${f.pick(section.name)}`}>{t('removeSection')}</TextButton> : null}
          </div>
        </>
      )}
      {save.error ? <Refused error={save.error} /> : null}
      {remove.error ? <Refused error={remove.error} /> : null}
    </section>
  );
}

/** Hold and move, or tap an arrow. Sections first, then the dishes inside each. */
function Arrange({ venueId, sections, onDone }: { venueId: Id; sections: MenuSection[]; onDone(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const [now, setNow] = useState(() => sections.map(({ id, name, items }) => ({ id, name: f.pick(name), items: items.map((item) => ({ id: item.id, name: f.pick(item.name) })) })));
  const save = useMutation('biz.menu.arrange');
  const send = async () => {
    const done = await save.run({ venueId, sections: now.map(({ id, items }) => ({ id, itemIds: items.map((item) => item.id) })) });
    if (done.ok) (feel('zgoda'), onDone());
  };
  const inOrder = <T extends { id: Id }>(all: T[], ids: string[]): T[] => ids.flatMap((id) => all.find((one) => one.id === id) ?? []);
  return (
    <Screen scroll left={t('arrange')} onClose={onDone} footer={<Button tone="active" busy={save.busy} onPress={() => void send()}>{t('done')}</Button>}>
      {save.error ? <Refused error={save.error} /> : null}
      {now.length > 1 ? <Moves big rows={now} onOrder={(ids) => setNow((all) => inOrder(all, ids))} /> : null}
      {now.map((section) => section.items.length > 1 ? (
        <div key={section.id} className="b-menu-section">
          <div style={{ padding: '14px 14px 0' }}><Word height={52} heading={2}>{section.name}</Word></div>
          <Moves rows={section.items} onOrder={(ids) => setNow((all) => all.map((one) => (one.id === section.id ? { ...one, items: inOrder(one.items, ids) } : one)))} />
        </div>
      ) : null)}
    </Screen>
  );
}
function Moves({ rows, onOrder, big = false }: { rows: { id: Id; name: string }[]; onOrder(ids: string[]): void; big?: boolean }) {
  const t = useT(copy);
  const { order, bind, move } = useOrder(rows.map(({ id }) => id), onOrder);
  const names = new Map(rows.map(({ id, name }) => [id, name]));
  return (
    <div className="b-moves">
      {order.map((id, i) => {
        const { onPointerDown, ...rest } = bind(id);
        const name = names.get(id) ?? '';
        return (
          <div key={id} className="b-move" data-tone={big ? 'active' : 'block'} {...rest} onPointerDown={(event) => (event.target instanceof Element && event.target.closest('button') ? undefined : onPointerDown(event))}>
            <span>{big ? <Word height={44} valign="middle">{name}</Word> : <Text kind="body" lines={2}>{name}</Text>}</span>
            <button type="button" className="k-key" data-tone="tint" data-press="" disabled={i === 0} aria-label={`${name}: ${t('up')}`} onClick={() => move(id, -1)}>{'\u2191'}</button>
            <button type="button" className="k-key" data-tone="tint" data-press="" disabled={i === order.length - 1} aria-label={`${name}: ${t('down')}`} onClick={() => move(id, 1)}>{'\u2193'}</button>
          </div>
        );
      })}
    </div>
  );
}

/** A photo of the paper menu becomes a draft that a person checks. Only where reading works: elsewhere the menu says plainly that it does not. */
function Scan({ venueId, onDone }: { venueId: Id; onDone(): void }) {
  const t = useT(copy);
  const locale = useLocale();
  const picked = usePhoto('menu_scan');
  const scan = useMutation('biz.menu.scan');
  const add = useMutation('biz.menu.import');
  const [draft, setDraft] = useState<MenuDraft | null>(null);
  const [prices, setPrices] = useState<Record<string, string>>({});
  useEffect(() => {
    // The picture of the paper is needed only until it has been read.
    if (draft) picked.clear();
  }, [draft]);
  const read = async (photo: string) => {
    const done = await scan.run({ venueId, photo });
    if (done.ok) (feel('oferta'), setDraft(done.value));
  };
  const change = (s: number, i: number, to: Partial<MenuDraft['sections'][number]['items'][number]> | null) =>
    setDraft((all) => all && { sections: all.sections.map((section, at) => (at !== s ? section : { ...section, items: to === null ? section.items.filter((_, n) => n !== i) : section.items.map((item, n) => (n === i ? { ...item, ...to } : item)) })) });
  const bad = Object.values(prices).some((text) => readMoney(text) === undefined);
  const send = async () => {
    if (!draft) return;
    const done = await add.run({ venueId, draft: { sections: draft.sections.filter(({ items }) => items.length) } });
    if (done.ok) (feel('zgoda'), onDone());
  };
  const count = draft?.sections.reduce((sum, { items }) => sum + items.length, 0) ?? 0;
  return (
    <Screen scroll left={draft ? t('found') : t('scan')} onClose={onDone} footer={draft && count ? <Button tone="active" busy={add.busy} disabled={bad} onPress={() => void send()}>{t('importIt')}</Button> : undefined}>
      {scan.busy ? <Block tone="active" height={260}><Word align="middle" valign="middle">{t('scanning')}</Word></Block> : draft ? null : <PhotoSource picked={picked} height={260} onPhoto={(photo) => void read(photo.ref)} />}
      {scan.error ? <Refused error={scan.error}>{picked.photo ? <Button size="small" onPress={() => picked.photo && void read(picked.photo.ref)}>{t('scan')}</Button> : null}</Refused> : null}
      {draft && !count ? <Empty height={260} title={t('scan')} next={{ name: t('scan'), onPress: () => setDraft(null) }}>{t('nothing')}</Empty> : null}
      {draft?.sections.map((section, s) => (
        <div key={s} className="b-menu-section">
          <div style={{ padding: '14px 14px 0' }}><Word height={64} heading={2}>{section.name.pl}</Word></div>
          {section.items.map((item, i) => (
            <div key={`${s}-${i}-${section.items.length}`} className="b-draft">
              <Field label={t('name')} value={item.name.pl} maxLength={TEXT.menuItem} onChange={(pl) => change(s, i, { name: { ...item.name, pl } })} />
              <Field label={t('price')} inputMode="decimal" value={prices[`${s}-${i}`] ?? writeMoney(item.priceGrosze, locale === 'en' ? '.' : ',')} onChange={(text) => {
                setPrices((all) => ({ ...all, [`${s}-${i}`]: text }));
                const value = readMoney(text);
                if (value !== undefined) change(s, i, { priceGrosze: value });
              }} />
              <button type="button" className="k-x" data-tone="tint" aria-label={`${t('drop')}: ${item.name.pl}`} onClick={() => (setPrices({}), change(s, i, null))}>×</button>
            </div>
          ))}
        </div>
      ))}
      {add.error ? <Refused error={add.error} /> : null}
    </Screen>
  );
}
