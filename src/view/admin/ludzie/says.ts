/** What the numbers of „Kto i co” say, in words' stead: the screen turns it into one sentence. Nothing is guessed from too few. */
import type { AdminCrowd, CrowdPart } from '../../api/contract';

/** The biggest group, or the two that are equally big. `null`: nobody may say anything yet. */
export function first<K extends string>({ people, groups }: CrowdPart<K>): { keys: readonly [K] | readonly [K, K]; share: number } | null {
  const [a, b, c] = groups;
  if (!a?.people || !people) return null;
  const share = a.people / people;
  if (b?.people !== a.people) return { keys: [a.key], share };
  // Three equal ones say nothing about anybody.
  return c?.people === a.people ? null : { keys: [a.key, b.key], share };
}

/** Where most of those who got so far stop: the step, and how many of them go on. A way round (Google skips the e-mail) can only add people, so it never counts as a stop. */
export function stop(steps: AdminCrowd['use']['steps']): { step: AdminCrowd['use']['steps'][number]['step']; on: number } | null {
  let worst: ReturnType<typeof stop> = null;
  for (let i = 0; i + 1 < steps.length; i++) {
    const [here, next] = [steps[i], steps[i + 1]];
    if (!here?.opened || !next?.opened || next.opened >= here.opened) continue;
    const on = next.opened / here.opened;
    if (!worst || on < worst.on) worst = { step: here.step, on };
  }
  return worst;
}
