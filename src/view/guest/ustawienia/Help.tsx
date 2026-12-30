import { useRef, useState } from 'react';
import { engineInfo } from '../../api';
import { boot, copyText, open as phone } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { Button, feel, Icon, Line, PageHead, say, Screen } from '../../kit';
import { OPERATOR } from '../../legal';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { Group, Row } from './parts';

const STEPS = [['h1', 'h1Text'], ['h2', 'h2Text'], ['h3', 'h3Text']] as const;
const QUESTIONS = [['q1', 'a1'], ['q2', 'a2'], ['q3', 'a3'], ['q4', 'a4'], ['q5', 'a5']] as const;

function Contact() {
  const t = useT(copy);
  const email = OPERATOR.email.trim();
  const number = OPERATOR.phone.trim();
  const write = async () => {
    try {
      await phone.url(`mailto:${email}?subject=TAPI%20${encodeURIComponent(boot.appVersion)}`);
    } catch {
      await copyText(email).then(() => say(t('noMail', { address: email })), () => say(t('copyFailed', { address: email })));
    }
  };
  if (!email && !number) return <p className="u-note">{t('noContact')}</p>;
  return (
    <Line>
      {email ? <Button icon="mail" label={`${t('write')}: ${email}`} onPress={() => void write()}>{t('write')}</Button> : null}
      {number ? <Button look="quiet" icon="phone" label={`${t('call')}: ${number}`} onPress={() => void phone.phone(number).catch(() => say(number))}>{t('call')}</Button> : null}
    </Line>
  );
}

export default function Help({ entryKey }: ScreenProps<'guest.help'>) {
  const t = useT(copy);
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<string | null>(null);
  useScroll(entryKey, box);
  return (
    <Screen scroll scrollRef={box} onClose={() => router.back()}>
      <PageHead bar={false} title={t('helpTitle')} />
      <ol className="u-steps">
        {STEPS.map(([name, text], i) => <li key={name}><i aria-hidden="true">{i + 1}</i><div><b>{t(name)}</b><p>{t(text)}</p></div></li>)}
      </ol>
      <Group title={t('questions')}>
        {QUESTIONS.map(([id, answer]) => (
          <div key={id} className="u-ask">
            <button type="button" aria-expanded={open === id} onClick={() => { feel('dotyk'); setOpen(open === id ? null : id); }}><span>{t(id)}</span><Icon name="down" size={16} weight={2} /></button>
            {open === id ? <p className="k-quick">{t(answer)}</p> : null}
          </div>
        ))}
      </Group>
      <Group title={t('documents')}>
        <Row onPress={() => sheets.open('legal', { doc: 'terms' })}>{t('terms')}</Row>
        <Row onPress={() => sheets.open('legal', { doc: 'privacy' })}>{t('policy')}</Row>
        <Row onPress={() => sheets.open('legal', { doc: 'biz' })}>{t('forVenues')}</Row>
      </Group>
      <div className="u-end">
        <Contact />
        <p className="u-sign k-note">{t('version', { version: boot.appVersion })}{engineInfo().mode === 'demo' ? `, ${t('demo')}` : ''}</p>
      </div>
    </Screen>
  );
}
