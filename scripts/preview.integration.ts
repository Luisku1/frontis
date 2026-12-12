import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import Fastify from 'fastify';
import { chromium, type Page } from 'playwright-core';
import { preview } from 'vite';
import { fixture } from '../apps/api/test/fixture.ts';
import { command } from '../apps/api/src/application/operations.ts';
import { requestSlot } from '../apps/api/src/application/requests.ts';
import { register } from '../apps/api/src/http/api.ts';
import { createIdentity } from '../apps/api/src/identity/index.ts';

// Ejecutar tras npm run build. fixture(t) usa testPool y verifica frontis_test.
// Ninguna URL de la app local ni credenciales de personal son parámetros de esta prueba.
const appointment = 'Grupo Alba';
const guest = 'Grupo Faro';
const contact = '0000000000';

async function capture(page: Page, name: string) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: `test-results/${name}.png`,
    mask: [page.locator('input[readonly], input[name="password"], a[href*="#"]')] });
}

test('consulta aislada del build · agenda, cuenta, calculadora y seguimiento privado', async t => {
  const {pool,orgId,slug,booking,terms} = await fixture(t);
  const api = Fastify();
  const secret = randomBytes(32).toString('hex');
  let ready = false;
  const web = await preview({
    root: 'apps/web', configFile: false, envDir: false,
    preview: { host:'127.0.0.1', port:0, cors:false },
    plugins: [{
      name:'frontis-test',
      configurePreviewServer(server) {
        server.middlewares.use((req,res,next) => {
          if (!req.url?.startsWith('/api/')) return next();
          // El seguimiento consulta por POST para no enviar el token en la URL.
          const key = `${req.method} ${req.url.split('?')[0]}`;
          if (!ready || !['POST /api/login','GET /api/me','GET /api/agenda','POST /api/track'].includes(key)) {
            res.statusCode = 403;
            res.end();
            return;
          }
          api.routing(req,res);
        });
      },
    }],
  });
  t.after(async () => { await web.close(); await api.close(); });
  const address = web.httpServer.address();
  assert.ok(address && typeof address !== 'string' && address.address === '127.0.0.1');
  const origin = `http://127.0.0.1:${address.port}`;
  register(api,pool,secret,origin);
  await api.ready();

  // Preparación por servicios sobre la organización de prueba aislada, antes de abrir la UI.
  const email = `${randomUUID()}@example.test`;
  const password = randomUUID();
  const user = await createIdentity(pool,secret,origin).provision(email,password,'Recepción');
  await pool.query("INSERT INTO memberships(org_id,user_id,role) VALUES ($1,$2,'owner')",[orgId,user]);
  const date = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE',{timeZone:'America/Mexico_City'});
  const {id} = await command(pool,user,randomUUID(),{
    ...booking,orgId,date,name:appointment,advance:10000,method:'cash',
  });
  await command(pool,user,randomUUID(),{orgId,id,version:1,action:'extend',minutes:10});
  const holiday = new Date(Date.parse(date)+7*86400000).toISOString().slice(0,10);
  const second = await command(pool,user,randomUUID(),{orgId,...terms,name:'Frontón 2'});
  const third = await command(pool,user,randomUUID(),{orgId,...terms,name:'Squash',rate:25000});
  await command(pool,user,randomUUID(),{...booking,courtId:second.id,orgId,date,action:'series',start:'11:00',
    name:'Grupo semanal',omit:[holiday]});
  await command(pool,user,randomUUID(),{...booking,courtId:third.id,orgId,date,action:'block',start:'12:00',reason:'Cierre local'});
  const {token} = await requestSlot(pool,secret,slug,randomUUID(),{
    ...booking,date,action:'request',start:'13:00',name:guest,contact,
  });
  ready = true;
  const channel = process.env.FRONTIS_BROWSER ?? 'chrome';
  assert.ok(['chrome','msedge'].includes(channel));
  const browser = await chromium.launch({channel});
  t.after(() => browser.close());
  t.diagnostic(`${channel} ${browser.version()} · frontis_test · ${date}`);
  const failures: string[] = [];
  async function open(mobile = false) {
    const page = await browser.newPage({
      viewport: mobile ? {width:390,height:844} : {width:1440,height:940},
      locale:'es-MX', hasTouch:mobile, isMobile:mobile, serviceWorkers:'block',
    });
    page.setDefaultTimeout(10000);
    await page.context().route('**/*', route => {
      if (new URL(route.request().url()).origin === origin) return route.continue();
      failures.push('Recurso externo bloqueado');
      return route.abort();
    });
    await page.context().routeWebSocket('**/*', socket => {
      failures.push('WebSocket bloqueado');
      return socket.close();
    });
    page.on('pageerror', error => failures.push(error.name));
    page.on('response', response => {
      if (response.status() === 401 && new URL(response.url()).pathname === '/api/me') return;
      if (response.status() >= 400) failures.push(`HTTP ${response.status()}`);
    });
    return page;
  }

  let step = 'acceso';
  try {
    const desk = await open();
    await desk.goto(origin);
    await desk.getByLabel('Correo electrónico').fill(email);
    await desk.getByLabel('Contraseña',{exact:true}).fill(password);
    await desk.keyboard.press('Enter');
    step = 'agenda';
    await desk.getByLabel('Día de agenda').fill(date);
    await desk.getByText(appointment,{exact:true}).click();
    const dialog = desk.getByRole('dialog');
    await dialog.getByText('Saldo $400.00 MXN').waitFor();
    assert.equal(await dialog.getByRole('button',{name:'Iniciar visita'}).count(),0);
    await capture(desk,'a3-agenda');
    step = 'cuenta';
    await dialog.getByRole('button',{name:'Ver cuenta'}).click();
    await dialog.getByText('Anticipo manual').waitFor();
    assert.deepEqual(await dialog.locator('dd').allTextContents(),
      ['$333.33','$166.67','$500.00','$100.00','$400.00 MXN']);
    step = 'calculadora';
    await dialog.getByText('Calculadora para el grupo').press('Enter');
    await dialog.getByText('2 personas × $250.00').waitFor();
    await dialog.getByRole('combobox',{name:'Dividir'}).selectOption('balance');
    const players = dialog.getByLabel('Jugadores');
    await players.fill('0');
    await dialog.getByText('Escribe un número entero mayor que cero.').waitFor();
    await players.fill('3');
    await dialog.getByText('1 persona × $133.34').waitFor();
    await dialog.getByText('2 personas × $133.33').waitFor();
    await capture(desk,'a3-calculadora');
    await desk.keyboard.press('Escape');
    step = 'bandeja';
    await desk.getByRole('button',{name:'Solicitudes'}).click();
    await desk.getByRole('listitem').filter({hasText:guest}).getByRole('button',{name:'Ver solicitud'}).click();
    await dialog.getByText('Pendiente · Anticipo $0.00 MXN').waitFor();
    assert.equal(await dialog.getByRole('link',{name:contact}).getAttribute('href'),`tel:${contact}`);
    await capture(desk,'a2-bandeja');
    await desk.keyboard.press('Escape');
    step = 'serie semanal';
    await desk.getByRole('button',{name:'Series',exact:true}).click();
    await desk.getByRole('heading',{name:'Grupo semanal'}).waitFor();
    await desk.getByText(`Fechas omitidas · ${holiday}`).waitFor();
    await capture(desk,'a5-serie');
    await desk.getByRole('button',{name:'Cancelar serie',exact:true}).click();
    await dialog.getByText(/Se conservan el historial/).waitFor();
    await desk.keyboard.press('Escape');
    await desk.getByRole('button',{name:'Agenda',exact:true}).click();
    await desk.getByText('Fuera de servicio',{exact:true}).waitFor();
    await desk.getByText('Grupo semanal',{exact:true}).waitFor();
    await desk.getByText('Grupo semanal',{exact:true}).evaluate(el=>el.scrollIntoView({block:'center'}));
    await capture(desk,'a5-agenda');
    await desk.close();

    step = 'seguimiento móvil';
    const mobile = await open(true);
    await mobile.goto(`${origin}/seguimiento#${token}`);
    await mobile.getByRole('heading',{name:'Pendiente de confirmación'}).waitFor();
    await mobile.getByText('Frontón · 13:00 · 60 min').waitFor();
    const refreshed = mobile.waitForResponse(`${origin}/api/track`);
    await mobile.getByRole('button',{name:'Actualizar estado'}).tap();
    assert.equal((await refreshed).status(),200);
    await mobile.getByRole('button',{name:'Actualizar estado'}).waitFor();
    const publicText = await mobile.locator('body').textContent();
    assert.ok(publicText);
    for (const hidden of [appointment,guest,contact,token,email]) assert.ok(!publicText.includes(hidden));
    await capture(mobile,'a2-seguimiento-movil');
    await mobile.close();
  } catch (error) {
    // Evitar URLs, credenciales o fragmentos privados en diagnósticos del navegador.
    const line = error instanceof Error ? error.stack?.match(/preview\.integration\.ts:\d+:\d+/)?.[0] : undefined;
    assert.fail(`${step} · ${line ?? 'navegador'} · ${failures.join(', ')}`);
  }
  assert.deepEqual(failures,[]);
});
