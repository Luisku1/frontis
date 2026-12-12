import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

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

function Status() {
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
    <main>
      <header><strong>Frontis</strong><span>Local · H0</span></header>
      <h1>Estado de los servicios</h1>
      <dl aria-live="polite" aria-atomic="true">
        {['API', 'PostgreSQL'].map((label, index) => (
          <div key={label}>
            <dt>{label}<code>{index === 0 ? '/health' : '/ready'}</code></dt>
            <dd data-ok={result[index] === 'Disponible'}>{result[index] ?? '—'}</dd>
          </div>
        ))}
      </dl>
      <button type="button" aria-disabled={busy} onClick={() => !busy && setBusy(true)}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M20 5v6h-6M4 19v-6h6M20 11a8 8 0 0 0-15-3M4 13a8 8 0 0 0 15 3" />
        </svg>
        {busy ? 'Comprobando…' : 'Volver a comprobar'}
      </button>
    </main>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<Status />);
