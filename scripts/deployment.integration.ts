import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { chromium, type Page } from 'playwright-core';
import { requireLocal } from './db.ts';

const origin = 'http://127.0.0.1:15107';
const button = (page: Page, name: string | RegExp) => page.getByRole('button',{name,exact:true});
const field = (page: Page, name: string) => page.getByLabel(name,{exact:true});

async function firstBooking(desk: Page, guest: Page, owner: {email:string;password:string}) {
  const click = (name:string | RegExp) => button(desk,name).click();
  await desk.goto(origin);
  await field(desk,'Correo electrónico').fill(owner.email);
  await field(desk,'Contraseña').fill(owner.password);
  await click('Entrar');
  await click('Configuración');
  await click('Agregar sede');
  await field(desk,'Nombre de la sede').fill('Pruebas');
  await click('Guardar sede');
  await click('Agregar cancha');
  await field(desk,'Nombre de la cancha').fill('Squash');
  await field(desk,'Tarifa por hora (MXN)').fill('300');
  await click('Guardar cancha');
  await desk.getByText('Squash',{exact:true}).waitFor();
  await click('Agenda');
  await click('Día anterior');
  await desk.getByText(/Fecha pasada/).waitFor();
  assert.equal(await button(desk,/Reservar Squash|Nueva reserva|Bloquear horario/).count(),0);
  await click('Hoy');
  await click('Día siguiente');
  await click('Reservar Squash a las 21:30');
  const duration = field(desk,'Duración (minutos)');
  assert.equal(await duration.inputValue(),'30');
  await duration.fill('60');
  await click('Confirmar reserva');
  assert.ok(await duration.evaluate(el => el === document.activeElement && el.matches(':invalid')));
  await click('Cerrar ventana');
  const tomorrow = await field(desk,'Día de agenda').inputValue();

  // El público elige el turno mientras recepción aún lo ve libre.
  await guest.goto(`${origin}/b/prueba`);
  const date = field(guest,'Fecha');
  await date.fill(tomorrow);
  await date.press('Enter');
  await button(guest,/10:00.*Solicitar/).click();
  const name = field(guest,'Nombre del responsable');
  const phone = field(guest,'Teléfono de contacto');
  await name.fill('Grupo Faro');
  await phone.fill('0000000000');
  await click('Reservar Squash a las 10:00');
  await field(desk,'Responsable').fill('Grupo Alba');
  await field(desk,'Contacto').fill('0000000000');
  await click('Confirmar reserva');
  await button(desk,/Grupo Alba.*Confirmada/).waitFor();
  await button(guest,'Enviar solicitud').click();
  await guest.getByRole('alert').filter({hasText:'La disponibilidad cambió'}).waitFor();
  await button(guest,/10:00.*Lista de espera/).click();
  assert.equal(await name.inputValue(),'Grupo Faro');
  assert.equal(await phone.inputValue(),'0000000000');
  await button(guest,'Unirme a la espera').click();
  await guest.getByRole('heading',{name:'En lista de espera'}).waitFor();

  await click('Hoy');
  await click('Solicitudes');
  await click('Ver solicitud');
  await desk.getByText(/El horario está ocupado/).waitFor();
  assert.equal(await button(desk,'Aprobar').count(),0);
  await click('Cerrar ventana');
  await click('Agenda');
  await click('Día siguiente');
  await click(/Grupo Alba.*Confirmada/);
  await click('Cancelar reserva');
  await field(desk,'Motivo').fill('Cambio de turno');
  await click('Confirmar cancelación');
  await desk.getByText('Horario liberado.').waitFor();
  await click('Solicitudes');
  await click('Ver solicitud');
  await click('Aprobar');
  await click('Confirmar aprobación');
  await desk.getByText('Reserva confirmada.').waitFor();
  await button(guest,'Actualizar estado').click();
  await guest.getByRole('heading',{name:'Reserva confirmada'}).waitFor();
}

test('Compose local · alta inicial, conflicto, espera, recuperación y reinicio', async () => {
  const context = execFileSync('docker',['context','show'],{encoding:'utf8'}).trim();
  requireLocal(execFileSync('docker',['context','inspect',context,'--format','{{.Endpoints.docker.Host}}'],
    {encoding:'utf8'}).trim());
  const project = `frontis-check-${randomUUID()}`;
  const compose = (args: string[], input?: string) => execFileSync('docker',[
    '--context',context,'compose','-p',project,'-f','compose.yaml','-f','compose.private.yaml',...args,
  ],{encoding:'utf8',env:{...process.env,FRONTIS_ORIGIN:origin},input,stdio:['pipe','pipe','pipe'],maxBuffer:8*1024*1024});
  const sql = (statement:string) => compose(['exec','-T','frontis-db','psql','-qAt','-v','ON_ERROR_STOP=1',
    '-U','frontis_admin','-d','frontis_app','-c',statement]);
  const status = async (path:string) => (await fetch(origin+path,{redirect:'error',signal:AbortSignal.timeout(5000)})).status;
  const up = ['up','-d','--wait','--wait-timeout','100'];
  const browser = await chromium.launch({channel:process.env.FRONTIS_BROWSER ?? 'chrome'});
  let built = false;
  try {
    compose([...up,'--build']);
    built = true;
    const owner = {email:'owner@frontis.test',password:randomUUID(),name:'Centro Prueba',slug:'prueba'};
    compose(['exec','-T','frontis','node','apps/api/dist/deploy.js','owner'],JSON.stringify(owner));
    const desk = await browser.newPage({viewport:{width:1440,height:940},locale:'es-MX'});
    const guest = await browser.newPage({viewport:{width:390,height:844},locale:'es-MX',hasTouch:true});
    for (const page of [desk, guest]) {
      page.setDefaultTimeout(10000);
      await page.route('**/*',route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    }
    await firstBooking(desk,guest,owner);
    try {
      sql('REVOKE INSERT ON bookings FROM frontis_app');
      assert.equal(await status('/health'),200);
      assert.equal(await status('/ready'),503);
    } finally {
      sql('GRANT INSERT ON bookings TO frontis_app');
    }
    assert.equal(await status('/ready'),200);
    compose([...up,'--force-recreate','--no-build']);
    await desk.reload();
    await button(desk,'Día siguiente').click();
    await button(desk,/Grupo Faro.*Confirmada/).waitFor();
    await guest.reload();
    await guest.getByRole('heading',{name:'Reserva confirmada'}).waitFor();
  } finally {
    try {
      compose(['down','--volumes']);
      if (built) execFileSync('docker',['--context',context,'image','rm',`${project}-frontis:current`]);
    } finally {
      await browser.close();
    }
  }
});
