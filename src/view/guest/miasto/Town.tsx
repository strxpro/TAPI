/** The town, always at the top left: everything on the screen is about it. A touch opens the ways to change it. */
import { memo, useRef, useState } from 'react';
import { TOWNS_CREDIT, useQuery, useTown, useTownLocale, useTownSearch } from '../../api';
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
  const { town, source } = useTown();
  const name = f.pick(town.name);
  // Nobody has said yet that this is their town.
  const line = source === 'default' ? t('townOther') : note;
  return (
    <button type="button" className="od-town" data-press="" aria-haspopup="dialog" aria-label={`${t('townPick', { town: name })}. ${note}`} onClick={() => { feel('dotyk'); sheets.open('town', {}); }}>
      <Icon name="pin" size={21} weight={2.2} />
      <span><b data-long={name.length > 13 || undefined}>{name}</b><small>{line}</small></span>
      <Icon name="down" size={15} weight={2.6} />
    </button>
  );
});

const COLOURS = [350, 26, 218, 268, 90] as const;
const SPEAKS = { pl: 'speakPl', en: 'speakEn', it: 'speakIt' } as const;

/** A town with places: a tile in colour. While somebody types it also says how many there are. */
function Ours({ town, hue, counted, now, onPick }: { town: Town; hue: number; counted?: boolean; now?: boolean; onPick(town: Town): void }) {
  const t = useT(words);
  const f = useFormat();
  // The map of that town asks for the same: whoever picks it has it already.
  const count = useQuery('venues.pins', { town: town.id }, { enabled: counted === true }).data?.length;
  return (
    <button type="button" data-press="" aria-current={now || undefined} {...barwa(hue)} onClick={() => onPick(town)}>
      <span><b>{f.pick(town.name)}</b>{counted ? <small>{f.pick(town.region)}{count ? ` · ${t('places', { count })}` : ''}</small> : null}</span>
      <Icon name={now ? 'check' : 'next'} size={18} weight={2.8} />
    </button>
  );
}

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
  const row = (one: Town, bare = false) => (
    <li key={one.id}>
      <button type="button" className="od-town-row" data-press="" data-bare={bare || undefined} aria-current={one.id === town.id || undefined} onClick={() => pick(one)}>
        <Icon name="pin" size={20} weight={2} />
        <span><b>{f.pick(one.name)}</b><small>{f.pick(one.region)}{bare ? ` · ${t('townBare')}` : ''}</small></span>
        {one.id === town.id ? <Icon name="check" size={20} weight={2.6} /> : null}
      </button>
    </li>
  );
  const typing = typed.trim().length > 0;
  const hueOf = (one: Town) => COLOURS[Math.max(0, others?.findIndex(({ id }) => id === one.id) ?? 0) % COLOURS.length]!;
  const withPlaces = (one: Town) => ours?.some(({ id }) => id === one.id) === true;
  const others = ours?.filter((one) => one.id !== town.id);
  const lately = recent.filter((one) => one.id !== town.id && !ours?.some(({ id }) => id === one.id));
  return (
    <div className="od-sheet">
      <SheetHead title={t('townTitle')} />
      <Button icon="near" act={found} look={source === 'gps' ? 'soft' : 'main'}>{t('townFind')}</Button>
      {trouble ? <p className="od-say" role="status">{trouble}{denied ? <> <TextButton onPress={() => void phone.settings()}>{w.buttons.openSettings}</TextButton></> : null}</p> : null}
      <SearchField ref={field} label={t('townType')} value={typed} onChange={setTyped} clearLabel={t('townClear')} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search"
        onKeyDown={(event) => { if (event.key === 'Enter' && typing && towns?.[0]) pick(towns.find(withPlaces) ?? towns[0]); }} />
      {failed ? <p className="od-say">{t('townFailed')} <TextButton onPress={retry}>{w.buttons.retry}</TextButton></p> : null}
      {typing ? (
        towns === null && !failed ? <Wait rows={3} /> : towns?.length ? <>{guessed ? <p className="od-say" role="status">{t('townGuess')}</p> : null}<div className="od-found" aria-live="polite">
          {towns.some(withPlaces) ? <ul className="od-ours" data-found="">{towns.filter(withPlaces).map((one) => <li key={one.id}><Ours town={one} hue={hueOf(one)} counted now={one.id === town.id} onPick={pick} /></li>)}</ul> : null}
          <ul className="od-towns">{towns.filter((one) => !withPlaces(one)).map((one) => row(one, true))}</ul>
        </div></> : failed ? null : <p className="od-say">{t('townNone')}</p>
      ) : (
        <>
          <ul className="od-towns">{row(town)}</ul>
          {failed ? null : (
            <>
              <p className="k-eyebrow">{t('townOurs')}</p>
              <ul className="od-ours" aria-busy={!others || undefined}>
                {others?.map((one) => <li key={one.id}><Ours town={one} hue={hueOf(one)} onPick={pick} /></li>)}
              </ul>
            </>
          )}
          {lately.length ? <><p className="k-eyebrow">{t('townRecent')}</p><ul className="od-towns">{lately.map((one) => row(one))}</ul></> : null}
          {offered ? <Button look="soft" icon="globe" onPress={() => { feel('zatrzask'); setLocale(offered); close(); }}>{t('speak', { language: t(SPEAKS[offered]) })}</Button> : null}
        </>
      )}
      <p className="od-credit"><button type="button" onClick={() => void phone.url(TOWNS_CREDIT.url)}>{t('townCredit', { name: TOWNS_CREDIT.name, license: TOWNS_CREDIT.license })}</button></p>
    </div>
  );
}
