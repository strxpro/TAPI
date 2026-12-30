import { useState } from 'react';
import { useMutation, useProblem } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Area, Button, Count, feel, Line, SheetHead, Text, Word } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { Note, Seen } from '../parts';
import { copy } from './copy';
import './ludzie.css';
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
    <div className="lu-form">
      <SheetHead eyebrow={t('ledger')} title={name} />
      <div className="lu-sum">
        {/* `Count` never runs below zero, so a subtraction shows its final number at once. */}
        {by < 0 ? <Word align="middle">{signed(by)}</Word> : <Count align="middle" value={by} format={signed} />}
        <Text kind="small" as="div"><span>{t('now', { points: f.number(balance, 0) })}</span><span>{t('then', { points: f.number(balance + by, 0) })}</span></Text>
      </div>
      <div role="group" aria-label={t('steps')}>
        <Line>
          {STEPS.map((step) => (
            <Button key={step} look="quiet" onPress={() => go(step)} label={step > 0 ? t('add', { points: f.points(step) }) : t('take', { points: f.points(-step) })}>{signed(step)}</Button>
          ))}
        </Line>
      </div>
      {tried && by === 0 ? <Note alert>{t('pickPoints')}</Note> : null}
      <Area label={t('why')} value={reason} onChange={setReason} max={300} rows={2} error={tried && !reason.trim() ? t('reasonNeeded') : problem?.fields['reason']} />
      {by !== 0 && reason.trim() ? <Seen title={t('theySee')} icon="star" name={seen.title.replace('{points}', signed(by))}>{seen.body.replace('{text}', reason.trim())}</Seen> : null}
      <Refused error={adjust.error} />
      <HoldWhen label={t('pointsLabel', { points: signed(by) })} word={t('holdReveal')} sub={by < 0 ? t('holdTake') : t('holdAdd')} busy={adjust.busy} ready={by !== 0 && reason.trim() !== ''} onMissing={() => setTried(true)} onDone={() => void adjust.run({ personId, points: by, reason: reason.trim() })} />
    </div>
  );
}
