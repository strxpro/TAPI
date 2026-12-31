import { useT } from '../../i18n/core';
import { SheetHead } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { CodeField } from './CodeField';
import { copy } from './copy';
import { SCAN_HUE } from './Stage';

export default function TypeCode({ close }: SheetProps<'type-code'>) {
  const t = useT(copy);
  return (
    <div className="sk-type" {...barwa(SCAN_HUE)}>
      <SheetHead title={t('codeTitle')} sub={t('codeWhere')} />
      <CodeField button autoFocus onFound={(code) => close({ code })} />
    </div>
  );
}
