import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { decimal } from './money.ts';
import { type Workspace, type Court, api, cents, pesos } from './client.ts';
import { Dialog, ErrorBox, Field, Form, Icon, Select } from './ui.tsx';

export function Settings({ space }: { space: Workspace }) {
  const { venue, data, membership, command } = space;
  const [editor, edit] = useState<Court | 'court' | 'venue' | 'org' | null>(null);
  const court = typeof editor === 'object' ? editor : null;
  return <>
    <div className="heading spread">
      <div><small className="eyebrow">{membership.name}</small><h1>Configuración</h1></div>
      <div className="row">
        <button type="button" onClick={() => edit('org')}>Nuevo negocio</button>
        <button type="button" onClick={() => edit('venue')}>Agregar sede</button>
      </div>
    </div>
    {venue ? <section className="panel">
      <div className="spread">
        <div><h2>{venue.name}</h2><small>{venue.zone}</small></div>
        <button type="button" className="primary" onClick={() => edit('court')}><Icon name="plus"/>Agregar cancha</button>
      </div>
      {data.courts.filter(c => c.venueId === venue.id).map(c => <div className="item spread" key={c.id}>
        <div><strong>{c.name}</strong><small>{c.open} – {c.close} · Turnos de {c.step} min</small></div>
        <div><strong>{pesos(c.rate)} / hora</strong><small>Anticipo {pesos(c.deposit)}</small></div>
        <button type="button" onClick={() => edit(c)}>Editar cancha</button>
      </div>)}
    </section> : <p className="empty">Agrega una sede para configurar tus canchas.</p>}

    {editor === 'org' && <Dialog title="Nuevo negocio" close={() => edit(null)}>
      <Form submit="Crear negocio" save={async (get, key) => {
        await command(key, 'organization', {name: get('name'), slug: get('slug')}, 'Negocio creado. Selecciónalo en el menú superior.');
        edit(null);
      }}>
        <Field label="Nombre del negocio" name="name" maxLength={80}/>
        <Field label="Dirección pública (minúsculas, números y guiones)" name="slug" pattern="[a-z0-9\-]+" maxLength={60} />
      </Form>
    </Dialog>}
    {editor === 'venue' && <Dialog title="Agregar sede" close={() => edit(null)}>
      <Form submit="Guardar sede" save={async (get, key) => {
        await command(key, 'venue', {name: get('name'), zone: get('zone')}, 'Sede creada. Selecciónala para agregar canchas.');
        edit(null);
      }}>
        <Field label="Nombre de la sede" name="name" maxLength={80}/>
        <Field label="Zona horaria IANA" name="zone" defaultValue="America/Mexico_City" list="zones"/>
        <datalist id="zones">{Intl.supportedValuesOf('timeZone').map(zone => <option key={zone} value={zone}/>)}</datalist>
      </Form>
    </Dialog>}
    {venue && (editor === 'court' || court) && <Dialog title={court ? 'Editar cancha' : 'Agregar cancha'} close={() => edit(null)}>
      <Form submit="Guardar cancha" save={async (get, key) => {
        await command(key, 'court', {
          venueId: venue.id, id: court?.id, version: court?.version,
          name: get('name'), open: get('open'), close: get('close'), step: Number(get('step')),
          rate: cents(get('rate')), deposit: cents(get('deposit')),
          unit: Number(get('unit')), tolerance: Number(get('tolerance')),
        }, 'Cancha guardada. Las condiciones de reservas anteriores se conservan.');
        edit(null);
      }}>
        <Field label="Nombre de la cancha" name="name" defaultValue={court?.name} maxLength={80}/>
        <div className="pair">
          <Field label="Apertura" name="open" type="time" step={1800} defaultValue={court?.open ?? '08:00'}/>
          <Field label="Cierre" name="close" type="time" step={1800} defaultValue={court?.close ?? '22:00'}/>
        </div>
        <Select label="Intervalo de reserva" name="step" defaultValue={court?.step ?? 30}>
          <option value="30">30 minutos</option><option value="60">60 minutos</option>
        </Select>
        <div className="pair">
          <Field label="Tarifa por hora (MXN)" name="rate" type="number" min="0.01" max="10000" step="0.01"
            inputMode="decimal" defaultValue={court ? decimal(court.rate) : undefined}/>
          <Field label="Anticipo (MXN)" name="deposit" type="number" min="0" step="0.01" inputMode="decimal"
            defaultValue={court ? decimal(court.deposit) : '0.00'}/>
        </div>
        <div className="pair">
          <Select label="Cobro de extensión" name="unit" defaultValue={court?.unit ?? 0}>
            <option value="0">Minutos exactos</option>
            <option value="30">Bloques de 30 min</option><option value="60">Bloques de 60 min</option>
          </Select>
          <Field label="Tolerancia (min)" name="tolerance" type="number" min="0" max="60" defaultValue={court?.tolerance ?? 0}/>
        </div>
      </Form>
    </Dialog>}
  </>;
}

type Member = { id: string; name: string; email: string; venueId: string };
export function Team({ space }: { space: Workspace }) {
  const { membership: {orgId}, venue, data, refresh } = space;
  const team = useQuery({queryKey: ['staff', space.user.id, orgId], queryFn: () => api<Member[]>(`staff?orgId=${encodeURIComponent(orgId)}`)});
  const [link, setLink] = useState('');
  const [target, setTarget] = useState<Member | null>(null);
  return <>
    <h1 className="heading">Equipo</h1>
    <div className="columns">
      <section className="panel">
        <h2>Gestores</h2>
        <ErrorBox error={team.error}/>
        {team.data?.length === 0 && <p>No hay gestores asignados.</p>}
        {team.data?.map(m => <div className="spread item" key={`${m.id}-${m.venueId}`}>
          <div><strong>{m.name}</strong><small>{m.email} · {data.venues.find(v => v.id === m.venueId)?.name}</small></div>
          <button type="button" onClick={() => setTarget(m)}>Revocar acceso</button>
        </div>)}
      </section>
      <section className="panel">
        <h2>Invitar gestor</h2>
        {venue ? <Form submit="Generar invitación" save={async get => {
          const result = await api<{token: string}>('invite', { orgId, email: get('email').trim(), venueId: get('venueId') });
          setLink(`${location.origin}/invitar#${result.token}`);
        }}>
          <Field label="Correo del gestor" name="email" type="email" autoComplete="off" />
          <Select label="Sede de acceso" name="venueId" defaultValue={venue.id}>
            {data.venues.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
          </Select>
        </Form> : <p>Primero agrega una sede.</p>}
      </section>
    </div>
    {link && <Dialog title="Invitación creada" close={() => setLink('')}>
      <p>Entrega este enlace de forma privada a la persona invitada. No se envió un correo.</p>
      <Field label="Enlace de acceso" name="invite" value={link} readOnly onFocus={e => e.target.select()}/>
    </Dialog>}
    {target && <Dialog title="Revocar acceso" close={() => setTarget(null)}>
      <p>{target.name} perderá el acceso al negocio en todas sus sedes.</p>
      <Form danger submit="Confirmar revocación" save={async () => {
        await api('revoke', { orgId, userId: target.id });
        setTarget(null);
        await refresh('Acceso revocado.');
      }}/>
    </Dialog>}
  </>;
}
