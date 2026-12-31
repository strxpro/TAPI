/** The colour and the drawn sign of a conversation, in one look. */
import type { TalkSign, TalkTheme } from '../../api/contract';
import { TALK_SIGNS, TALK_THEMES } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { feel, Icon } from '../../kit';
import { barwa } from '../../theme';
import { copy } from './copy';
import { Glyph, SIGN_GLYPH } from './glyphs';
import { THEME_HUE } from './look';

const THEMES = Object.keys(TALK_THEMES) as TalkTheme[];
const SIGNS = Object.keys(TALK_SIGNS) as TalkSign[];

export function Colours({ value, onChange }: { value: TalkTheme; onChange(theme: TalkTheme): void }) {
  const t = useT(copy);
  const f = useFormat();
  return (
    <div className="t-colours" role="radiogroup" aria-label={t('colour')}>
      {THEMES.map((theme) => <button key={theme} type="button" role="radio" aria-checked={value === theme} data-press="" aria-label={f.pick(TALK_THEMES[theme])} {...barwa(THEME_HUE[theme])} onClick={() => { feel('wybor'); onChange(theme); }}>{value === theme ? <Icon name="check" size={20} weight={3} /> : null}</button>)}
    </div>
  );
}
export function Signs({ value, onChange }: { value: TalkSign | null; onChange(sign: TalkSign): void }) {
  const t = useT(copy);
  const f = useFormat();
  return (
    <div className="t-signs" role="radiogroup" aria-label={t('sign')}>
      {SIGNS.map((sign) => <button key={sign} type="button" role="radio" aria-checked={value === sign} data-press="" aria-label={f.pick(TALK_SIGNS[sign])} onClick={() => { feel('wybor'); onChange(sign); }}><Glyph name={SIGN_GLYPH[sign]} size={25} weight={2.2} /></button>)}
    </div>
  );
}
