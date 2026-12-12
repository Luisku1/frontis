import { type ComponentProps, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Uncertain } from './client.ts';
import { useAgendaInteraction } from './agenda-sync.ts';

export function Brand() {
  return <strong className="brand">Frontis</strong>;
}

export function CourtLines() {
  return <svg className="court-lines" aria-hidden="true" viewBox="0 0 460 68" fill="none">
    <g stroke="currentColor" strokeWidth="1.5" opacity=".19" transform="rotate(-25 230 34)">
      <path d="M98-160v388M125-160v388M335-160v388M362-160v388M125-78h210M125 146h210M230-78v224"/>
      <path d="M92 34h276" strokeWidth="3"/>
    </g>
    <path d="M86 72Q150-34 274 35" stroke="currentColor" opacity=".45" strokeDasharray="3 6" strokeLinecap="round"/>
    <circle cx="284" cy="41" r="6" fill="var(--lime)"/>
  </svg>;
}

const icons = {
  plus: 'M12 5v14M5 12h14',
  more: 'M5 12a.8.8 0 1 1-1.6 0 .8.8 0 1 1 1.6 0m7.8 0a.8.8 0 1 1-1.6 0 .8.8 0 1 1 1.6 0m7.8 0a.8.8 0 1 1-1.6 0 .8.8 0 1 1 1.6 0',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v5m0-9v.5',
  edit: 'M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20H4zm10-10 4 4',
  receipt: 'M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21zM9 8h6m-6 4h6',
  check: 'M4 12l5 5L20 6',
  play: 'M6 4v16l13-8z',
  left: 'm15 6-6 6 6 6',
  right: 'm9 6 6 6-6 6',
  down: 'm6 9 6 6 6-6',
  close: 'm6 6 12 12M18 6 6 18',
  logout: 'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
  calendar: 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-12 4h1m3 0h1m3 0h1m-9 3h1m3 0h1',
  refresh: 'M20 5v6h-6M4 19v-6h6M20 11a8 8 0 0 0-15-3M4 13a8 8 0 0 0 15 3',
  location: 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0ZM14 10a2 2 0 1 0-4 0 2 2 0 0 0 4 0',
  external: 'M14 4h6v6m0-6L10 14m0-9H4v15h15v-6',
  system: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 3v18m3-17v16m3-14v12',
  light: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5',
  dark: 'M20.8 13.4A9 9 0 0 1 10.6 3.2a9 9 0 1 0 10.2 10.2Z',
  court: 'M2 5h20v14H2zM2 8h20M2 16h20M12 3v18M6 8v8m12-8v8M6 12h12',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
  block: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM5.7 5.7l12.6 12.6',
  inbox: 'M3 13l3-9h12l3 9v6H3zM3 13h5l2 3h4l2-3h5',
  repeat: 'M3 11V9a3 3 0 0 1 3-3h14m-3-3 3 3-3 3m4 4v2a3 3 0 0 1-3 3H4m3-3-3 3 3 3',
  refund: 'M8 4 3 9l5 5M3 9h12a6 6 0 0 1 0 12h-4',
  review: 'M3 4h18v15H3zM3 9h18m-11 5 2 2 4-4',
  settings: 'M4 6h6m4 0h6M4 12h1m4 0h11M4 18h10m4 0h2M10 4h4v4h-4zM5 10h4v4H5zM14 16h4v4h-4z',
  team: 'M12 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1m2-16a4 4 0 0 1 0 8m1 2a5 5 0 0 1 5 5v1',
};

export function Icon({ name }: { name: keyof typeof icons }) {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;
}

const themeKey = 'frontis:theme';
const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');

type Theme = 'system' | 'light' | 'dark';

function themeChoice(value?: string | null): Theme {
  return value === 'light' || value === 'dark' ? value : 'system';
}

export function ThemePicker() {
  const [theme, setTheme] = useState<Theme>(() => themeChoice(themeMeta?.content));

  useEffect(() => {
    if (themeMeta) themeMeta.content = theme === 'system' ? 'light dark' : theme;
  }, [theme]);

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === themeKey || event.key === null) setTheme(themeChoice(event.newValue));
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  return <label className="theme-picker" title="Tema de la interfaz">
    <Icon name={theme}/>
    <select aria-label="Tema" value={theme} onChange={event => {
      const choice = themeChoice(event.target.value);
      setTheme(choice);
      try {
        if (choice === 'system') localStorage.removeItem(themeKey);
        else localStorage.setItem(themeKey, choice);
      } catch {
        // El tema sigue activo en esta página aunque el navegador impida guardarlo.
      }
    }}>
      <option value="system">Sistema</option>
      <option value="light">Claro</option>
      <option value="dark">Oscuro</option>
    </select>
  </label>;
}

// Al editar por segmentos, el control nativo emite fechas intermedias válidas.
export function DateFilter({value, commit, ...props}: {
  value: string; commit: (day: string) => void; min?: string; max?: string; id?: string; 'aria-label'?: string;
}) {
  const [editing, setEditing] = useState(false);
  useAgendaInteraction(editing);
  return <input key={value} type="date" name="date" defaultValue={value} enterKeyHint="done" {...props}
    onFocus={() => setEditing(true)}
    onBlur={({currentTarget: input}) => {
      setEditing(false);
      if (!input.value || !input.validity.valid) input.value = value;
      else if (input.value !== value) commit(input.value);
    }}
    onKeyDown={event => {
      if (event.key === 'Escape') event.currentTarget.value = value;
      if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
      event.preventDefault();
      event.currentTarget.blur();
    }}/>;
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
  useAgendaInteraction(true);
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
