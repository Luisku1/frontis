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
  await page.screenshot({ path: `test-results/${name}.png`, animations:'disabled',
    mask: [page.locator('input[readonly], input[name="password"], a[href*="#"]')] });
}

async function verifyTheme(page: Page) {
  const picker = page.getByRole('combobox',{name:'Tema',exact:true});
  const background = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  await picker.waitFor();
  assert.equal(await picker.inputValue(),'system');
  await page.emulateMedia({colorScheme:'light'});
  const light = await background();
  await page.emulateMedia({colorScheme:'dark'});
  const dark = await background();
  assert.notEqual(dark,light);
  await picker.selectOption('light');
  assert.equal(await background(),light);
  await page.reload();
  await picker.waitFor();
  assert.equal(await picker.inputValue(),'light');
  assert.equal(await background(),light);
  await picker.selectOption('dark');
  await page.emulateMedia({colorScheme:'light'});
  assert.equal(await background(),dark);
  await capture(page,'acceso-oscuro');
  await picker.selectOption('system');
  assert.equal(await background(),light);
}

async function verifySlotMenu(page: Page) {
  const menu = page.getByRole('menu');
  const action = (name: string) => menu.getByRole('menuitem',{name,exact:true});
  const dialog = page.getByRole('dialog');
  const dismiss = async () => {
    await page.keyboard.press('Escape');
    await menu.waitFor({state:'hidden'});
    await dialog.waitFor({state:'hidden'});
  };
  const empty = page.getByRole('button',{name:'Reservar Squash a las 10:00'});
  await empty.press('Shift+F10');
  await action('Nueva reserva').waitFor();
  assert.ok(await action('Nueva reserva').evaluate(el => el === document.activeElement));
  await page.keyboard.press('ArrowDown');
  assert.ok(await action('Crear horario fijo').evaluate(el => el === document.activeElement));
  await page.keyboard.press('End');
  assert.ok(await action('Bloquear horario').evaluate(el => el === document.activeElement));
  await dismiss();
  assert.ok(await empty.evaluate(el => el === document.activeElement));
  await empty.click({button:'right'});
  await action('Bloquear horario').click();
  assert.equal(await dialog.getByLabel('Hora de inicio').inputValue(),'10:00');
  assert.equal(await dialog.getByLabel('Cancha').locator('option:checked').textContent(),'Squash');
  await dismiss();
  const block = page.getByText('Fuera de servicio',{exact:true});
  await block.click({button:'right'});
  await action('Retirar bloqueo').click();
  await dialog.getByLabel('Motivo').waitFor();
  await dismiss();
  await page.getByText(appointment,{exact:true}).click({button:'right'});
  await action('Registrar cobro').waitFor();
  assert.equal(await action('Editar reserva').count(),0);
  assert.equal(await action('Iniciar visita').count(),0);
  await menu.getByText(/Grupo Brisa.*Lista de espera/).waitFor();
  assert.equal(await action('Aprobar solicitud').count(),0);
  await capture(page,'menu-reserva');
  await action('Ver cuenta').click();
  await dialog.getByText('Anticipo manual').waitFor();
  await dismiss();
  const pending = page.getByRole('button',{name:'Reservar Frontón a las 13:00'});
  await pending.click({button:'right'});
  await action('Aprobar solicitud').waitFor();
  assert.ok(await menu.getByRole('menuitem').first().getByText('Ver solicitud').isVisible());
  await action('Pedir anticipo').waitFor();
  await capture(page,'menu-pendiente');
  await action('Aprobar solicitud').click();
  await dialog.getByRole('button',{name:'Confirmar aprobación'}).waitFor();
  await dismiss();
  await page.getByRole('button',{name:'Reservar Frontón a las 14:00'}).click({button:'right'});
  await menu.getByRole('menuitem',{name:/^Grupo Sol /}).waitFor();
  await menu.getByRole('menuitem',{name:/^Grupo Mar /}).click();
  await dialog.getByRole('heading',{name:'Grupo Mar'}).waitFor();
  await dismiss();
}

