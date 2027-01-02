/** „Gdzie mieszkasz?”: the town on the screen stands first, then the ones with our places; any other is found by typing. A touch is the whole answer. */
import { useState } from 'react';
import { useMutation, useTown, useTownSearch } from '../../api';
import type { Town } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { feel, Icon, SearchField, TextButton, Wait } from '../../kit';
import { barwa } from '../../theme';
import { sayWhy } from '../ustawienia/parts';
import { copy } from './copy';
import './dom.css';

const HUES = [355, 37, 232, 268, 92, 325] as const;
/** With the first one: what fits without scrolling. */
const MOST = 6;

/** `said`: the answer given before. */
export function Dom({ said, onSaved }: { said?: string | undefined; onSaved(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const { town, set, source } = useTown();
  const [typed, setTyped] = useState('');
  const { towns, ours, failed, retry } = useTownSearch(typed);
  const update = useMutation('profile.update');
  const [picked, setPicked] = useState<string | null>(null);
  const typing = typed.trim().length > 0;
  const near = [town, ...(ours ?? []).filter(({ id }) => id !== town.id)].slice(0, MOST);
  const pick = async (one: Town) => {
    if (picked) return;
    feel('zatrzask');
    setPicked(one.id);
    const done = await update.run({ home: one.id });
    if (!done.ok) {
      setPicked(null);
      return sayWhy(done.error);
    }
    // Nobody has chosen a town yet: then this one is on the screen too.
    if (source === 'default') void set(one);
    onSaved();
  };
  return (
    <div className="rj-home" aria-busy={update.busy || undefined}>
      <SearchField label={t('homeType')} value={typed} onChange={setTyped} clearLabel={t('homeClear')} autoComplete="address-level2" autoCorrect="off" spellCheck={false} enterKeyHint="search"
        onKeyDown={(event) => { if (event.key !== 'Enter') return; event.preventDefault(); if (typing && towns?.[0]) void pick(towns[0]); }} />
      {typing ? (
        <div className="rj-found" aria-live="polite">
          {failed ? <p>{t('homeFailed')} <TextButton onPress={retry}>{t('homeAgain')}</TextButton></p> : towns === null ? <Wait rows={3} /> : towns.length ? (
            <ul>{towns.map((one) => <li key={one.id}><button type="button" data-press="" data-picked={picked === one.id || undefined} onClick={() => void pick(one)}><Icon name="pin" size={20} weight={2.2} /><span><b>{f.pick(one.name)}</b><small>{f.pick(one.region)}</small></span></button></li>)}</ul>
          ) : <p>{t('homeNone')}</p>}
        </div>
      ) : (
        <div className="rj-towns">
          {near.map((one, i) => <button key={one.id} type="button" data-press="" data-picked={(picked ?? said) === one.id || undefined} aria-pressed={said ? (picked ?? said) === one.id : undefined} {...barwa(HUES[i % HUES.length]!)} onClick={() => void pick(one)}><b>{f.pick(one.name)}</b><small>{f.pick(one.region)}</small></button>)}
        </div>
      )}
    </div>
  );
}
