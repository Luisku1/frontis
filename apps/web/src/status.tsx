import { useEffect, useState } from 'react';
import { Brand, Icon, ThemePicker } from './ui.tsx';

async function check(path: string, expected: string) {
  try {
    const response = await fetch(path, { signal: AbortSignal.timeout(5000) });
    const { status } = await response.json();
    if (response.status === 200 && status === expected) return 'Disponible';
    if (response.status === 503 && status === 'unavailable') return 'No disponible';
  } catch {
    // Falló el transporte. No se puede inferir el estado del servicio.
  }
  return 'Sin respuesta';
}
export function Status() {
  const [result, setResult] = useState<string[]>([]);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    if (!busy) return;
    Promise.all([check('/health', 'ok'), check('/ready', 'ready')]).then((values) => {
      setResult(values);
      setBusy(false);
    });
  }, [busy]);

  return (
    <main className="status">
      <header><Brand/><span>Conectividad</span></header>
      <h1>Estado de los servicios</h1>
      <dl aria-live="polite" aria-atomic="true">
        {['API', 'PostgreSQL'].map((label, index) => (
          <div key={label}>
            <dt>{label}<code>{index === 0 ? '/health' : '/ready'}</code></dt>
            <dd data-ok={result[index] === 'Disponible'}>{result[index] ?? '—'}</dd>
          </div>
        ))}
      </dl>
      <div className="spread">
        <button type="button" className="primary" aria-disabled={busy} onClick={() => !busy && setBusy(true)}>
          <Icon name="refresh"/>
          {busy ? 'Comprobando…' : 'Volver a comprobar'}
        </button>
        <ThemePicker/>
      </div>
    </main>
  );
}
