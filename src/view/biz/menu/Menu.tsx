/** The menu as the guest reads it. A dish is a row that opens where it stands. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useSession } from '../../api';
import type { Id, MenuDraft, MenuItem, MenuSection } from '../../api/contract';
import { LIMITS, TEXT } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Button, Empty, feel, Icon, IconButton, Item, Line, List, say, Screen, TextButton, Wait, type IconName } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Input, LeaveAsk, noText, PhotoSource, Refused, Title, Trouble, useBiz, useLeave, usePhoto, useWords } from '../lokal/common';
import { readMoney, writeMoney } from '../lokal/money';
import { useGoing } from '../lokal/useGoing';
import { useOrder } from '../lokal/useOrder';
import { copy } from './copy';
import { Dish, DishToday } from './Dish';
import './menu.css';

type Open = { section: Id; item: Id | 'new' } | null;

export default function Menu({ entryKey }: ScreenProps<'biz.menu'>) {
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
  const setItem = useMutation('biz.menu.setAvailable', {
    optimistic: (change, { itemId, available }) => change('biz.menu.get', (all) => all.map((section) => ({ ...section, items: section.items.map((one) => (one.id === itemId ? { ...one, available } : one)) }))),
  });
  const removeItem = useMutation('biz.menu.removeItem');
  const { going, remove } = useGoing((itemId) => removeItem.run({ venueId, itemId }));
  const leave = useLeave(entryKey, dirty);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const onDirty = useCallback((is: boolean) => setDirty(is), []);
  const back = () => router.back();
  const head = { left: <Title>{t('title')}</Title>, onClose: back };

  if (error || menu.status === 'error') return <Screen {...head}><Trouble error={error ?? menu.error} onAgain={() => (again(), void menu.refetch())} /></Screen>;
  if (!menu.data) return <Screen {...head}><Wait rows={8} /></Screen>;

  const sections = menu.data.map((section) => ({ ...section, items: section.items.filter(({ id }) => id !== going) }));
  const count = sections.reduce((sum, { items }) => sum + items.length, 0);
  const untold = locale === 'pl' ? sections.flatMap(({ items }) => items).filter(({ name }) => !name.en.trim() || !name.it.trim()).length : 0;
  /** What has run out stands first, so it can come back with one touch. */
  const gone = sections.flatMap(({ items }) => items.filter(({ id, available }) => !available && open?.item !== id));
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
  const toggle = async (item: MenuItem) => {
    const available = !item.available;
    const done = await setItem.run({ venueId, itemId: item.id, available });
    // An open dish says it itself.
    if (done.ok && open?.item !== item.id) say(t(available ? 'isBack' : 'isOut', { name: f.pick(item.name) }));
  };

  if (mode === 'arrange') return <Arrange venueId={venueId} sections={sections} onDone={() => setMode('list')} />;
  if (mode === 'scan') return <Scan venueId={venueId} onDone={() => setMode('list')} />;

  const empty = !sections.length;
  const free = (then: () => void) => () => {
    if (dirty) return go(null);
    setOpen(null);
    then();
  };
  return (
    <Screen {...head} scroll scrollRef={box} footer={leave.asking ? <LeaveAsk onDrop={leave.go} onStay={leave.stay} /> : undefined}>
      {empty ? null : <p className="b-lead">{t('dishes', { count })}. {t(owner ? 'lead' : 'leadStaff')}</p>}
      {empty && naming === null ? (
        owner ? (
          <>
            <div className="m-start">
              <h2>{t('startTitle')}</h2>
              <p>{t('startText')}</p>
              <p className="m-note"><Icon name="globe" size={16} />{t('languages')}</p>
            </div>
            {scans ? <ScanCard onPress={() => setMode('scan')} /> : null}
            <Way icon="edit" name={t('first')} sub={t('byHand')} onPress={() => setNaming('new')} />
            {scans ? null : <p className="b-hint">{t('scanOff')}</p>}
          </>
        ) : <Empty title={w.empty.bizMenu.title}>{t('firstText')}</Empty>
      ) : null}
      {gone.length ? (
        <List title={t('soldOut')} aside={t('backHow')}>
          {gone.map((item) => <Item key={item.id} label={`${f.pick(item.name)}, ${t('back')}`} end={<b className="k-acc">{t('back')}</b>} disabled={setItem.busy} onPress={() => void toggle(item)}>{f.pick(item.name)}</Item>)}
        </List>
      ) : null}
      {setItem.error ? <Refused error={setItem.error} /> : null}
      {removeItem.error ? <Refused error={removeItem.error} /> : null}
      {sections.map((section, i) => (
        <section key={section.id} className="b-menu-section k-rise" style={{ '--turn': i } as object}>
          {naming === section.id
            ? <Name venueId={venueId} section={section} onClose={() => setNaming(null)} />
            : (
              <div className="m-head">
                <h2>{f.pick(section.name)}</h2>
                {owner ? <IconButton size={36} look="bare" icon="edit" label={`${t('section')}: ${f.pick(section.name)}`} onPress={free(() => setNaming(section.id))} /> : null}
              </div>
            )}
          {section.items.length || open?.section === section.id ? <List label={f.pick(section.name)}>
            {section.items.map((item) => open?.item === item.id ? (
              <li key={item.id}>{!owner ? <DishToday item={item} onAvailable={() => void toggle(item)} onClose={() => setOpen(null)} /> : <Dish venueId={venueId} sections={sections} sectionId={section.id} item={item} onDirty={onDirty} onAvailable={() => void toggle(item)} onClose={() => (setDirty(false), setOpen(null))} onRemove={() => {
                setDirty(false);
                setOpen(null);
                remove(item.id, t('removed', { name: f.pick(item.name) }));
              }} />}</li>
            ) : (
              <Item
                key={item.id}
                sub={item.available ? f.pick(item.note) || undefined : t('soldOut')}
                end={<b className={item.priceGrosze === null ? undefined : 'k-acc'}>{item.priceGrosze === null ? t('noPriceRow') : f.money(item.priceGrosze)}</b>}
                onPress={() => go({ section: section.id, item: item.id })}
                swipe={{ name: item.available ? t('soldOut') : t('back'), tone: item.available ? 'no' : 'yes', onAct: () => void toggle(item) }}
              >
                <span className={item.available ? undefined : 'b-off'}>{f.pick(item.name)}</span>
              </Item>
            ))}
            {open?.item === 'new' && open.section === section.id ? (
              <li><Dish venueId={venueId} sections={sections} sectionId={section.id} item={null} onDirty={onDirty} onClose={() => (setDirty(false), setOpen(null))} onRemove={() => setOpen(null)} /></li>
            ) : null}
          </List> : null}
          {owner && !(open?.item === 'new' && open.section === section.id) ? (
            <Button size="small" look="soft" icon="plus" disabled={count >= LIMITS.menuItems} onPress={() => go({ section: section.id, item: 'new' })}>{t('newDish')}</Button>
          ) : null}
        </section>
      ))}
      {count >= LIMITS.menuItems ? <p className="b-hint b-mid">{t('full', { max: LIMITS.menuItems })}</p> : null}
      {naming === 'new' ? <Name venueId={venueId} section={null} onClose={() => setNaming(null)} /> : null}
      {owner && !empty ? (
        <div className="b-hug" style={{ paddingTop: 14 }}>
          <Line>
            {naming !== 'new' ? <Button look="ink" icon="plus" onPress={free(() => setNaming('new'))}>{t('newSection')}</Button> : null}
            <Button look="quiet" icon="drag" onPress={free(() => setMode('arrange'))}>{t('arrange')}</Button>
          </Line>
          {scans ? <ScanCard onPress={free(() => setMode('scan'))} /> : <p className="b-hint b-mid">{t('scanOff')}</p>}
          {untold ? <p className="b-hint b-mid">{t('missing', { count: untold })}</p> : null}
        </div>
      ) : null}
    </Screen>
  );
}

