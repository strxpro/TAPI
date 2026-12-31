/** Languages: the three the app speaks, and the ones people wait for. */
import { useMutation, useQuery } from '../../api';
import type { Locale, Wish } from '../../api/contract';
import { WISH, WISH_LANGUAGES } from '../../config/business';
import { setLocale, useLocale, useT } from '../../i18n/core';
import { Chip, feel, Icon, SheetHead } from '../../kit';
import { walk } from '../../kit/Pasek';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { copy, LANGUAGE_NAMES } from './copy';
import { useKeepLocale } from './locale';
import { Enter, Group, sayWhy, useStanding } from './parts';

const NONE: Wish[] = [];

export default function Language(_: SheetProps<'language'>) {
  const t = useT(copy);
  const now = useLocale();
  useKeepLocale();
  return (
    <>
      <SheetHead title={t('languageTitle')} />
      <div className="u-langs" role="radiogroup" aria-label={t('language')} onKeyDown={walk}>
        {(['pl', 'en', 'it'] as const).map((id: Locale) => (
          <button key={id} type="button" className="u-lang" role="radio" aria-checked={id === now} aria-label={LANGUAGE_NAMES[id]} tabIndex={id === now ? 0 : -1} data-press="" {...barwa(172)}
            onClick={() => { if (id === now) return; feel('zatrzask'); setLocale(id); }}>
            <span><b lang={id}>{LANGUAGE_NAMES[id]}</b>{id === now ? null : <small>{t(id)}</small>}</span>
            {id === now ? <Icon name="check" size={24} weight={3} className="k-pop" /> : null}
          </button>
        ))}
      </div>
      <Missing />
    </>
  );
}

/** A language is added only whole, so a wish is what a person can give: the owner sees how many wait for which. */
function Missing() {
  const t = useT(copy);
  const ready = useStanding() === 'ready';
  const wishes = useQuery('profile.wishes', {}, { enabled: ready }).data ?? NONE;
  const change = useMutation('profile.wish');
  const mine = wishes.filter(({ kind }) => kind === 'language').map(({ value }) => value);
  const flip = async (value: string) => {
    const wanted = !mine.includes(value);
    if (wanted && mine.length >= WISH.languages) return feel('opor');
    const done = await change.run({ kind: 'language', value, wanted });
    if (done.ok) feel(wanted ? 'zatrzask' : 'cofnij');
    else sayWhy(done.error);
  };
  return (
    <Group title={t('missing')} note={ready ? (mine.length ? t('missingMax', { count: mine.length }) : null) : t('missingStranger')}>
      {ready ? (
        <>
          <p className="me-lead">{t('missingText')}</p>
          <div className="me-chips">{Object.entries(WISH_LANGUAGES).map(([id, name]) => <Chip key={id} on={mine.includes(id)} onPress={() => void flip(id)}>{name}</Chip>)}</div>
        </>
      ) : <Enter />}
    </Group>
  );
}