async function checkCourtNavigation(page: Page) {
  const grid = page.getByRole('region',{name:'Agenda por cancha'});
  const hour = page.getByRole('combobox',{name:'Ir a hora'});
  const court = page.getByRole('combobox',{name:'Filtrar cancha'});
  const firstVisible = () => grid.evaluate(root => {
    const top = root.querySelector('thead th')?.getBoundingClientRect().bottom ?? 0;
    return [...root.querySelectorAll('tbody tr')].find(r => r.getBoundingClientRect().bottom > top+1)?.getAttribute('data-minute');
  });
  await hour.selectOption({label:'14:00'});
  assert.equal(await firstVisible(),'840');
  await page.getByRole('button',{name:'Cancha siguiente'}).click();
  await grid.getByRole('columnheader',{name:'Frontón 2',exact:true}).waitFor();
  assert.equal(await firstVisible(),'840');
  await page.getByRole('button',{name:'Cancha anterior'}).click();
  await court.selectOption({label:'Squash'});
  await grid.getByRole('columnheader',{name:'Squash'}).waitFor();
  assert.equal(await firstVisible(),'840');
  await page.setViewportSize({width:320,height:680});
  assert.equal(await grid.getByRole('columnheader').count(),2);
  assert.ok(await grid.evaluate(root => root.clientWidth === root.scrollWidth));
  await capture(page,'agenda-compacta');
  await page.getByRole('button',{name:/Primer libre/}).click();
  assert.equal(await firstVisible(),'360');
  await page.setViewportSize({width:390,height:844});
  await court.selectOption({label:'Frontón'});
  await hour.selectOption({label:'10:00'});
  assert.equal(await firstVisible(),'600');
}

