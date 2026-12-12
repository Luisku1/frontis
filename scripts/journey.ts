import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium, type Page } from 'playwright-core';

const channel = process.env.FRONTIS_BROWSER ?? 'chrome';
assert.ok(['chrome', 'msedge'].includes(channel));
const origin = `http://127.0.0.1:${Number(process.env.FRONTIS_WEB_PORT ?? 5107)}`;
const run = randomUUID().slice(0, 8);
const court = `Cancha Alba ${run}`;
const contact = 'recepcion@example.test';
const password = 'Frontis-demo-2026'; // Exclusivamente la fixture local de seed.ts.
const browser = await chromium.launch({ channel });
const failures: string[] = [];
let step = 'inicio';

async function screen(mobile = false) {
  const page = await browser.newPage({
    viewport: mobile ? {width: 390, height: 844} : {width: 1440, height: 940},
    isMobile: mobile, hasTouch: mobile, locale: 'es-MX',
  });
  page.setDefaultTimeout(12000);
  page.on('pageerror', (error) => failures.push(error.name));
  page.on('response', (response) => {
    const path = new URL(response.url()).pathname;
    if (response.status() >= 400 && path !== '/api/me') {
      console.warn(step, response.status(), response.request().method(), path.split('/')[2]);
    }
    if (response.status() >= 500) failures.push(`HTTP ${response.status()}`);
  });
  return page;
}

const button = (page: Page, name: string) => page.getByRole('button', {name, exact: true});
const label = (page: Page, name: string) => page.getByLabel(name, {exact: true});
const combo = (page: Page, name: string) => page.getByRole('combobox', {name, exact: true});
const heading = (page: Page, name: string) => page.getByRole('heading', {name, exact: true}).waitFor();
async function capture(page: Page, file: string) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Desbordamiento');
  await page.screenshot({
    path: `test-results/${file}.png`, fullPage: false,
    mask: [page.locator('input[name=password], input[readonly], a[href*="#"]')],
  });
}

async function login(page: Page, email: string, mobile = false) {
  await heading(page, 'Iniciar sesión');
  await label(page, 'Correo electrónico').fill(email);
  await page.keyboard.press('Tab');
  const field = label(page, 'Contraseña');
  assert.ok(await field.evaluate(el => el === document.activeElement));
  await field.fill(password);
  if (mobile) await button(page, 'Entrar').tap();
  else await page.keyboard.press('Enter');
  await heading(page, 'Agenda');
}

async function configure(page: Page) {
  step = 'A1 · configurar cancha';
  await button(page, 'Configuración').click();
  await button(page, 'Agregar cancha').click();
  await label(page, 'Nombre de la cancha').fill(court);
  await label(page, 'Apertura').fill('00:00');
  await label(page, 'Cierre').fill('23:30');
  await label(page, 'Tarifa por hora (MXN)').fill('350');
  await combo(page, 'Cobro de extensión').selectOption('30');
  step = 'A1 · guardar y verificar cancha';
  await button(page, 'Guardar cancha').click();
  await page.getByText(court, {exact:true}).waitFor();
  await button(page, 'Agenda').click();
  await heading(page, 'Agenda');
}

async function reserve(page: Page, name: string, start: string) {
  await button(page, `Reservar ${court} a las ${start}`).click();
  await label(page, 'Responsable').fill(name);
  await label(page, 'Contacto').fill(contact);
  await button(page, 'Confirmar reserva').click();
  await page.getByText(name, {exact:true}).waitFor();
}

async function booking(page: Page) {
  step = 'A1 · reservar y consultar';
  const name = `Liga local ${run}`;
  await button(page, 'Día siguiente').click();
  await label(page, 'Filtrar cancha').selectOption({label: court});
  await reserve(page, name, '08:00');
  await page.reload();
  await heading(page, 'Agenda');
  await button(page, 'Día siguiente').click();
  await label(page, 'Filtrar cancha').selectOption({label: court});
  await page.getByText(name, {exact:true}).click();
  const details = page.getByRole('dialog');
  await details.getByText('Saldo $350.00 MXN',{exact:true}).waitFor();
  await details.getByText('Total $350.00 · Pagado $0.00',{exact:true}).waitFor();
  await capture(page, 'a1-reserva');
  step = 'A1 · cancelar y comprobar liberación';
  await button(page, 'Cancelar reserva').click();
  await label(page, 'Motivo').fill('Cambio de horario de prueba');
  await button(page, 'Confirmar cancelación').click();
  await button(page, `Reservar ${court} a las 08:00`).waitFor();
  assert.equal(await page.getByText(name, {exact:true}).count(), 0);
}

