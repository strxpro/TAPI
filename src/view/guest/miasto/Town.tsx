/** The town, always at the top left: everything on the screen is about it. A touch opens the ways to change it. */
import { memo, useRef, useState } from 'react';
import { TOWNS_CREDIT, useTown, useTownLocale, useTownSearch } from '../../api';
import type { Town } from '../../api/contract';
import { open as phone } from '../../feel/bridge';
import { setLocale, useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Icon, SearchField, SheetHead, TextButton, useAct, Wait } from '../../kit';
import { sheets } from '../../shell/app';
import { barwa } from '../../theme';
import type { SheetProps } from '../../shell/sheets';
import { words } from './words';
import './miasto.css';

/** On the line of the search and the face. `note` is one quiet line: the day, the hour and the district. */
export const TownPill = memo(function TownPill({ note }: { note: string }) {
  const t = useT(words);
  const f = useFormat();
  const { town } = useTown();
  const name = f.pick(town.name);
  return (
    <button type="button" className="od-town" data-press="" aria-haspopup="dialog" aria-label={`${t('townPick', { town: name })}. ${note}`} onClick={() => { feel('dotyk'); sheets.open('town', {}); }}>
      <Icon name="pin" size={21} weight={2.2} />
      <span><b data-long={name.length > 13 || undefined}>{name}</b><small>{note}</small></span>
      <Icon name="down" size={15} weight={2.6} />
    </button>
  );
});

const COLOURS = [350, 26, 218, 268, 90] as const;
const SPEAKS = { pl: 'speakPl', en: 'speakEn', it: 'speakIt' } as const;

export default function TownSheet({ close }: SheetProps<'town'>) {
  const t = useT(words);
  const f = useFormat();
  const w = glossary[useLocale()];
  const { town, set, find, source, recent } = useTown();
  const [typed, setTyped] = useState('');
  const [trouble, setTrouble] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const { towns, guessed, ours, failed, retry } = useTownSearch(typed);
  const offered = useTownLocale();
  const field = useRef<HTMLInputElement>(null);

  const found = useAct(async () => {
    setTrouble(null);
    const how = await find();
    if (how === 'ok') {
      setTimeout(() => close(), 420);
      return true;
    }
    setDenied(how === 'denied');
    setTrouble(t(how === 'denied' ? 'townDenied' : how === 'disabled' ? 'townOff' : how === 'abroad' ? 'townAbroad' : 'townSlow'));
    feel('odmowa');
    field.current?.focus();
    return false;
  }, { busy: t('townFinding'), done: t('townFound') });

  const pick = (one: Town) => {
    feel('zatrzask');
    void set(one);
    close();
  };
  const row = (one: Town) => (
    <li key={one.id}>
      <button type="button" className="od-town-row" data-press="" aria-current={one.id === town.id || undefined} onClick={() => pick(one)}>
        <Icon name="pin" size={20} weight={2} />
        <span><b>{f.pick(one.name)}</b><small>{f.pick(one.region)}</small></span>
        {one.id === town.id ? <Icon name="check" size={20} weight={2.6} /> : null}
      </button>
    </li>
  );
  const typing = typed.trim().length > 0;
  const others = ours?.filter((one) => one.id !== town.id);
  const lately = recent.filter((one) => one.id !== town.id && !ours?.some(({ id }) => id === one.id));
  return (
    <div className="od-sheet">
      <SheetHead title={t('townTitle')} />
      <Button icon="near" act={found} look={source === 'gps' ? 'soft' : 'main'}>{t('townFind')}</Button>
      {trouble ? <p className="od-say" role="status">{trouble}{denied ? <> <TextButton onPress={() => void phone.settings()}>{w.buttons.openSettings}</TextButton></> : null}</p> : null}
      <SearchField ref={field} label={t('townType')} value={typed} onChange={setTyped} clearLabel={t('townClear')} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search"
        onKeyDown={(event) => { if (event.key === 'Enter' && typing && towns?.[0]) pick(towns[0]); }} />
      {failed ? <p className="od-say">{t('townFailed')} <TextButton onPress={retry}>{w.buttons.retry}</TextButton></p> : null}
      {typing ? (
        towns === null && !failed ? <Wait rows={3} /> : towns?.length ? <>{guessed ? <p className="od-say" role="status">{t('townGuess')}</p> : null}<ul className="od-towns" aria-live="polite">{towns.map(row)}</ul></> : failed ? null : <p className="od-say">{t('townNone')}</p>
      ) : (
        <>
          <ul className="od-towns">{row(town)}</ul>
          {failed ? null : (
            <>
              <p className="k-eyebrow">{t('townOurs')}</p>
              <ul className="od-ours" aria-busy={!others || undefined}>
                {others?.map((one, n) => (
                  <li key={one.id}><button type="button" data-press="" {...barwa(COLOURS[n % COLOURS.length]!)} onClick={() => pick(one)}><b>{f.pick(one.name)}</b><Icon name="next" size={18} weight={2.8} /></button></li>
                ))}
              </ul>
            </>
          )}
          {lately.length ? <><p className="k-eyebrow">{t('townRecent')}</p><ul className="od-towns">{lately.map(row)}</ul></> : null}
          {offered ? <Button look="soft" icon="globe" onPress={() => { feel('zatrzask'); setLocale(offered); close(); }}>{t('speak', { language: t(SPEAKS[offered]) })}</Button> : null}
        </>
      )}
      <p className="od-credit"><button type="button" onClick={() => void phone.url(TOWNS_CREDIT.url)}>{t('townCredit', { name: TOWNS_CREDIT.name, license: TOWNS_CREDIT.license })}</button></p>
    </div>
  );
}
