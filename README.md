# Frontis

SaaS para operar centros deportivos y, progresivamente, descubrir canchas y organizar partidos. Frontis aloja la página de reservas de cada negocio y monetiza inicialmente mediante una suscripción mensual. El negocio recibe directamente los fondos de sus clientes.

**Estado H0.** El entorno local muestra el estado de la API y de PostgreSQL. Las funciones del MVP siguen pendientes de revisión G0 y autorización explícita del propietario.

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
npm run dev
```

Abrir [estado local](http://127.0.0.1:5107). En otra terminal ejecutar `npm run test:integration` y `npm run smoke` con Chrome instalado. Para finalizar, detener desarrollo con Ctrl+C y ejecutar `npm run db:down`. Los datos son desechables. La [guía de validación](docs/engineering/validation.md) describe requisitos, comandos focales, pruebas negativas y recuperación.

## Alcance

H0 termina en G0 del [plan de implementación inicial](docs/roadmap/initial-delivery.md). La sonda SQL solo comprueba el mecanismo de exclusión. No hay esquema de reservas, identidad ni cobros. El Bloque A requiere revisión independiente y autorización posterior.
