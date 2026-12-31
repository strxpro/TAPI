/** The menu as the guest reads it. A dish is a row that opens where it stands. */
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useSession } from '../../api';
import type { Id, MenuItem, MenuSection } from '../../api/contract';
import { LIMITS, TEXT } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Button, Empty, feel, Icon, IconButton, Item, Line, List, say, TextButton, Wait } from '../../kit';
import { calm } from '../../motion';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Big, HUE, Part, Sun, Way } from '../dzis/Sun';
import { Input, LeaveAsk, noText, Refused, Trouble, useBiz, useLeave, useWords } from '../lokal/common';
import { useGoing } from '../lokal/useGoing';
import { useOrder } from '../lokal/useOrder';
import { copy } from './copy';
import { Dish, DishToday } from './Dish';
import { Scan } from './Scan';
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
  const head = { hue: HUE.points, name: t('title'), help: 'biz.menu', onClose: back } as const;

  if (error || menu.status === 'error') return <Sun {...head} top={<Trouble error={error ?? menu.error} onAgain={() => (again(), void menu.refetch())} />} />;
  if (!menu.data) return <Sun {...head} top={<Wait blocks={[1.6, 1, 1]} />} />;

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
  const add = (
    <div className="m-ways">
      {scans ? <button type="button" className="m-scan" data-press="" onPointerDown={() => feel('dotyk')} onClick={free(() => setMode('scan'))}><Frame /><span><b>{t('scan')}</b><small>{t('scanSub')}</small></span></button> : null}
      <Button look={scans ? 'quiet' : 'main'} icon={empty ? 'edit' : 'plus'} onPress={free(() => setNaming('new'))}>{t(empty ? 'first' : 'newSection')}</Button>
      {scans ? null : <p className="su-note">{t('scanOff')}</p>}
    </div>
  );
  return (
    <Sun
      {...head}
      scrollRef={box}
      footer={leave.asking ? <LeaveAsk onDrop={leave.go} onStay={leave.stay} /> : undefined}
      top={
        <>
          {empty ? <div className="m-start"><h2>{owner ? t('startTitle') : w.empty.bizMenu.title}</h2><p>{t(owner ? 'startText' : 'firstText')}</p>{owner ? <p><Icon name="globe" size={18} weight={2.2} />{t('languages')}</p> : null}</div>
            : <Big value={count} unit={t('dishesIn', { count })} share={count > 99 ? 0.8 : 0.56} {...(untold > 0 && { note: t('missing', { count: untold }) })} />}
          {owner && naming !== 'new' ? add : null}
          {!owner && !empty ? <p className="su-note">{t('leadStaff')}</p> : null}
        </>
      }
    >
      {empty && naming === null ? null : (
        <>
      {gone.length ? (
        <Part title={t('soldOut')} aside={t('backHow')}>
          <div className="m-gone">{gone.map((item) => <button key={item.id} type="button" data-press="" aria-label={`${f.pick(item.name)}, ${t('back')}`} disabled={setItem.busy} onPointerDown={() => feel('dotyk')} onClick={() => void toggle(item)}>{f.pick(item.name)}<Icon name="refresh" size={17} weight={2.4} /></button>)}</div>
        </Part>
      ) : null}
      {naming === 'new' ? <Name venueId={venueId} section={null} onClose={() => setNaming(null)} /> : null}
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
              <Opened key={item.id}>{!owner ? <DishToday item={item} section={section.name} onAvailable={() => void toggle(item)} onClose={() => setOpen(null)} /> : <Dish venueId={venueId} sections={sections} sectionId={section.id} item={item} onDirty={onDirty} onAvailable={() => void toggle(item)} onClose={() => (setDirty(false), setOpen(null))} onRemove={() => {
                setDirty(false);
                setOpen(null);
                remove(item.id, t('removed', { name: f.pick(item.name) }));
              }} />}</Opened>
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
              <Opened><Dish venueId={venueId} sections={sections} sectionId={section.id} item={null} onDirty={onDirty} onClose={() => (setDirty(false), setOpen(null))} onRemove={() => setOpen(null)} /></Opened>
            ) : null}
          </List> : null}
          {owner && !(open?.item === 'new' && open.section === section.id) ? (
            <Button size="small" look="soft" icon="plus" disabled={count >= LIMITS.menuItems} onPress={() => go({ section: section.id, item: 'new' })}>{t('newDish')}</Button>
          ) : null}
        </section>
      ))}
      {count >= LIMITS.menuItems ? <p className="b-hint b-mid">{t('full', { max: LIMITS.menuItems })}</p> : null}
      {owner && sections.length > 0 && count > 1 ? <Way icon="drag" hue={HUE.points} label={t('arrange')} sub={t('arrangeHow')} onPress={free(() => setMode('arrange'))}>{t('arrange')}</Way> : null}
        </>
      )}
    </Sun>
  );
}

/** The place of an open dish. What opened under the bar, or slid away when the dish above it closed, comes into sight whole. */
function Opened({ children }: { children: ReactNode }) {
  const place = useRef<HTMLLIElement>(null);
  // `void`: newer browsers give back a promise here, and an effect may not.
  useLayoutEffect(() => void place.current?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }), []);
  return <li ref={place} className="m-open">{children}</li>;
}

/** The corners of a camera with a pin in them: the fastest way to a whole menu. */
export const Frame = ({ done = false }: { done?: boolean }) => <span className="m-frame" data-done={done || undefined} aria-hidden="true"><i /><i /><i /><i />{done ? <Icon name="check" size={30} weight={3} /> : <Icon name="camera" size={26} weight={2.2} />}</span>;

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
    <Sun hue={HUE.points} name={t('arrange')} onClose={onDone} footer={<Button busy={save.busy} onPress={() => void send()}>{t('done')}</Button>} top={<p className="m-lead">{t('arrangeHow')}</p>}>
      {save.error ? <Refused error={save.error} /> : null}
      {now.length > 1 ? <Moves big rows={now} onOrder={(ids) => setNow((all) => inOrder(all, ids))} /> : null}
      {now.map((section) => section.items.length > 1 ? (
        <div key={section.id} className="b-menu-section">
          <div className="m-head"><h2>{section.name}</h2></div>
          <Moves rows={section.items} onOrder={(ids) => setNow((all) => all.map((one) => (one.id === section.id ? { ...one, items: inOrder(one.items, ids) } : one)))} />
        </div>
      ) : null)}
    </Sun>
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
