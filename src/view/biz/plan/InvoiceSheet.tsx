/** The data for an invoice, kept once: the plan, the stand and stickers take them from here. */
import { useMutation } from '../../api';
import { useT } from '../../i18n/core';
import { Button, feel, say, SheetHead, TextButton, Wait } from '../../kit';
import { useVenueId } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { InvoiceFields } from './Fields';
import { useInvoice } from './useInvoice';
import './plan.css';

export default function InvoiceSheet({ close }: SheetProps<'invoice-data'>) {
  const t = useT(copy);
  const venueId = useVenueId() ?? '';
  const save = useMutation('biz.invoices.saveData');
  const form = useInvoice(venueId, save.error, save.busy, save.reset);
  const send = async (forget = false) => {
    if (save.busy) return;
    const invoice = forget ? null : form.check();
    if (!invoice && !forget) return;
    const done = await save.run({ venueId, invoice });
    if (!done.ok) return;
    feel(forget ? 'cofnij' : 'zgoda');
    say(t(forget ? 'dataGone' : 'dataKept'), forget ? {} : { tone: 'yes' });
    close();
  };
  return (
    <form ref={form.box} noValidate className="bp-form" onSubmit={(event) => { event.preventDefault(); void send(); }}>
      <SheetHead title={t('data')} sub={t('dataSub')} />
      {form.loading ? <Wait blocks={[1, 1]} /> : <InvoiceFields field={form.field} />}
      {form.problem && !Object.keys(form.problem.fields).length ? <p className="b-wrong" role="alert">{form.problem.title}. {form.problem.body}</p> : null}
      <Button busy={save.busy} disabled={form.loading} onPress={() => void send()}>{t('keep')}</Button>
      {form.kept ? <TextButton disabled={save.busy} onPress={() => void send(true)}>{t('forget')}</TextButton> : null}
      <button type="submit" hidden />
    </form>
  );
}
