/** „Wygląd”: three skies to live under, the size of letters, the colour of the app, how much of it moves. */
import type { CSSProperties } from 'react';
import type { Theme } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { feel, Icon, pinPath, SwitchRow } from '../../kit';
import { walk } from '../../kit/Pasek';
import { setLighter, useLighter } from '../../motion';
import { pointOf } from '../../shell/app';
import { ACCENT_NAMES, useAccent } from '../../shell/accent';
import { ACCENT_HUE, barwa } from '../../theme';
import { copy } from './copy';
import { chooseLetters, LETTERS, useLetters, type Letters } from './letters';
import { chooseLook, useChosenLook, wearAccentFrom } from './look';
import { Group } from './parts';

const SWATCH = { clipPath: `path('${pinPath(52)}')` };
const SIZES = [['normal', 'lettersNormal'], ['big', 'lettersBig'], ['huge', 'lettersHuge']] as const satisfies readonly (readonly [Letters, string])[];
const SKIES = ['light', 'dark', 'system'] as const satisfies readonly Theme[];

export function Looks() {
  const t = useT(copy);
  const chosen = useChosenLook();
  const letters = useLetters();
  const accent = useAccent();
  const lighter = useLighter();
  return (
    <Group title={t('looks')} hue={91} part="looks">
      <div className="u-skies" role="radiogroup" aria-label={t('look')} onKeyDown={walk}>
        {SKIES.map((sky) => (
          <button key={sky} type="button" role="radio" aria-checked={sky === chosen} tabIndex={sky === chosen ? 0 : -1} data-press="" onClick={(event) => { feel(sky === chosen ? 'dotyk' : 'zatrzask'); chooseLook(sky, pointOf(event)); }}>
            <span className="u-sky" aria-hidden="true">
              {sky === 'dark' ? null : <i data-theme="light" {...barwa(232)}><i {...barwa(91)} /><i {...barwa(37)} /></i>}
              {sky === 'light' ? null : <i data-theme="dark" {...barwa(293)}><i /><i {...barwa(325)} /></i>}
            </span>
            <b>{t(sky === 'system' ? 'phone' : sky)}</b>
          </button>
        ))}
      </div>
      <div className="u-sizes" role="radiogroup" aria-label={t('letters')} onKeyDown={walk}>
        {SIZES.map(([size, name]) => (
          <button key={size} type="button" role="radio" aria-checked={size === letters} aria-label={t(name)} tabIndex={size === letters ? 0 : -1} data-press="" style={{ fontSize: `${(26 * LETTERS[size]) / 100}px` }} onClick={() => { feel('wybor'); chooseLetters(size); }}><span key={String(size === letters)} {...(size === letters && { className: 'k-pop' })}>Aa</span></button>
        ))}
      </div>
      <div className="u-inks" role="radiogroup" aria-label={t('accent')} onKeyDown={walk}>
        {ACCENT_NAMES.map((name, i) => (
          <button key={name} type="button" className="u-ink" role="radio" aria-checked={name === accent} tabIndex={name === accent ? 0 : -1} data-press="" {...barwa(ACCENT_HUE[name])} style={{ '--i': i } as CSSProperties}
            onClick={(event) => { if (name === accent) return; feel('zatrzask'); wearAccentFrom(name, pointOf(event)); }}>
            <span style={SWATCH}>{name === accent ? <Icon name="check" size={22} weight={3} className="k-pop" /> : null}</span>{t(name)}
          </button>
        ))}
      </div>
      <SwitchRow value={lighter} onChange={setLighter} sub={t('calmerText')}>{t('calmer')}</SwitchRow>
    </Group>
  );
}
