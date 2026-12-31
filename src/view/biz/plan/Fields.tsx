import { TEXT } from '../../config/business';
import { useT } from '../../i18n/core';
import { Field } from '../../kit';
import { copy } from './copy';
import type { Invoice } from './useInvoice';

export function InvoiceFields({ field }: Pick<Invoice, 'field'>) {
  const t = useT(copy);
  return (
    <div className="bp-fields">
      <Field label={t('company')} autoComplete="organization" maxLength={TEXT.address} {...field('company')} />
      <Field label={t('nip')} inputMode="numeric" autoComplete="off" maxLength={16} {...field('nip')} />
      <Field label={t('address')} autoComplete="street-address" maxLength={TEXT.address} {...field('address')} />
      <Field label={t('email')} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" maxLength={200} {...field('email')} />
    </div>
  );
}
