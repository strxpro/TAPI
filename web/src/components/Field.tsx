import type { ReactNode } from 'react';
import f from '@/styles/form.module.css';

interface Wiring {
  id: string;
  name: string;
  className: string | undefined;
  'aria-invalid': true | undefined;
  'aria-describedby': string | undefined;
}
interface Props {
  name: string;
  label: string;
  error?: string;
  help?: string;
  children: (wiring: Wiring) => ReactNode;
}

/** Label, control, help and error tied together for screen readers. */
export function Field({ name, label, error, help, children }: Props) {
  const id = `pole-${name}`;
  const described = [help && `${id}-opis`, error && `${id}-blad`].filter(Boolean).join(' ');
  return (
    <div className={f.field}>
      <label htmlFor={id}>{label}</label>
      {children({ id, name, className: f.input, 'aria-invalid': error ? true : undefined, 'aria-describedby': described || undefined })}
      {help && <p id={`${id}-opis`} className={f.help}>{help}</p>}
      {error && <p id={`${id}-blad`} className={f.error}>{error}</p>}
    </div>
  );
}

export function Check({ name, label, error, checked }: { name: string; label: string; error?: string; checked?: boolean }) {
  const id = `pole-${name}`;
  return (
    <div className={f.check}>
      <input id={id} name={name} type="checkbox" defaultChecked={checked} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-blad` : undefined} />
      <label htmlFor={id}>{label}</label>
      {error && <p id={`${id}-blad`} className={f.error}>{error}</p>}
    </div>
  );
}
