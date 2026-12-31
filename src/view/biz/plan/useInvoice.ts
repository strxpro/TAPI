import { useRef, useState } from 'react';
import { data, useProblem, useQuery, useSession } from '../../api';
import type { Id, InvoiceData } from '../../api/contract';
import { useT } from '../../i18n/core';
import { copy } from './copy';
import { goodNip } from './price';

export type InvoiceKey = keyof InvoiceData;
const KEYS = ['company', 'nip', 'address', 'email'] as const;

/** The four fields of an invoice, filled in from what was given before: here, with the last request, or when the venue was sent. */
export function useInvoice(venueId: Id, error: unknown, busy: boolean, onTouch?: () => void) {
  const t = useT(copy);
  const kept = useQuery('biz.invoices.data', { venueId }, { enabled: venueId !== '' });
  const me = useSession()?.me;
  const last = kept.data?.invoice;
  const [typed, setTyped] = useState<Partial<InvoiceData>>({});
  const [wrong, setWrong] = useState<Partial<Record<InvoiceKey, string>>>({});
  const box = useRef<HTMLFormElement>(null);
  const problem = useProblem(error, data.serverNow());
  const invoice: InvoiceData = {
    company: typed.company ?? last?.company ?? '', nip: typed.nip ?? last?.nip ?? kept.data?.nip ?? '', address: typed.address ?? last?.address ?? '', email: typed.email ?? last?.email ?? me?.email ?? '',
  };
  return {
    box,
    invoice,
    problem,
    loading: kept.status === 'loading',
    kept: Boolean(last),
    /** The data as they go to the server, or `null` after showing what is missing. */
    check(): InvoiceData | null {
      const found: Partial<Record<InvoiceKey, string>> = {};
      for (const key of KEYS) if (!invoice[key].trim()) found[key] = t('need');
      if (!found.nip && !goodNip(invoice.nip)) found.nip = t('nipWrong');
      if (!found.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(invoice.email.trim())) found.email = t('mailWrong');
      setWrong(found);
      const first = KEYS.find((key) => found[key]);
      if (!first) return invoice;
      box.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
      return null;
    },
    field: (name: InvoiceKey) => ({
      name,
      value: invoice[name],
      error: wrong[name] ?? problem?.fields[`invoice.${name}`],
      disabled: busy,
      onChange(value: string) {
        setTyped((now) => ({ ...now, [name]: value }));
        if (wrong[name]) setWrong((now) => ({ ...now, [name]: undefined }));
        onTouch?.();
      },
    }),
  };
}
export type Invoice = ReturnType<typeof useInvoice>;
