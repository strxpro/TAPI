/** The field for one’s own words. What the app has understood lights up under the letters, so nobody has to guess. */
import { useId } from 'react';
import { feel, Icon } from '../../kit';
import { pieces, type Understood } from './understand';

const LONGEST = 160;

export function Say({ value, marks, onChange, label, placeholder, clear }: { value: string; marks: Understood['marks']; onChange(value: string): void; label: string; placeholder: string; clear: string }) {
  const id = useId();
  return (
    <div className="pl-say" data-full={value ? '' : undefined}>
      <label className="k-sr" htmlFor={id}>{label}</label>
      <span>
        <span className="pl-say-under" aria-hidden="true">{value ? pieces(value, marks).map(({ text, hit }, i) => (hit ? <mark key={`${i}${text}`}>{text}</mark> : text)) : placeholder}{'\u200b'}</span>
        <textarea
          id={id} value={value} placeholder={placeholder} rows={1} maxLength={LONGEST} enterKeyHint="done" autoComplete="off" autoCapitalize="sentences" spellCheck={false}
          onChange={(event) => onChange(event.target.value.replace(/\n/g, ' '))}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            event.currentTarget.blur();
          }}
        />
      </span>
      {value ? <button type="button" data-press="" aria-label={clear} onClick={() => { feel('cofnij'); onChange(''); }}><Icon name="close" size={18} weight={2.8} /></button> : null}
    </div>
  );
}
