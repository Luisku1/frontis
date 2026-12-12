import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { type User, api, cache, Disconnected, uncertainOnReload } from './client.ts';
import { Desk } from './desk.tsx';
import { Public, Tracking } from './public.tsx';
import { Status } from './status.tsx';
import { Brand, ErrorBox, Field, Form, ThemePicker } from './ui.tsx';
import './style.css';

const path = location.pathname;
const invite = path === '/invitar' ? location.hash.slice(1) : '';
if (invite) history.replaceState(null, '', path);
if (path === '/seguimiento' || path === '/invitar') window.addEventListener('hashchange', () => location.reload());

function Login({ invitation = '' }) {
  const [accepted, setAccepted] = useState(false);
  const enrolling = !!invitation && !accepted;
  const [show, setShow] = useState(false);
  return <main className="entrance">
    <div className="court-art"><Brand />
      <svg aria-hidden="true" viewBox="0 0 460 500" width="460" height="500" fill="none">
        <g stroke="#b4e0b5" strokeWidth="2.2" transform="rotate(-28,190,250)">
          <path fill="#10604e" stroke="none" d="M32 0h390v640H32z"/>
          <path fill="#147158" stroke="none" d="M82 36h290v454H82z"/>
          <path d="M32 0v640h390V0ZM82 0v640M372 0v640M82 36h290M82 490h290M227 36v454" />
          <path d="M24 263h406" strokeWidth="6" />
        </g>
        <path d="M40 104Q223 44 307 306" stroke="#e5fb6e" strokeDasharray="5 9" strokeWidth="2" opacity=".75"/>
        <circle cx="316" cy="340" r="25" fill="#0a4036" opacity=".6"/>
        <circle cx="316" cy="323" r="25" fill="#e5fb6e"/>
        <path d="M298 306q31 7 40 27M291 320q16 6 23 27" stroke="#fff" strokeWidth="2"/>
      </svg>
    </div>
    <ThemePicker/>
    <section className="entry-panel">
      <small className="eyebrow">Acceso de personal</small>
      <h1>{enrolling ? 'Activa tu invitación' : 'Iniciar sesión'}</h1>
      {accepted && <p role="status">Invitación aceptada. Inicia sesión con tu correo.</p>}
      {enrolling && <p>Usa el correo invitado al iniciar sesión. Si ya tienes una cuenta, escribe tu contraseña actual.</p>}
      <Form key={String(enrolling)} submit={enrolling ? 'Aceptar invitación' : 'Entrar'} save={async get => {
        const password = get('password');
        if (enrolling) {
          await api('accept', { token: invitation, name: get('name').trim(), password });
          setAccepted(true);
        } else {
          await api('login', { email: get('email').trim(), password });
          location.replace('/');
        }
      }}>
        {enrolling ? <Field label="Nombre" name="name" maxLength={80} autoComplete="name" /> :
          <Field label="Correo electrónico" type="email" name="email" autoComplete="username"
            autoCapitalize="none" spellCheck={false} />}
        <Field label="Contraseña" name="password" type={show ? 'text' : 'password'}
          autoComplete={enrolling ? 'new-password' : 'current-password'} />
        <button type="button" className="link" aria-pressed={show} onClick={() => setShow(!show)}>
          {show ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        </button>
      </Form>
    </section>
  </main>;
}

function Staff() {
  const session = useQuery({ queryKey: ['me'], queryFn: () => api<User | null>('me') });
  if (session.isPending) return <main className="shell"><p role="status">Comprobando sesión…</p></main>;
  if (session.error && (!session.data || !(session.error instanceof Disconnected))) return <main className="shell"><ErrorBox error={session.error}/>
    <button type="button" onClick={() => session.refetch()}>Reintentar</button></main>;
  const user = session.data;
  return user ? <><ErrorBox error={session.error}/><Desk key={user.id} user={user} /></> : <Login />;
}

function Recovery() {
  const [needed, show] = useState(() => uncertainOnReload());
  if (!needed) return null;
  return <div role="alert" className="shell spread notice">
    <p>Una operación quedó sin comprobar. Revisa el estado actualizado o consulta con recepción antes de repetirla.</p>
    <button type="button" onClick={() => {uncertainOnReload(false); show(false);}}>Entendido</button>
  </div>;
}

const root = document.getElementById('root');
if (root) createRoot(root).render(
  <QueryClientProvider client={cache}>
    {path !== '/estado' && <Recovery/>}
    {path === '/estado' ? <Status/> :
      path.startsWith('/b/') ? <Public slug={path.slice(3)}/> :
      path === '/seguimiento' ? <Tracking token={location.hash.slice(1)} /> :
      invite ? <Login invitation={invite}/> : <Staff/>}
  </QueryClientProvider>,
);
