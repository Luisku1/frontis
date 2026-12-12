# Frontis

SaaS para operar centros deportivos y, progresivamente, descubrir canchas y organizar partidos. Frontis aloja la página de reservas de cada negocio y monetiza inicialmente mediante una suscripción mensual. El negocio recibe directamente los fondos de sus clientes.

**Candidato local del Bloque A para G1.** Agenda, solicitudes públicas, visitas, cuentas y series semanales con datos sintéticos. El checkout de Mercado Pago tiene pruebas locales de contrato y concurrencia. Las operaciones externas están desactivadas y falta acreditar la integración con el proveedor.

## Fuentes designadas

| Necesidad | Fuente vigente |
| --- | --- |
| Visión, usuarios, alcance comercial | [Producto](docs/product/context.md) |
| Solicitudes, ocupación, espera, recurrencias, extensiones, configuración | [Reservas](docs/domain/reservations.md) |
| Cuenta, calculadora de división, cobros y checkout | [Cuentas y pagos](docs/domain/accounts-payments.md) |
| Límites técnicos, seguridad, stack, asistente de producto | [Arquitectura](docs/architecture/foundation.md) |
| Exclusión temporal PostgreSQL | [ADR 0001](docs/adr/0001-booking-exclusion.md) |
| Instrucciones y modos de trabajo | [AGENTS.md](AGENTS.md) |
| Verificación y evolución del harness | [Validación](docs/engineering/validation.md) |
| Incrementos y criterios del MVP | [Roadmap](docs/roadmap/foundation.md) |
| Encargo inicial del agente, H0 y Bloque A | [Plan de implementación inicial](docs/roadmap/initial-delivery.md) |

El código y las pruebas acreditarán la implementación; las decisiones pendientes siguen identificadas en sus contratos. Actualizar únicamente la fuente propietaria de cada cambio. Git conserva los estados históricos.

## Arranque local

Desde un clon limpio, con Git, Node.js 24.19.0, npm 11.17.0 y Docker local en modo Linux, ejecutar desde la raíz.

```sh
npm ci
npm run db:up
npm run db:seed
npm run dev
```

Abrir [Recepción](http://127.0.0.1:5107) con `alameda@example.test` o `pinos@example.test` y la contraseña pública de demostración `Frontis-demo-2026`. Son propietarios de negocios distintos, cada uno con dos sedes y tres canchas por sede. Usar exclusivamente en loopback y con datos ficticios.

En Agenda, seleccionar una celda para reservar, marcar repetición semanal u omitir fechas. El propietario puede bloquear y reabrir horarios. Probar la [página de Alameda](http://127.0.0.1:5107/b/alameda) en otra ventana y conservar el enlace privado. En Solicitudes revisar el contacto y aprobar el turno. Abrir la reserva para consultar saldo, registrar un anticipo comprobado, dividir el importe o extender. Iniciar y cerrar la visita durante la operación. Para probar el rol de gestor, generar una invitación en Equipo y abrirla en otra sesión.

Agenda y Solicitudes consultan los cambios cada 15 segundos con la pestaña visible. Al editar la fecha o abrir un menú de horario o un formulario, se pausa la consulta automática. En móvil se muestra una cancha a la vez. Usa las flechas o toca el nombre de la cancha para cambiarla. El selector de hora y los accesos a la hora actual y al primer turno libre desplazan la agenda sin crear una reserva.

Ver [estado local](http://127.0.0.1:5107/estado). En otra terminal ejecutar `npm run test:integration` y, con Chrome instalado, `npm run smoke` y `npm run smoke:journey`. Para finalizar, detener desarrollo con Ctrl+C y ejecutar `npm run db:down`. Los datos son desechables. La [guía de validación](docs/engineering/validation.md) describe pruebas, capturas, límites y recuperación.

## Despliegue de prueba en Dokploy

La [guía de despliegue](docs/engineering/validation.md#despliegue-de-prueba-en-dokploy) explica cómo ejecutar la imagen de la aplicación y PostgreSQL aislado. No trasladar credenciales ni datos del entorno local.

## Alcance

El candidato G1 del [plan inicial](docs/roadmap/initial-delivery.md) requiere revisión independiente. El despliegue de prueba requiere autorización propia y no habilita cobros ni un piloto con clientes.