test('consulta aislada del build · agenda, acciones, cuenta, calculadora y seguimiento privado', async t => {
  const {pool,orgId,slug,booking,terms,manager} = await fixture(t);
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
  const third = await command(pool,user,randomUUID(),{orgId,...terms,name:'Squash',rate:25000,step:60});
  await command(pool,user,randomUUID(),{...booking,courtId:second.id,orgId,date,action:'series',start:'11:00',
    name:'Grupo semanal',omit:[holiday]});
  await command(pool,user,randomUUID(),{...booking,courtId:third.id,orgId,date,action:'block',start:'12:00',reason:'Cierre local'});
  const {token} = await requestSlot(pool,secret,slug,randomUUID(),{
    ...booking,date,action:'request',start:'13:00',name:guest,contact,
  });
  for (const name of ['Grupo Sol','Grupo Mar']) {
    await requestSlot(pool,secret,slug,randomUUID(),{...booking,date,action:'request',start:'14:00',name,contact});
  }
  await requestSlot(pool,secret,slug,randomUUID(),{...booking,date,action:'wait',start:'10:30',name:'Grupo Brisa',contact});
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
    step = 'tema del sistema y preferencia guardada';
    await verifyTheme(desk);
    step = 'acceso';
    await desk.getByLabel('Correo electrónico').fill(email);
    await desk.getByLabel('Contraseña',{exact:true}).fill(password);
    await desk.keyboard.press('Enter');
    step = 'agenda';
    const dateField = desk.getByLabel('Día de agenda');
    await dateField.focus();
    const originalDay = await dateField.inputValue();
    const visits: string[] = [];
    desk.on('request', request => {
      const url = new URL(request.url());
      if (url.pathname === '/api/agenda') visits.push(url.searchParams.get('date') ?? '');
    });
    await dateField.press('ArrowUp');
    assert.notEqual(await dateField.inputValue(),originalDay);
    await dateField.press('Escape');
    assert.equal(await dateField.inputValue(),originalDay);
    await dateField.fill('');
    await dateField.blur();
    assert.equal(await dateField.inputValue(),originalDay);
    await dateField.fill(holiday);
    assert.deepEqual(visits,[]);
    await dateField.blur();
    await desk.getByRole('region',{name:'Agenda por cancha'}).waitFor();
    assert.deepEqual(visits,[holiday]);
    await dateField.fill(date);
    assert.deepEqual(visits,[holiday]);
    await dateField.press('Enter');
    await desk.getByText(appointment,{exact:true}).click();
    assert.deepEqual(visits,[holiday,date]);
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
    step = 'menú contextual';
    await verifySlotMenu(desk);
    step = 'bandeja';
    await desk.getByRole('navigation').getByRole('button',{name:'Solicitudes',exact:true}).click();
    await desk.getByRole('listitem').filter({hasText:guest}).getByRole('button',{name:'Ver solicitud'}).click();
    await dialog.getByText('Pendiente de confirmar · Anticipo $0.00 MXN').waitFor();
    assert.equal(await dialog.getByRole('link',{name:contact}).getAttribute('href'),`tel:${contact}`);
    await capture(desk,'a2-bandeja');
    await desk.keyboard.press('Escape');
    step = 'horario fijo semanal';
    await desk.getByRole('button',{name:'Horarios fijos',exact:true}).click();
    await desk.getByRole('heading',{name:'Horarios fijos',exact:true}).waitFor();
    await desk.getByRole('heading',{name:'Grupo semanal'}).waitFor();
    const weekday = new Date(date).toLocaleDateString('es-MX',{timeZone:'UTC',weekday:'long'});
    const omitted = new Date(holiday).toLocaleDateString('es-MX',{timeZone:'UTC',dateStyle:'medium'});
    await desk.getByText(`Cada ${weekday} a las 11:00`,{exact:true}).waitFor();
    await desk.getByText(`Fechas omitidas · ${omitted}`,{exact:true}).waitFor();
    await capture(desk,'a5-serie');
    await desk.getByRole('button',{name:'Cancelar horario fijo',exact:true}).click();
    await dialog.getByText(/Se conservan el historial/).waitFor();
    await desk.keyboard.press('Escape');
    await desk.getByRole('button',{name:'Agenda',exact:true}).click();
    await desk.getByText('Fuera de servicio',{exact:true}).waitFor();
    await desk.getByText('Grupo semanal',{exact:true}).waitFor();
    await desk.getByRole('button',{name:/Grupo semanal.*Horario fijo/}).waitFor();
    await desk.getByText('Grupo semanal',{exact:true}).evaluate(el=>el.scrollIntoView({block:'center'}));
    await desk.evaluate(() => window.scrollTo(0,0));
    await desk.mouse.move(0,0);
    await capture(desk,'a5-agenda');
    step = 'agenda oscura y móvil';
    await desk.getByRole('combobox',{name:'Tema'}).selectOption('dark');
    await capture(desk,'agenda-oscura');
    await desk.setViewportSize({width:390,height:844});
    await checkCourtNavigation(desk);
    await capture(desk,'agenda-movil');
    const trigger = desk.getByRole('button',{name:/Acciones de Frontón · 10:00/});
    await trigger.click();
    await desk.getByRole('menu').getByText('Ver cuenta').waitFor();
    await capture(desk,'menu-movil');
    await desk.getByRole('heading',{name:'Agenda',exact:true}).click();
    await desk.getByRole('menu').waitFor({state:'hidden'});
    const more = desk.getByRole('button',{name:'Más',exact:true});
    await more.click();
    await desk.getByRole('button',{name:'Configuración'}).waitFor();
    await more.click();
    assert.ok(await desk.getByRole('button',{name:'Configuración'}).isHidden());
    assert.ok(await desk.getByRole('navigation').getByRole('button').evaluateAll(buttons =>
      buttons.every(button => button.scrollWidth <= button.clientWidth)));
    await desk.getByRole('button',{name:'Horarios fijos',exact:true}).click();
    await capture(desk,'horarios-fijos-movil');
    await desk.getByRole('button',{name:'Ir a la agenda',exact:true}).click();
    await desk.getByRole('button',{name:'Nueva reserva'}).click();
    await dialog.getByLabel('Repetir cada semana').check();
    await dialog.getByLabel(`Omitir ${omitted}`,{exact:true}).check();
    await dialog.getByRole('button',{name:'Crear horario fijo',exact:true}).waitFor();
    await capture(desk,'horario-fijo-formulario');
    await desk.keyboard.press('Escape');
    await desk.close();

    step = 'actualización entre recepción y gestor';
    const watch = await open(true);
    await watch.clock.install();
    let reads = 0;
    watch.on('request', r => { if (new URL(r.url()).pathname === '/api/agenda') reads++; });
    await watch.goto(origin);
    await watch.getByLabel('Correo electrónico').fill(email);
    await watch.getByLabel('Contraseña').fill(password);
    await watch.getByRole('button',{name:'Entrar',exact:true}).tap();
    const day = watch.getByLabel('Día de agenda');
    await day.fill(date);
    await day.press('Enter');
    await watch.getByText(appointment,{exact:true}).waitFor();
    await watch.getByLabel('Filtrar cancha').selectOption({label:'Squash'});
    await watch.getByLabel('Ir a hora').selectOption({label:'15:00'});
    const cell = watch.getByRole('button',{name:'Reservar Squash a las 15:00'});
    await cell.tap();
    const draft = watch.getByLabel('Responsable',{exact:true});
    await draft.fill('Borrador de recepción');
    const before = reads;
    const other = await command(pool,manager,randomUUID(),{...booking,orgId,date,courtId:third.id,start:'15:00',name:'Reserva del gestor'});
    await watch.clock.fastForward(31000);
    assert.equal(reads,before);
    assert.equal(await draft.inputValue(),'Borrador de recepción');
    await watch.getByRole('button',{name:'Cerrar ventana'}).tap();
    await watch.getByText('Reserva del gestor',{exact:true}).waitFor();
    assert.equal(await day.inputValue(),date);
    assert.equal(await watch.getByLabel('Filtrar cancha').inputValue(),third.id);
    await command(pool,manager,randomUUID(),{orgId,id:other.id,action:'cancel',version:1,reason:'Cambio de turno'});
    await watch.clock.fastForward(16000);
    await cell.waitFor();
    assert.equal(await watch.getByText('Reserva del gestor',{exact:true}).count(),0);
    await watch.close();

    step = 'seguimiento móvil';
    const mobile = await open(true);
    await mobile.emulateMedia({colorScheme:'dark'});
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