/** The dark card with the corners of a camera: the fastest way to a whole menu. */
function ScanCard({ onPress }: { onPress(): void }) {
  const t = useT(copy);
  return (
    <button type="button" className="m-scan" data-press="" onClick={() => (feel('ugiecie'), onPress())}>
      <span className="m-scan-frame" aria-hidden="true"><i /><i /><i /><i /><b /></span>
      <span><b>{t('scan')}</b><small>{t('scanSub')}</small></span>
      <Icon name="next" size={16} />
    </button>
  );
}
function Way({ icon, name, sub, onPress }: { icon: IconName; name: string; sub: string; onPress(): void }) {
  return <List><Item icon={icon} sub={sub} label={name} onPress={onPress}>{name}</Item></List>;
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
    <section className="b-dish m-name k-rise" aria-label={t('section')}>
      {asking && section ? (
        <>
          <p className="m-ask">{t('removeWith', { count: section.items.length })}</p>
          <Line>
            <Button look="quiet" onPress={() => setAsking(false)}>{t('keep')}</Button>
            <Button look="ink" busy={remove.busy} onPress={() => void drop()}>{t('removeNow')}</Button>
          </Line>
        </>
      ) : (
        <>
          {(['pl', 'en', 'it'] as const).map((id) => (
            <Input key={id} label={id === 'pl' ? t('section') : id.toUpperCase()} focus={id === 'pl' && !section} max={TEXT.menuSection} value={name[id]} onChange={(text) => setName({ ...name, [id]: text })} />
          ))}
          <Button busy={save.busy} disabled={!name.pl.trim()} onPress={() => void send()}>{t('save')}</Button>
          <div className="b-dish-row">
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
    <Screen scroll left={<Title>{t('arrange')}</Title>} onClose={onDone} footer={<Button busy={save.busy} onPress={() => void send()}>{t('done')}</Button>}>
      <p className="b-lead">{t('arrangeHow')}</p>
      {save.error ? <Refused error={save.error} /> : null}
      {now.length > 1 ? <Moves big rows={now} onOrder={(ids) => setNow((all) => inOrder(all, ids))} /> : null}
      {now.map((section) => section.items.length > 1 ? (
        <div key={section.id} className="b-menu-section">
          <div className="m-head"><h2>{section.name}</h2></div>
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
          <div key={id} className="b-move" data-big={big || undefined} {...rest} onPointerDown={(event) => (event.target instanceof Element && event.target.closest('button') ? undefined : onPointerDown(event))}>
            <Icon name="drag" size={16} />
            <span>{name}</span>
            <IconButton size={40} look="bare" icon="up" disabled={i === 0} label={`${name}: ${t('up')}`} onPress={() => move(id, -1)} />
            <IconButton size={40} look="bare" icon="down" disabled={i === order.length - 1} label={`${name}: ${t('down')}`} onPress={() => move(id, 1)} />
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
    <Screen scroll left={<Title>{draft ? t('found') : t('scan')}</Title>} onClose={onDone} footer={draft && count ? <Button busy={add.busy} disabled={bad} onPress={() => void send()}>{t('importIt')}</Button> : undefined}>
      {draft ? null : (
        <>
          <div className="m-reading" data-busy={scan.busy || undefined}>
            {picked.preview ? <img src={picked.preview} alt="" /> : null}
            <span className="m-scan-frame" aria-hidden="true"><i /><i /><i /><i /><b /></span>
            <p role="status">{t(scan.busy ? 'scanning' : 'scanSub')}</p>
          </div>
          {scan.busy ? null : <PhotoSource picked={picked} onPhoto={(photo) => void read(photo.ref)} />}
        </>
      )}
      {scan.error ? <Refused error={scan.error}>{picked.photo ? <Button size="small" onPress={() => picked.photo && void read(picked.photo.ref)}>{t('scan')}</Button> : null}</Refused> : null}
      {draft && !count ? <Empty title={t('scan')} next={{ name: t('scan'), onPress: () => setDraft(null) }}>{t('nothing')}</Empty> : null}
      {draft?.sections.map((section, s) => (
        <div key={s} className="b-menu-section">
          <div className="m-head"><h2>{section.name.pl}</h2></div>
          {section.items.map((item, i) => (
            <div key={`${s}-${i}-${section.items.length}`} className="b-draft">
              <Input bare label={t('name')} value={item.name.pl} max={TEXT.menuItem} onChange={(pl) => change(s, i, { name: { ...item.name, pl } })} />
              <Input bare label={t('price')} inputMode="decimal" value={prices[`${s}-${i}`] ?? writeMoney(item.priceGrosze, locale === 'en' ? '.' : ',')} onChange={(text) => {
                setPrices((all) => ({ ...all, [`${s}-${i}`]: text }));
                const value = readMoney(text);
                if (value !== undefined) change(s, i, { priceGrosze: value });
              }} />
              <IconButton look="bare" icon="close" label={`${t('drop')}: ${item.name.pl}`} onPress={() => (setPrices({}), change(s, i, null))} />
            </div>
          ))}
        </div>
      ))}
      {add.error ? <Refused error={add.error} /> : null}
    </Screen>
  );
}
