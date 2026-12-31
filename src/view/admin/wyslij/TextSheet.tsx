import { useState } from 'react';
import type { Locale } from '../../api/contract';
import { findAlcohol, TEXT } from '../../config/business';
import { useT } from '../../i18n/core';
import { Area, Button, Segments, SheetHead } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { Note } from '../parts';
import { copy } from './copy';
import './send.css';

export default function TextSheet({ params, close }: SheetProps<'send-text'>) {
  const t = useT(copy);
  const [lang, setLang] = useState<Locale>('pl');
  const [title, setTitle] = useState(params.title);
  const [body, setBody] = useState(params.body);
  const banned = (text: string) => {
    const found = findAlcohol(text);
    return found.length ? t('alcohol', { words: found.join(', ') }) : undefined;
  };
  const stops = [...Object.values(title), ...Object.values(body)].some((text) => findAlcohol(text).length > 0);
  return (
    <div className="wys-form">
      <SheetHead title={t('fresh')} />
      <Segments<Locale> label={t('language')} value={lang} onChange={setLang} options={(['pl', 'en', 'it'] as const).map((id) => ({ id, name: t(id === 'pl' ? 'polish' : id === 'en' ? 'english' : 'italian') }))} />
      <Area key={`t-${lang}`} label={t('title')} rows={2} max={TEXT.broadcastTitle} autoFocus value={title[lang]} onChange={(text) => setTitle({ ...title, [lang]: text.replace(/\n/g, ' ') })} error={banned(title[lang])} />
      <Area key={`b-${lang}`} label={t('body')} rows={4} max={TEXT.broadcastBody} value={body[lang]} onChange={(text) => setBody({ ...body, [lang]: text })} error={banned(body[lang])} />
      {lang !== 'pl' && !title.pl.trim() ? <Note>{t('polishFirst')}</Note> : null}
      <Button disabled={stops} onPress={() => close({ title, body })}>{t('done')}</Button>
    </div>
  );
}
