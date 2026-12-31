/**
 * The paper menu, page by page: photos or a PDF. Each page is read on its own, so one bad photo never spoils the rest.
 * What was read is only a draft: a person checks it, in three languages, before a single dish goes into the menu.
 */
import { useRef, useState } from 'react';
import { data, describeError, useMutation } from '../../api';
import type { Id, L10n, Locale, MenuDraft } from '../../api/contract';
import { MENU_SCAN, TEXT } from '../../config/business';
import { getPhoto } from '../../feel/bridge';
import { LOCALES, useLocale, useT } from '../../i18n/core';
import { Button, feel, Icon, IconButton, Line, say, TextButton } from '../../kit';
import { Big, HUE, Part, Sun } from '../dzis/Sun';
import { Input, Refused, useWords } from '../lokal/common';
import { readMoney, writeMoney } from '../lokal/money';
import { checkMenuFile, countDraft, joinDrafts, languagesOf, withoutPrice } from '../silnik/menuDrafts';
import { copy } from './copy';
import './menu.css';

interface Page {
  id: number;
  file: Blob;
  /** An address of the picture; `null` = a PDF, which has none. */
  picture: string | null;
  state: 'sending' | 'reading' | 'read' | 'failed';
  draft: MenuDraft | null;
  error: unknown;
}
type Line = MenuDraft['sections'][number]['items'][number];

