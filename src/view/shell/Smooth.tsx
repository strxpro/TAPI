/** What „Sprawdź płynność” has measured: two numbers a person understands, and one line to send to us. */
import { useState } from 'react';
import { copyText } from '../feel/bridge';
import { feel } from '../feel/feel';
import { defineCopy, useLocale, useT } from '../i18n/core';
import { Button, SheetHead } from '../kit';
import { barwa } from '../theme';
import type { SheetProps } from './sheets';
import { measure } from './measure';
import './trial.css';

const copy = defineCopy({
  pl: {
    good: 'Płynnie', fair: 'Prawie płynnie', poor: 'Tnie się', unknown: 'Nie zmierzyłem',
    frames: 'klatek na sekundę. Przy 60 wszystko płynie.', tab: 'tyle czeka się na zakładkę.', seconds: '{value} s',
    send: 'Skopiuj wynik i wyślij go nam. Będziemy wiedzieć, co poprawić na Twoim telefonie.', again: 'Jeszcze raz', copy: 'Skopiuj wynik', copied: 'Skopiowane', failed: 'Nie udało się skopiować', none: 'Nic się nie poruszyło. Spróbuj jeszcze raz.',
  },
  en: {
    good: 'Smooth', fair: 'Nearly smooth', poor: 'It stutters', unknown: 'Nothing measured',
    frames: 'frames a second. At 60 everything flows.', tab: 'is how long a tab takes.', seconds: '{value} s',
    send: 'Copy the result and send it to us, so we know what to fix on your phone.', again: 'Once more', copy: 'Copy the result', copied: 'Copied', failed: 'Copying didn’t work', none: 'Nothing moved. Try once more.',
  },
  it: {
    good: 'Fluido', fair: 'Quasi fluido', poor: 'Va a scatti', unknown: 'Nessuna misura',
    frames: 'fotogrammi al secondo. A 60 tutto scorre.', tab: 'è il tempo di una scheda.', seconds: '{value} s',
    send: 'Copia il risultato e mandacelo: così sappiamo cosa migliorare sul tuo telefono.', again: 'Ancora una volta', copy: 'Copia il risultato', copied: 'Copiato', failed: 'Copia non riuscita', none: 'Non si è mosso nulla. Riprova.',
  },
});

const GOOD = 54;
const FAIR = 42;

export default function Smooth({ params: { seen, line }, close }: SheetProps<'smooth'>) {
  const t = useT(copy);
  const locale = useLocale();
  const [told, setTold] = useState<'copied' | 'failed' | null>(null);
  const word = seen.fps === null ? 'unknown' : seen.fps >= GOOD ? 'good' : seen.fps >= FAIR ? 'fair' : 'poor';
  const again = (): void => {
    close();
    void measure();
  };
  return (
    <div className="sm">
      <SheetHead title={t(word)} />
      {seen.fps === null && !seen.tabs ? <p className="sm-line">{t('none')}</p> : (
        <div className="sm-two">
          {seen.fps === null ? null : <div {...barwa(word === 'poor' ? 37 : 91)}><b>{seen.fps}</b><span>{t('frames')}</span></div>}
          {seen.tabs ? <div {...barwa(232)}><b>{t('seconds', { value: (seen.tabs.whole / 1000).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })}</b><span>{t('tab')}</span></div> : null}
        </div>
      )}
      <p className="sm-line">{t('send')}</p>
      <div className="sm-more">
        <Button icon={told === 'copied' ? 'check' : 'doc'} onPress={() => void copyText(line).then(() => (feel('zatrzask'), setTold('copied')), () => setTold('failed'))}>{t(told ?? 'copy')}</Button>
        <Button tone="block" onPress={again}>{t('again')}</Button>
      </div>
    </div>
  );
}
