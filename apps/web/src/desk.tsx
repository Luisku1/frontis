import { useQuery } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useState } from 'react';
import { AgendaInteractions, refreshMs } from './agenda-sync.ts';
import { Settings, Team } from './settings.tsx';
import { Calendar } from './calendar.tsx';
import { Requests } from './requests.tsx';
import { Refunds, Reviews } from './account.tsx';
import { SeriesList } from './series.tsx';
import { type User, type Workspace, type Agenda, type Membership, cache, api, dateIn, Disconnected } from './client.ts';
import { Brand, CourtLines, ErrorBox, Icon, ThemePicker } from './ui.tsx';

const navigation = [
  ['Agenda', 'calendar'], ['Solicitudes', 'inbox'], ['Horarios fijos', 'repeat'],
] as const;
const management = [
  ['Devoluciones', 'refund'], ['Conciliación', 'review'], ['Configuración', 'settings'], ['Equipo', 'team'],
] as const;

export function Desk({ user }: {user: User}) {
  const [org, setOrg] = useState('');
  const membership = user.memberships.find(m => m.orgId === org) ?? user.memberships[0];
  const [error, setError] = useState<Error | null>(null);
  async function leave() {
    try {
      await api('logout', {});
      cache.clear();
      location.replace('/');
    } catch {
      setError(new Error('No se pudo comprobar el cierre de sesión. Inténtalo de nuevo.'));
    }
  }
  return <>
    <header className="topbar"><div className="shell spread">
      <div className="row business"><Brand />
        {membership && <select aria-label="Negocio" value={membership.orgId} onChange={e => setOrg(e.target.value)}>
          {user.memberships.map(org => <option key={org.orgId} value={org.orgId}>{org.name}</option>)}
        </select>}
      </div>
      <CourtLines/>
      <div className="row top-actions">
        {membership && <a className="public-link" aria-label="Página pública" title="Página pública" target="_blank" rel="noreferrer"
          href={`/b/${encodeURIComponent(membership.slug)}`}><span>Página pública</span><Icon name="external" /></a>}
        <ThemePicker/>
        <div className="person">{user.name}<small>{membership?.role === 'owner' ? 'Propietario' : 'Gestor'}</small></div>
        <button type="button" className="icon" aria-label="Cerrar sesión" title="Cerrar sesión" onClick={leave}>
          <Icon name="logout"/>
        </button>
      </div>
    </div></header>
    <main className="shell">
      <ErrorBox error={error}/>
      {membership ? <Office key={JSON.stringify(scopeOf(membership))} user={user} membership={membership}/> :
        <p className="empty">No tienes sedes asignadas. Solicita una invitación al propietario.</p>}
    </main>
  </>;
}

// Agregar sedes no cambia el alcance del propietario. Reasignar un gestor sí lo cambia.
function scopeOf(membership: Membership) {
  return [membership.orgId, membership.role, ...(membership.role === 'manager' ? membership.venueIds : [])];
}