export function Scan({ venueId, onDone }: { venueId: Id; onDone(): void }) {
  const t = useT(copy);
  const w = useWords();
  const locale = useLocale();
  const scan = useMutation('biz.menu.scan');
  const add = useMutation('biz.menu.import');
  const [pages, setPages] = useState<Page[]>([]);
  const [draft, setDraft] = useState<MenuDraft | null>(null);
  const [language, setLanguage] = useState<Locale>('pl');
  const [prices, setPrices] = useState<Record<string, string>>({});
  const files = useRef<HTMLInputElement>(null);
  const next = useRef(0);
  const change = (id: number, to: Partial<Page>) => setPages((all) => all.map((one) => (one.id === id ? { ...one, ...to } : one)));

  const read = async (id: number, file: Blob) => {
    change(id, { state: 'sending', error: null });
    try {
      const { ref } = await data.engine.media.upload(file, 'menu_scan');
      change(id, { state: 'reading' });
      const done = await scan.run({ venueId, photo: ref });
      if (!done.ok) throw done.error;
      feel('klocek');
      change(id, { state: 'read', draft: done.value });
    } catch (error) {
      feel('odmowa');
      change(id, { state: 'failed', error });
    }
  };
  const take = (all: readonly Blob[]) => {
    let already = pages.length;
    for (const file of all) {
      const fit = checkMenuFile(file, already);
      if (fit !== 'ok') return say(t(fit === 'pages' ? 'tooMany' : fit === 'size' ? 'tooBig' : 'badFile', { max: MENU_SCAN.pages, mb: MENU_SCAN.pdfBytes / 1_000_000 }), { urgent: true });
      already += 1;
      const id = ++next.current;
      setPages((now) => [...now, { id, file, picture: file.type.startsWith('image/') ? URL.createObjectURL(file) : null, state: 'sending', draft: null, error: null }]);
      void read(id, file);
    }
  };
  const photo = async (from: 'camera' | 'library') => {
    const got = await getPhoto({ from, maxEdge: 2400 }).catch(() => null);
    if (got?.status === 'denied') return say(w.permissions[from === 'camera' ? 'cameraPhoto' : 'photos'].off, { urgent: true });
    if (got?.status === 'photo') take([got.file]);
  };
  const drop = (page: Page) => {
    if (page.picture) URL.revokeObjectURL(page.picture);
    setPages((all) => all.filter(({ id }) => id !== page.id));
  };

  const busy = pages.some(({ state }) => state === 'sending' || state === 'reading');
  const found = joinDrafts(pages.flatMap((page) => page.draft ?? []));
  const many = countDraft(draft ?? found);
  const refused = pages.find(({ state }) => state === 'failed');

  if (draft) {
    const ready = languagesOf(draft);
    const unsure = withoutPrice(draft);
    const edit = (s: number, i: number, to: Partial<Line> | null) =>
      setDraft({ sections: draft.sections.map((section, at) => (at !== s ? section : { ...section, items: to === null ? section.items.filter((_, n) => n !== i) : section.items.map((item, n) => (n === i ? { ...item, ...to } : item)) })) });
    const word = (text: L10n, value: string): L10n => ({ ...text, [language]: value });
    const bad = Object.values(prices).some((text) => readMoney(text) === undefined) || !ready.pl.ready;
    const send = async () => {
      const done = await add.run({ venueId, draft: { sections: draft.sections.filter(({ items }) => items.length) } });
      if (!done.ok) return;
      feel('stempel');
      say(t('added', { count: many }), { tone: 'yes' });
      onDone();
    };
    return (
      <Sun key="found" hue={HUE.points} name={t('found')} onClose={() => setDraft(null)}
        footer={many ? <Button busy={add.busy} disabled={bad} onPress={() => void send()}>{t('addAll', { count: many })}</Button> : undefined}
        top={
          <>
            <Big value={many} unit={t('readOut', { count: many })} share={0.5} {...(unsure > 0 && { note: t('unsure', { count: unsure }) })} />
            <div className="m-langs" role="radiogroup" aria-label={t('language')}>
              {LOCALES.map((id) => (
                <button key={id} type="button" role="radio" aria-checked={language === id} data-press="" onClick={() => (feel('przeskok'), setLanguage(id))}>
                  <b>{id.toUpperCase()}</b><small>{ready[id].ready ? t('ready') : t('filled', { filled: ready[id].filled, all: ready[id].all })}</small>
                </button>
              ))}
            </div>
          </>
        }>
        {add.error ? <Refused error={add.error} /> : null}
        {draft.sections.map((section, s) => section.items.length ? (
          <div key={s} className="b-menu-section">
            <Input bare label={t('section')} value={section.name[language]} max={TEXT.menuSection} example={section.name.pl} onChange={(value) => setDraft({ sections: draft.sections.map((one, at) => (at === s ? { ...one, name: word(one.name, value) } : one)) })} />
            {section.items.map((item, i) => (
              <div key={`${s}-${i}-${section.items.length}`} className="b-draft" data-unsure={item.priceGrosze === null || undefined}>
                <Input bare label={t('name')} example={item.name.pl} value={item.name[language]} max={TEXT.menuItem} onChange={(value) => edit(s, i, { name: word(item.name, value) })} />
                <Input bare label={t('price')} example={t('price')} inputMode="decimal" value={prices[`${s}-${i}`] ?? writeMoney(item.priceGrosze, locale === 'en' ? '.' : ',')} onChange={(text) => {
                  setPrices((all) => ({ ...all, [`${s}-${i}`]: text }));
                  const value = readMoney(text);
                  if (value !== undefined) edit(s, i, { priceGrosze: value });
                }} />
                <IconButton look="bare" icon="close" label={`${t('drop')}: ${item.name.pl}`} onPress={() => (setPrices({}), edit(s, i, null))} />
              </div>
            ))}
          </div>
        ) : null)}
      </Sun>
    );
  }

  return (
    <Sun key="pages" hue={HUE.points} name={t('scan')} onClose={onDone}
      footer={many && !busy ? <Button onPress={() => setDraft(found)}>{t('check', { count: many })}</Button> : undefined}
      top={
        <>
          <div className="m-view" data-busy={busy || undefined} data-done={(many > 0 && !busy) || undefined}>
            {pages.at(-1)?.picture ? <img src={pages.at(-1)?.picture ?? ''} alt="" /> : null}
            <i /><i /><i /><i />
            <p role="status">{busy ? t('scanning') : many ? <><b>{many}</b>{t('readOut', { count: many })}</> : t('scanHow')}</p>
          </div>
          <Line>
            <Button icon="camera" onPress={() => void photo('camera')}>{t(pages.length ? 'nextPage' : 'takePhoto')}</Button>
            <Button look="quiet" icon="image" onPress={() => void photo('library')}>{t('gallery')}</Button>
          </Line>
          <TextButton onPress={() => files.current?.click()}>{t('pdf', { max: MENU_SCAN.pdfPages })}</TextButton>
          <input ref={files} type="file" hidden multiple accept="application/pdf,image/*" onChange={(event) => { take([...(event.target.files ?? [])]); event.target.value = ''; }} />
        </>
      }>
      {pages.length ? (
        <Part title={t('pages', { count: pages.length })}>
          <ul className="m-pages">
            {pages.map((page, i) => (
              <li key={page.id} data-state={page.state}>
                {page.picture ? <img src={page.picture} alt="" /> : <span>PDF</span>}
                <div><b>{t('page', { n: i + 1 })}</b><small role="status">{page.state === 'read' ? t('dishes', { count: page.draft ? countDraft(page.draft) : 0 }) : page.state === 'failed' ? describeError(page.error).title : t(page.state === 'sending' ? 'sending' : 'scanning')}</small></div>
                {page.state === 'failed' ? <IconButton look="bare" icon="refresh" label={`${w.buttons.retry}: ${t('page', { n: i + 1 })}`} onPress={() => void read(page.id, page.file)} /> : null}
                {page.state === 'read' ? <Icon name="check" size={22} weight={3} /> : null}
                <IconButton look="bare" icon="close" label={`${t('drop')}: ${t('page', { n: i + 1 })}`} onPress={() => drop(page)} />
              </li>
            ))}
          </ul>
          {refused && !busy ? <p className="su-text">{describeError(refused.error).body}</p> : null}
          {!many && !busy && !refused ? <p className="su-text">{t('nothing')}</p> : null}
        </Part>
      ) : null}
    </Sun>
  );
}
