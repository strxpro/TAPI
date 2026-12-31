/** „Pomoc”: how each screen works in three sentences and a button that starts it, then questions, documents and a person to write to. */
import { useRef, useState } from 'react';
import { boot, copyText, open as phone } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { Button, feel, Icon, Line, PageHead, say, Screen, type IconName } from '../../kit';
import { OPERATOR } from '../../legal';
import { openPanel, router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { Version } from './Card';
import { copy } from './copy';
import { Group, Pinned, Row } from './parts';

const STEPS = [['h1', 'h1Text', 172], ['h2', 'h2Text', 78], ['h3', 'h3Text', 293]] as const;
/** The same order as the menu at the bottom; the plan stands beside the scan, where it is used. */
const SCREENS = [
  { id: 'hCity', icon: 'pin', hue: 172, steps: ['hCity1', 'hCity2', 'hCity3'], go: () => router.select('guest.city') },
  { id: 'hMap', icon: 'map', hue: 195, steps: ['hMap1', 'hMap2', 'hMap3'], go: () => router.select('guest.map') },
  { id: 'hTap', icon: 'scan', hue: 78, steps: ['hTap1', 'hTap2', 'hTap3'], go: () => router.select('guest.tap') },
  { id: 'hPlan', icon: 'route', hue: 37, steps: ['hPlan1', 'hPlan2', 'hPlan3'], go: () => router.push('guest.planner') },
  { id: 'hCrew', icon: 'people', hue: 293, steps: ['hCrew1', 'hCrew2', 'hCrew3'], go: () => router.select('guest.crew') },
  { id: 'hMe', icon: 'user', hue: 172, steps: ['hMe1', 'hMe2', 'hMe3'], go: () => openPanel('points') },
] as const satisfies readonly { id: string; icon: IconName; hue: number; steps: readonly string[]; go(): void }[];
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
  const flip = (id: string) => { feel('dotyk'); setOpen(open === id ? null : id); };
  return (
    <Screen scroll scrollRef={box} onClose={() => router.back()}>
      <PageHead bar={false} title={t('helpTitle')} />
      <ol className="u-steps">
        {STEPS.map(([name, text, hue], i) => <li key={name} {...barwa(hue)}><i aria-hidden="true">{i + 1}</i><div><b>{t(name)}</b><p>{t(text)}</p></div></li>)}
      </ol>
      <Group title={t('hWhere')}>
        {SCREENS.map(({ id, icon, hue, steps, go }) => (
          <div key={id} className="u-ask">
            <button type="button" aria-expanded={open === id} onClick={() => flip(id)}><Pinned icon={icon} hue={hue} /><span>{t(id)}</span><Icon name="down" size={18} weight={2.4} /></button>
            {open === id ? (
              <div className="k-quick">
                <ul className="u-lose">{steps.map((step) => <li key={step}><Icon name="check" size={18} weight={3} />{t(step)}</li>)}</ul>
                <Button size="small" arrow onPress={go}>{t('hGo')}</Button>
              </div>
            ) : null}
          </div>
        ))}
      </Group>
      <Group title={t('questions')}>
        {QUESTIONS.map(([id, answer]) => (
          <div key={id} className="u-ask">
            <button type="button" aria-expanded={open === id} onClick={() => flip(id)}><span>{t(id)}</span><Icon name="down" size={18} weight={2.4} /></button>
            {open === id ? <div className="k-quick"><p>{t(answer)}</p></div> : null}
          </div>
        ))}
      </Group>
      <Group title={t('documents')}>
        <Row icon="doc" hue={250} onPress={() => sheets.open('legal', { doc: 'terms' })}>{t('terms')}</Row>
        <Row icon="doc" hue={250} onPress={() => sheets.open('legal', { doc: 'privacy' })}>{t('policy')}</Row>
        <Row icon="shop" hue={78} onPress={() => sheets.open('legal', { doc: 'biz' })}>{t('forVenues')}</Row>
      </Group>
      <div className="u-end"><Contact /><Version /></div>
    </Screen>
  );
}