async function invitation(page: Page) {
  step = 'A1 · invitación privada';
  const email = `gestor-${run}@example.test`;
  const name = `Gestor ${run}`;
  await button(page, 'Equipo').click();
  await label(page, 'Correo del gestor').fill(email);
  await combo(page, 'Sede de acceso').selectOption({label:'Centro'});
  await button(page, 'Generar invitación').click();
  const link = await label(page, 'Enlace de acceso').inputValue();
  assert.ok(link.startsWith(`${origin}/invitar#`));
  await page.keyboard.press('Escape');
  const mobile = await screen(true);
  step = 'A1 · alta y alcance móvil';
  await mobile.goto(link);
  await label(mobile, 'Nombre').fill(name);
  await label(mobile, 'Contraseña').fill(password);
  await button(mobile, 'Aceptar invitación').tap();
  await login(mobile, email, true);
  assert.deepEqual(await label(mobile, 'Sede').locator('option').allTextContents(), ['Centro']);
  assert.equal(await button(mobile, 'Configuración').count(), 0);
  assert.equal(await button(mobile, 'Equipo').count(), 0);
  await label(mobile, 'Filtrar cancha').selectOption({label: court});
  await capture(mobile, 'a1-gestor-movil');
  step = 'A1 · revocación efectiva';
  await page.reload();
  await button(page, 'Equipo').click();
  await page.locator('.item').filter({hasText:name}).getByRole('button', {name:'Revocar acceso'}).click();
  await button(page, 'Confirmar revocación').click();
  await page.getByText('Acceso revocado.').waitFor();
  await mobile.reload();
  await heading(mobile, 'Iniciar sesión');
  await mobile.close();
}

async function switchBusiness(page: Page) {
  step = 'A1 · cierre de sesión y aislamiento de otro negocio';
  await button(page, 'Cerrar sesión').click();
  await login(page, 'pinos@example.test');
  assert.deepEqual(await label(page, 'Negocio').locator('option').allTextContents(), ['Los Pinos']);
  assert.ok(!(await label(page, 'Filtrar cancha').locator('option').allTextContents()).includes(court));
  await button(page, 'Cerrar sesión').click();
  await heading(page, 'Iniciar sesión');
}

async function publicAvailability() {
  step = 'A2 · consulta pública móvil sin sesión';
  const guest = await screen(true);
  guest.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/') &&
        (request.method() !== 'GET' || url.pathname !== '/api/public/alameda')) {
      failures.push('Petición ajena a disponibilidad');
    }
  });
  await guest.goto(`${origin}/b/alameda`);
  await heading(guest, 'Reserva tu cancha');
  const date = label(guest,'Fecha');
  const tomorrow = new Date(`${await date.inputValue()}T12:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  await date.fill(tomorrow.toISOString().slice(0,10));
  await date.press('Enter');
  await combo(guest,'Sede').selectOption({label:'Norte'});
  await combo(guest,'Cancha').selectOption({label:'Squash'});
  await combo(guest,'Duración').selectOption({label:'60 min'});
  await guest.getByText(/250\.00 MXN \/ hora/).waitFor();
  await guest.getByRole('button', {name:/^09:00\s*Solicitar$/}).tap();
  await heading(guest,'Solicitar reserva');
  await guest.getByRole('dialog').getByText('Squash · 09:00 · 60 min').waitFor();
  await capture(guest,'a2-disponibilidad-movil');
  await button(guest,'Cerrar ventana').tap();
  await guest.getByRole('dialog').waitFor({state:'hidden'});
  await guest.close();
}

try {
  console.log(channel, browser.version(), 'fixture', run);
  if (!process.argv.includes('--public')) {
    const page = await screen();
    await page.goto(origin);
    step = 'A1 · acceso por teclado';
    await login(page, 'alameda@example.test');
    await configure(page);
    await booking(page);
    await invitation(page);
    await switchBusiness(page);
    assert.equal(failures.length, 0);
    console.log('PASS A1 · sesión, configuración, reserva, cancelación, gestor móvil, revocación, dos negocios');
  }
  await publicAvailability();
  assert.equal(failures.length, 0);
  console.log('PASS A2 solo consulta · horarios públicos y formulario táctil sin enviar');
} catch (error) {
  // No imprimir trazas del navegador con enlaces privados, entradas o cookies.
  console.error('FAIL', step, error instanceof Error ? error.name : 'Error', failures,
    error instanceof Error ? error.stack?.match(/journey\.ts:\d+:\d+/g) : null);
  process.exitCode = 1;
} finally {
  await browser.close();
}
