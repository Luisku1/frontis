import { type RefObject, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { type Court, minutes, pesos, time } from './client.ts';
import { Icon } from './ui.tsx';

const compact = window.matchMedia('(max-width: 48rem)');
function subscribe(change: () => void) {
  compact.addEventListener('change',change);
  return () => compact.removeEventListener('change',change);
}

export function useCompactAgenda() {
  return useSyncExternalStore(subscribe, () => compact.matches);
}

type Grid = RefObject<HTMLElement | null>;

function jump(grid: Grid, minute: number) {
  const root = grid.current;
  if (!root) return;
  const rows = [...root.querySelectorAll<HTMLElement>('tr[data-minute]')];
  const row = rows.findLast(r => Number(r.dataset.minute) <= minute) ?? rows[0];
  const header = root.querySelector('thead');
  if (!row || !header) return;
  root.scrollTop += row.getBoundingClientRect().top - root.getBoundingClientRect().top -
    root.clientTop - header.getBoundingClientRect().height;
}

export function TimeNavigation({grid, rows, current, next}: {
  grid: Grid; rows: number[]; current?: number; next?: string;
}) {
  const [target, setTarget] = useState<number>();
  function go(minute: number) {
    jump(grid,minute);
    setTarget(minute);
  }
  return <fieldset className="time-navigation">
    <legend className="sr">Navegar por hora</legend>
    <label className="time-jump"><Icon name="clock"/>
      <select aria-label="Ir a hora" value="" onChange={e => go(Number(e.target.value))}>
        <option value="" disabled>Hora</option>
        {rows.map(t => <option key={t} value={t}>{time(t)}</option>)}
      </select>
    </label>
    {current !== undefined && <button type="button" onClick={() => go(current)}>Ahora</button>}
    {next && <button type="button" onClick={() => go(minutes(next))}>Primer libre <strong>{next}</strong></button>}
    <span className="sr" role="status">{target !== undefined && `Mostrando las ${time(target)}`}</span>
  </fieldset>;
}

export function CourtNavigation({grid, courts, court, select}: {
  grid: Grid; courts: Court[]; court: Court; select: (id: string) => void;
}) {
  const index = courts.findIndex(c => c.id === court.id);
  const anchor = useRef<{id:string; minute:number} | null>(null);

  function change(id: string) {
    const root = grid.current;
    if (root && root.scrollTop > 0) {
      const top = root.querySelector('thead th')?.getBoundingClientRect().bottom ?? 0;
      const row = [...root.querySelectorAll<HTMLElement>('tr[data-minute]')].find(r => r.getBoundingClientRect().bottom > top + 1);
      if (row) anchor.current = {id,minute:Number(row.dataset.minute)};
    }
    select(id);
  }
  // Las canchas pueden abrir a distintas horas y usar bloques de 30 o 60 minutos.
  useLayoutEffect(() => {
    if (anchor.current?.id === court.id) jump(grid,anchor.current.minute);
    anchor.current = null;
  },[grid,court.id]);
  const multiple = courts.length > 1;
  const step = (delta: number) => {
    const next = courts[(index + delta + courts.length) % courts.length];
    if (next) change(next.id);
  };
  return <div className="court-navigation">
    {multiple && <button type="button" className="icon" aria-label="Cancha anterior" onClick={() => step(-1)}><Icon name="left"/></button>}
    <div className="court-choice">
      <div aria-hidden={multiple}><strong>{court.name}</strong>{multiple && <Icon name="down"/>}</div>
      <small>{multiple && `${index + 1} de ${courts.length} · `}{pesos(court.rate)} / h</small>
      {multiple && <select aria-label="Filtrar cancha" value={court.id} onChange={e => change(e.target.value)}>
        {courts.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>}
    </div>
    {multiple && <button type="button" className="icon" aria-label="Cancha siguiente" onClick={() => step(1)}><Icon name="right"/></button>}
  </div>;
}
