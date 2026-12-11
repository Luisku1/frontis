# Frontis

Frontis será una plataforma para operar centros deportivos y, progresivamente, permitir que jugadores descubran, reserven y organicen partidos en sus canchas.

**Estado: cimentación de producto y dominio. No hay todavía una aplicación ejecutable ni un stack completo aprobado.** Existen centros deportivos interesados; el objetivo próximo es un piloto usable y cobrable mediante suscripción mensual, no implementar todo el marketplace.

## Alcance confirmado por el propietario

- Una cancha no puede tener dos reservas vigentes que se solapen, incluso bajo solicitudes concurrentes.
- Cada negocio puede configurar políticas por sede/cancha: ubicación, tarifas, plazo de cancelación y modalidad de apartado con o sin anticipo.
- El operador necesita una agenda cómoda, multidispositivo, que permita comprender ocupación, reservas, cobros y cuentas abiertas.
- Deben poder pactarse reservas recurrentes, por ejemplo cada lunes a las 22:00, con una política explícita de conflictos.
- La renta, extensiones y consumos se liquidan en una cuenta con un responsable; no se reparte deuda por jugador en el MVP.
- Frontis aloja la página pública por negocio. El gestor puede crear reservas recibidas por otros canales y aprobar solicitudes sin anticipo confirmado.
- Los fondos llegan al negocio. Se permiten cobros externos registrados por el gestor; el checkout integrado se evaluará como evolución.
- Puede haber tiendas en los centros. Odoo es una alternativa de integración por evaluar, no una dependencia aceptada.

## Criterios de diseño

- La disponibilidad y sus conflictos son responsabilidad del servidor y de la base de datos; la UI no es el control de concurrencia.
- Reserva, cargo comercial, pago, caja, venta e inventario tienen responsabilidades distintas.
- Multi-tenant desde los casos de uso, autorización y persistencia; la empresa aportada por el cliente no concede acceso.
- Las políticas aplicadas a una reserva deben conservarse al variar la configuración; registrar precio y condiciones vigentes al confirmar.
- Estado de un pago recibido del proveedor y estado de una reserva no deben confundirse.
- Se inicia con un monolito modular y una aplicación web responsive; no se promete operación offline completa ni aplicación nativa en el MVP.
- Un agente principal por tarea, con pruebas proporcionales y sin subagentes por defecto.

## Stack: confirmado, candidato y diferido

| Área | Propuesta | Estado |
| --- | --- | --- |
| Frontend | React + TypeScript | Dirección recomendada, compatible con la decisión del propietario |
| API | Node.js + TypeScript | Dirección recomendada |
| Base de datos | PostgreSQL | Aceptado para exclusión temporal ([ADR 0001](docs/adr/0001-booking-exclusion.md)) |
| Acceso a SQL | Drizzle ORM con migraciones SQL explícitas cuando proceda | Candidato preferido |
| Framework web | Vite/React o Next.js | Abierto: definir por necesidades del portal público/SEO |
| Framework backend | Fastify o NestJS | Abierto: elegir la opción más simple que satisfaga los casos de uso |
| Autenticación | Better Auth o proveedor gestionado, con membresías y permisos propios del servidor | Evaluación pendiente |
| Cobros | Registro manual de pagos externos; Mercado Pago como candidato a checkout | Fondos directos al negocio; automatización pendiente |
| ERP de tiendas | Odoo por integración opcional | Diferido; requiere análisis de operación, licencias y sincronización |
| Redis, BullMQ, Realtime, Expo, orquestación de agentes | Sin decisión | No introducir hasta encontrar una necesidad concreta |
| Harness | AGENTS.md conciso, contratos de dominio y pruebas de invariantes | Dirección aceptada |

No instalar todas las dependencias de esta tabla por el hecho de aparecer aquí.

## Navegación

- [Producto, alcance y decisiones pendientes](docs/product/context.md)
- [Límites e invariantes arquitectónicos](docs/architecture/foundation.md)
- [Primeros incrementos verificables](docs/roadmap/foundation.md)
- [Instrucciones para agentes](AGENTS.md)
- [Plantilla de ADR](docs/adr/0000-template.md)

## Siguiente entrega

Cerrar políticas pendientes de solicitud, anticipos, cancelación y extensiones con el primer centro deportivo. Después crear una vertical completa: dueño configura una cancha, registra una reserva y una segunda solicitud simultánea sobre el mismo intervalo queda rechazada por PostgreSQL. La primera UI de agenda será funcional y responsive.

No se ha instalado, compilado, probado ni desplegado código de aplicación en esta fase.
