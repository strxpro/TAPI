/** The first look, before there is anything here: one sentence, a table that waits for two, one button. */
import type { ReactNode } from 'react';
import { Okno, Wycinek } from '../../kit';
import { THINGS, type SampleId } from '../../kit/samples';

const TABLES = {
  garden: { photo: 'ogrod-1', left: THINGS.kawa, right: THINGS.tort },
  evening: { photo: 'ogrod-2', left: THINGS.burger, right: THINGS.lody },
} as const satisfies Record<string, { photo: SampleId; left: object; right: object }>;

export function Start({ text, table = 'garden', children }: { text: string; table?: keyof typeof TABLES; children?: ReactNode }) {
  const { photo, left, right } = TABLES[table];
  return (
    <section className="zn-start">
      <h2>{text}</h2>
      <div className="zn-table" aria-hidden="true">
        <Okno photo={photo} cut={null} calmAt="none" />
        <Wycinek cut={left} size={132} turn={-5} />
        <Wycinek cut={right} size={128} turn={6} />
      </div>
      {children}
    </section>
  );
}
