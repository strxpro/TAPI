/** The open day of a plan, with everything that can be missing in it. */
import { useState, type RefObject } from 'react';
import { useT } from '../../i18n/core';
import { Button, Empty, feel, say } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { Bench } from './bench';
import { Board } from './Board';
import { copy } from './copy';
import { DayTools } from './DayRow';

export function Table({ bench, board, scroller, editable, busy = false, times, plenty }: { bench: Bench; board: string; scroller: RefObject<HTMLDivElement | null>; editable: boolean; busy?: boolean; times: number; plenty: boolean }) {
  const t = useT(copy);
  const [filling, setFilling] = useState(false);
  const { days, day, refs, slots } = bench;
  const short = days.find((one) => one.day === day)?.short ?? null;
  const fill = async () => {
    if (filling) return;
    setFilling(true);
    const done = await bench.refill();
    setFilling(false);
    if (!done.ok) {
      feel('odmowa');
      return say(t('fillOff'));
    }
    feel('klocek');
    if (done.short) say(t(`short_${done.short}`));
  };
  // Everything is gone, or nothing can be had for so little: the knob over it brings the plan back.
  if (!refs.length) return busy ? null : <Empty title={t(bench.request.budgetGrosze === null ? 'emptyPlan' : 'tooLittle')} {...(editable && { next: { name: t('again'), onPress: () => router.replace('guest.planner', {}) } })}>{t(bench.request.budgetGrosze === null ? 'emptyPlanText' : 'tooLittleText')}</Empty>;
  return (
    <>
      {/* „Nothing better here” has already been said over the board. */}
      {short && slots.length && !(plenty && short === 'places') ? <p className="pl-note" role="status">{t(`short_${short}`)}</p> : null}
      {!slots.length && !bench.counting ? (
        <div className="pl-blank">
          <h2>{t('emptyDay')}</h2>
          {editable ? (
            <div className="pl-two">
              <Button look="quiet" icon="plus" onPress={() => sheets.open('plan-add', { board })}>{t('addOne')}</Button>
              <Button icon="spark" busy={filling} onPress={() => void fill()}>{t('fillDay')}</Button>
            </div>
          ) : null}
        </div>
      ) : <Board key={day} bench={bench} board={board} scroller={scroller} editable={editable} times={times} />}
      {editable ? <DayTools bench={bench} /> : null}
    </>
  );
}
