# Frontis

SaaS para operar centros deportivos y, progresivamente, descubrir canchas y organizar partidos. Frontis aloja la página de reservas de cada negocio y monetiza inicialmente mediante una suscripción mensual. El negocio recibe directamente los fondos de sus clientes.

**Estado:** cimentación de producto, dominio y harness. No existe todavía una aplicación web/API ejecutable. El MVP incluye agenda de recepción, reserva pública, aprobación, pago online y operación básica de visitas. No es un ERP ni un marketplace completo.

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

El código y las pruebas acreditarán la implementación; las decisiones pendientes siguen identificadas en sus contratos. Actualizar únicamente la fuente propietaria de cada cambio. Git conserva los estados históricos.

## Verificación disponible ahora

Desde la raíz, con Node.js 22 y Git:

```sh
node scripts/check-docs.mjs
node --test scripts/check-docs.test.mjs
```

El primer comando verifica destinos de enlaces Markdown locales inline; el segundo comprueba el propio verificador. No son pruebas de aplicación ni de PostgreSQL. Todavía no instalar dependencias por aparecer como candidatas en arquitectura.

## Siguiente incremento

Cerrar las decisiones pendientes de adjudicación, tiempos y permisos indicadas en los contratos. Construir la primera vertical operativa con React/TypeScript, Node/TypeScript y PostgreSQL: configurar una cancha, reservar desde recepción y demostrar exclusión concurrente real.
