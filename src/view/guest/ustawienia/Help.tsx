import { useRef, useState } from 'react';
import { engineInfo } from '../../api';
import { boot, copyText, open as phone } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { Block, Choice, Line, say, Screen, Text, Word } from '../../kit';
import { OPERATOR } from '../../legal';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { lettering } from './parts';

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
  if (!email && !number) {
    return (
      <Block tone="lemon" height={Math.round(184 * lettering())} role="group">
        <Word heading={2} valign="middle">{t('noContactTitle')}</Word>
        <Text kind="small" style={{ marginTop: 8 }}>{t('noContact')}</Text>
      </Block>
    );
  }
  return (
    <Line height={150}>
      {email && <Block tone="active" grow={1.3} label={`${t('write')}: ${email}`} onPress={() => void write()}><Word align="middle" valign="middle">{t('write')}</Word></Block>}
      {number && <Block tone="lemon" label={`${t('call')}: ${number}`} onPress={() => void phone.phone(number).catch(() => say(number))}><Word align="middle" valign="middle">{t('call')}</Word></Block>}
    </Line>
  );
}

export default function Help({ entryKey }: ScreenProps<'guest.help'>) {
  const t = useT(copy);
  const box = useRef<HTMLDivElement>(null);
  const [question, setQuestion] = useState<(typeof QUESTIONS)[number][0]>('q1');
  useScroll(entryKey, box);
  return (
    <Screen scroll scrollRef={box} left={t('help')} onClose={() => router.back()}>
      <Choice label={t('questions')} axis="y" height={Math.round(620 * lettering())} big={3.1} value={question} onChange={setQuestion} options={QUESTIONS.map(([id, answer]) => ({
        id, name: t(id), ...(id === question && { tone: 'amber' as const }),
        open: <><Word heading={2} valign="middle">{t(id)}</Word><Text kind="small" read style={{ flex: 'none', marginTop: 8 }}>{t(answer)}</Text></>,
      }))} />
      <Contact />
      <Line height={92}>
        <Block grow={1.1} morph="legal-terms" onPress={(press) => router.push('guest.legal', { doc: 'terms' }, press)}><Word align="middle" valign="middle">{t('terms')}</Word></Block>
        <Block morph="legal-privacy" onPress={(press) => router.push('guest.legal', { doc: 'privacy' }, press)}><Word align="middle" valign="middle">{t('policy')}</Word></Block>
        <Block morph="legal-biz" onPress={(press) => router.push('guest.legal', { doc: 'biz' }, press)}><Word align="middle" valign="middle">{t('forVenues')}</Word></Block>
      </Line>
      <Text kind="note" align="middle" style={{ padding: '10px 0 14px' }}>
        {t('version', { version: boot.appVersion })}{engineInfo().mode === 'demo' ? `, ${t('demo')}` : ''}
      </Text>
    </Screen>
  );
}
