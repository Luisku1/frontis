import { type ComponentProps, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Uncertain } from './client.ts';

export function Brand() {
  return <strong className="brand">Frontis</strong>;
}

const icons = {
  plus: 'M12 5v14M5 12h14',
  left: 'm15 6-6 6 6 6',
  right: 'm9 6 6 6-6 6',
  close: 'm6 6 12 12M18 6 6 18',
  logout: 'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
  calendar: 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-12 4h1m3 0h1m3 0h1m-9 3h1m3 0h1',
  refresh: 'M20 5v6h-6M4 19v-6h6M20 11a8 8 0 0 0-15-3M4 13a8 8 0 0 0 15 3',
  location: 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0ZM14 10a2 2 0 1 0-4 0 2 2 0 0 0 4 0',
  external: 'M14 4h6v6m0-6L10 14m0-9H4v15h15v-6',
};

export function Icon({ name }: { name: keyof typeof icons }) {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;
}

export function Field({ label, ...props }: ComponentProps<'input'> & {label: string}) {
  const id = useId();
  return <label htmlFor={id}>{label}<input id={id} required {...props} /></label>;
}

export function Select({ label, ...props }: ComponentProps<'select'> & {label: string}) {
  const id = useId();
  return <label htmlFor={id}>{label}<select id={id} required {...props} /></label>;
}

export function ErrorBox({ error }: {error: Error | null}) {
  return error ? <p role="alert" className="error">{error.message}</p> : null;
}

export function Dialog({ title, close, children }: {title: string; close: () => void; children: ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  function mayClose() {
    if (ref.current?.querySelector('[aria-busy="true"]')) return false;
    return !ref.current?.querySelector('[data-uncertain="true"]') ||
      window.confirm('La operación podría haberse registrado. Si sales, comprueba el resultado antes de repetirla.');
  }
  return <dialog aria-labelledby={id} ref={ref} onClose={close}
    onClickCapture={e => {
      const pending = e.currentTarget.querySelector('form[aria-busy="true"],form[data-uncertain="true"]');
      if (pending && e.target instanceof Element && !pending.contains(e.target) && !e.target.closest('header')) {
        e.preventDefault();
        e.stopPropagation();
      }
    }}
    onCancel={e => { if (!mayClose()) e.preventDefault(); }}>
    <header className="spread"><h1 id={id}>{title}</h1>
      <button type="button" className="icon" aria-label="Cerrar ventana"
        onClick={() => { if (mayClose()) ref.current?.close(); }}><Icon name="close" /></button>
    </header>
    {children}
  </dialog>;
}

export type Values = (name: string) => string;
export function Form({ submit, save, children, danger, title }: {
  submit: string; title?: string; danger?: boolean; children?: ReactNode;
  save: (values: Values, key: string) => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const attempted = useRef<(() => Promise<unknown>) | null>(null);
  const unknown = error instanceof Uncertain;
  return <form method="post" aria-label={title ?? submit} aria-busy={busy} data-uncertain={unknown}
    onSubmit={async (event) => {
      event.preventDefault();
      if (busy) return;
      const el = event.currentTarget;
      if (!attempted.current) {
        const values = new FormData(el);
        const key = crypto.randomUUID();
        attempted.current = () => save(name => String(values.get(name) ?? ''), key);
      }
      setBusy(true);
      setError(null);
      try {
        await attempted.current();
        attempted.current = null;
      } catch (cause) {
        if (!(cause instanceof Uncertain)) attempted.current = null;
        setError(cause instanceof Error ? cause : new Error('No se pudo guardar.'));
      } finally {
        setBusy(false);
      }
    }}>
    {children && <fieldset disabled={busy || unknown}>
      <legend className="sr">{title ?? submit}</legend>{children}
    </fieldset>}
    {unknown ? <p role="alert" className="error">No llegó la confirmación. Reintenta esta misma operación de forma segura.</p> :
      <ErrorBox error={error} />}
    <button type="submit" className={danger ? 'danger' : 'primary'} disabled={busy}>
      {busy ? 'Enviando…' : unknown ? 'Reintentar operación' : submit}
    </button>
  </form>;
}