function Office({ user, membership }: {user: User; membership: Membership}) {
  const { orgId, role } = membership;
  const [view, setView] = useState('Agenda');
  const [expanded, setExpanded] = useState(false);
  const [day, setDay] = useState(() => dateIn('America/Mexico_City'));
  const [venueId, setVenue] = useState('');
  const [courtId, setCourt] = useState('');
  const [notice, setNotice] = useState('');
  const [interactions, countInteraction] = useState(0);
  const watching = view === 'Agenda' || view === 'Solicitudes';
  const paused = watching && interactions > 0;
  const { data, error, isFetching, isPaused, dataUpdatedAt, refetch } = useQuery({
    queryKey: ['agenda', user.id, ...scopeOf(membership), day],
    queryFn: () => api<Agenda>(`agenda?${new URLSearchParams({ orgId, date: day })}`),
    refetchInterval: watching && !paused ? refreshMs : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: paused ? false : 'always',
    refetchOnReconnect: !paused,
  });
  // Descartar también una lectura ya en curso. Las escrituras y /me son independientes.
  useLayoutEffect(() => {
    if (paused) void cache.cancelQueries({queryKey:['agenda']});
  },[paused]);
  useEffect(() => {
    if (watching && !paused && dataUpdatedAt && !error && Date.now() - dataUpdatedAt >= refreshMs) {
      void refetch({cancelRefetch:false});
    }
  },[watching, paused, dataUpdatedAt, error, refetch]);
  const venue = data?.venues.find(v => v.id === venueId) ?? data?.venues[0];
  const currentId = venue?.id;
  useEffect(() => {
    if (currentId && !venueId) setVenue(currentId);
  },[currentId,venueId]);
  const unavailable = isPaused || error instanceof Disconnected;
  const lastCheck = dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString('es-MX',
    {hour:'2-digit', minute:'2-digit', hourCycle:'h23', timeZone:venue?.zone}) : '';
  function navigate(tab: string) {
    setView(tab);
    setNotice('');
    setExpanded(false);
  }
  function tabButton([tab, icon]: typeof navigation[number] | typeof management[number]) {
    return <button key={tab} type="button" aria-current={view === tab ? 'page' : undefined}
      onClick={() => navigate(tab)}><Icon name={icon}/>{tab}</button>;
  }
  async function refresh(message: string) {
    setNotice(message);
    await cache.invalidateQueries();
  }
  const space: Workspace | undefined = data && {
    user, membership, venue, day, data, refresh,
    async command(key, action, values, message) {
      const result = await api<{id:string}>('command', { ...values, orgId, action }, key);
      if (action === 'venue') {
        setVenue(result.id);
        setCourt('');
        if ('zone' in values && typeof values.zone === 'string') setDay(dateIn(values.zone));
      }
      await refresh(message);
      return result;
    },
  };
  return <>
    <div className="spread navigation">
      <nav aria-label="Recepción">
        {navigation.map(tabButton)}
        {role === 'owner' && <>
          <button type="button" className="more" aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}>Más<Icon name="down"/></button>
          <div className="management">{management.map(tabButton)}</div>
        </>}
      </nav>
      <div className="row">
        {data && data.venues.length > 0 && <div className="row venue"><Icon name="location" />
          <select aria-label="Sede" value={venue?.id ?? ''} onChange={e => {
            const selected = data.venues.find(item => item.id === e.target.value);
            if (selected) {
              setVenue(selected.id);
              setCourt('');
              setDay(dateIn(selected.zone));
              setNotice('');
            }
          }}>
            {data.venues.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </div>}
        {watching && data && <div className="sync" data-offline={unavailable} data-paused={paused}
          title={`Última actualización a las ${lastCheck}. Consulta automática cada ${refreshMs / 1000} segundos.`}>
          <span role="status">{unavailable ? 'Sin actualizar' : paused ? 'En pausa' : 'Auto'}</span>
          {!unavailable && !paused && <time dateTime={new Date(dataUpdatedAt).toISOString()}>{lastCheck}</time>}
        </div>}
        <button type="button" className="icon" aria-label="Actualizar" title="Actualizar" disabled={isFetching}
          onClick={() => { setNotice(''); refetch(); }}><Icon name="refresh"/></button>
      </div>
    </div>
    {notice && <div className="notice spread" role="status">{notice}
      <button type="button" className="icon" aria-label="Descartar aviso" onClick={() => setNotice('')}><Icon name="close"/></button>
    </div>}
    <ErrorBox error={error}/>
    {isPaused && !error && <p className="error" role="status">Sin conexión. La agenda se actualizará al reconectar.</p>}
    {error && !space && <button type="button" onClick={() => setDay(dateIn(venue?.zone ?? 'America/Mexico_City'))}>Hoy</button>}
    {!space && isFetching && <p role="status">Consultando agenda…</p>}
    {space && (!error || error instanceof Disconnected) && <div key={venue?.id}>
      <AgendaInteractions.Provider value={countInteraction}>
        {view === 'Agenda' && <Calendar space={space} changeDay={setDay} filter={courtId} setFilter={setCourt}/>}
        {view === 'Solicitudes' && <Requests space={space}/>}
      </AgendaInteractions.Provider>
      {view === 'Horarios fijos' && <SeriesList space={space} goToAgenda={() => navigate('Agenda')}/>}
      {view === 'Devoluciones' && <Refunds space={space}/>}
      {view === 'Conciliación' && <Reviews space={space}/>}
      {view === 'Configuración' && <Settings space={space}/>}
      {view === 'Equipo' && <Team space={space}/>}
    </div>}
  </>;
}
