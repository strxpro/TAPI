import { useRef, useState } from 'react';
import { data, isApiError } from '../../api';
import type { Id, ListedInput } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Area, Button, feel, Icon, Screen, TextButton } from '../../kit';
import { router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Note, Title } from '../parts';
import { copy } from './copy';
import { placesIn } from './listed';
import './lokale.css';

type State = { at: 'waits' } | { at: 'busy' } | { at: 'in'; id: Id } | { at: 'twin'; id: Id | null } | { at: 'wrong'; fields: string[] } | { at: 'failed' };

/** Real places for our list, all from one file. One after another, so each says how it went. */
export default function FromFile(_: ScreenProps<'admin.venue-file'>) {
  const t = useT(copy);
  const f = useFormat();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [places, setPlaces] = useState<ListedInput[] | null>(null);
  const [states, setStates] = useState<State[]>([]);
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);

  const take = (said: string) => {
    setText(said);
    const found = said.trim() ? placesIn(said) : null;
    setBad(Boolean(said.trim()) && !found);
    if (!found) return;
    feel('klocek');
    setPlaces(found);
    setStates(found.map(() => ({ at: 'waits' })));
  };
  const put = async () => {
    if (!places) return;
    setBusy(true);
    let wrong = false;
    for (const [i, place] of places.entries()) {
      if (states[i]?.at === 'in') continue;
      const now = (state: State) => setStates((all) => all.map((one, n) => (n === i ? state : one)));
      now({ at: 'busy' });
      const put = await data.write('admin.venues.saveListed', { place });
      if (put.ok) {
        now({ at: 'in', id: put.value.venue.id });
        continue;
      }
      wrong = true;
      const { error } = put;
      now(isApiError(error, 'invalid') ? { at: 'wrong', fields: Object.keys(error.details.fields) }
        : isApiError(error, 'conflict') && error.details.reason === 'duplicate_venue' ? { at: 'twin', id: error.details.id } : { at: 'failed' });
    }
    setBusy(false);
    feel(wrong ? 'odmowa' : 'zgoda');
  };
  const said = (state: State): string =>
    state.at === 'in' ? t('fileIn') : state.at === 'twin' ? t('fileTwin') : state.at === 'wrong' ? t('fileFix', { fields: state.fields.join(', ') }) : state.at === 'failed' ? t('fileOther') : t('fileWaits');
  const left = states.filter(({ at }) => at !== 'in').length;
  return (
    <Screen scroll nav={false} onClose={() => router.back()} footer={places && left ? <Button busy={busy} onPress={() => void put()}>{t('fileGo', { count: left })}</Button> : undefined}>
      <Title sub={places ? undefined : t('fileText')}>{t('fileTitle')}</Title>
      <input ref={input} type="file" accept=".json,application/json" hidden onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void file.text().then(take); }} />
      {places ? (
        <>
          <ul className="lo-file" aria-live="polite">
            {places.map((place, i) => {
              const state = states[i] ?? { at: 'waits' };
              const id = state.at === 'in' || state.at === 'twin' ? state.id : null;
              return (
                <li key={`${place.key}-${i}`} data-at={state.at} aria-busy={state.at === 'busy'}>
                  <button type="button" data-press="" disabled={!id} onClick={() => id && router.push('admin.venue', { venueId: id })}>
                    <span><b>{String(place.name)}</b><small>{said(state)}{state.at === 'waits' && place.checkedOn ? ` · ${f.date(place.checkedOn, 'short')}` : ''}</small></span>
                    {state.at === 'waits' ? null : <Icon name={state.at === 'in' ? 'check' : state.at === 'busy' ? 'clock' : 'warning'} size={22} weight={2.4} />}
                  </button>
                </li>
              );
            })}
          </ul>
          {busy ? null : <TextButton onPress={() => { setPlaces(null); setText(''); }}>{t('fileAgain')}</TextButton>}
        </>
      ) : (
        <div className="lo-form">
          <Button look="soft" onPress={() => input.current?.click()}>{t('filePick')}</Button>
          <Area label={t('filePaste')} value={text} onChange={take} rows={8} />
          {bad ? <Note alert>{t('fileBad')}</Note> : null}
        </div>
      )}
    </Screen>
  );
}
