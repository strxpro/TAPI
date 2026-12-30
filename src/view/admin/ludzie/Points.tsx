import { useState } from 'react';
import { useMutation, useProblem } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Area, Block, Count, feel, Line, Pair, Text, Word } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { HoldWhen, Refused, useWords } from './shared';

const STEPS = [-100, -10, 10, 100] as const;
const MOST = 10_000;

export default function Points({ params: { personId, name, balance }, close }: SheetProps<'person-points'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const [by, setBy] = useState(0);
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const adjust = useMutation('admin.people.adjustPoints', { onSuccess: () => close(true) });
  const problem = useProblem(adjust.error);
  const signed = (value: number) => (value > 0 ? `+${f.number(value, 0)}` : f.number(value, 0));

  const go = (step: number) => {
    const next = Math.max(-Math.min(balance, MOST), Math.min(MOST, by + step));
    if (next === by) return feel('opor');
    setBy(next);
    adjust.reset();
  };
  const seen = words.notifications.points_adjusted;

  return (
    <>
      <Block tone="number" height={230} pad="18px 20px 16px">
        <Text kind="small" as="h2" style={{ marginRight: 60 }}>{name}</Text>
        {/* `Count` never runs below zero, so a subtraction shows its final number at once. */}
        {by < 0 ? <Word align="middle" valign="middle" lines={1} style={{ margin: '10px 0 8px' }}>{signed(by)}</Word> : <Count align="middle" valign="middle" value={by} format={signed} style={{ margin: '10px 0 8px' }} />}
        <Pair kind="small"><span>{t('now', { points: f.number(balance, 0) })}</span><span>{t('then', { points: f.number(balance + by, 0) })}</span></Pair>
      </Block>
      <Line height={88} role="group" aria-label={t('steps')}>
        {STEPS.map((step) => (
          <Block key={step} tone={step > 0 ? 'yes' : 'no'} grow={Math.abs(step) === 100 ? 1.25 : 1} pad="14px 10px" onPress={() => go(step)}
            label={step > 0 ? t('add', { points: f.points(step) }) : t('take', { points: f.points(-step) })}>
            <Word align="middle" valign="middle" lines={1}>{signed(step)}</Word>
          </Block>
        ))}
      </Line>
      {tried && by === 0 ? <Text kind="small" style={{ padding: '4px 16px' }}>{t('pickPoints')}</Text> : null}
      <Area label={t('why')} value={reason} onChange={setReason} max={300} rows={2} error={tried && !reason.trim() ? t('reasonNeeded') : problem?.fields['reason']} />
      {by !== 0 && reason.trim() ? (
        <Block tone="card" grow={0} pad="16px 20px">
          <Text kind="note">{t('theySee')}</Text>
          <Text kind="body">{seen.title.replace('{points}', signed(by))}</Text>
          <Text kind="small" lines={3}>{seen.body.replace('{text}', reason.trim())}</Text>
        </Block>
      ) : null}
      <Refused error={adjust.error} />
      <HoldWhen label={t('pointsLabel', { points: signed(by) })} height={140} busy={adjust.busy} ready={by !== 0 && reason.trim() !== ''} onMissing={() => setTried(true)} onDone={() => void adjust.run({ personId, points: by, reason: reason.trim() })}>
        <Word valign="middle" style={{ marginBottom: 6 }}>{t('holdReveal')}</Word>
        <Text>{by < 0 ? t('holdTake') : t('holdAdd')}</Text>
      </HoldWhen>
    </>
  );
}
