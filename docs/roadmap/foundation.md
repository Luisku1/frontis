# Frontis — Roadmap de cimentación y primer piloto

Este roadmap registra **capacidad a entregar**, no un log de cada commit. Las reglas viven en [producto](../product/context.md), los límites en [arquitectura](../architecture/foundation.md) y las decisiones duraderas en [ADR](../adr/0000-template.md).

## Etapa 0 — Cimentación de producto y dominio (actual)

Entregable:
- Confirmar necesidades de la primera cancha y diferenciar visión futura del MVP.
- Registrar exclusión de reservas solapadas, configuraciones, recurrencia, cuenta comercial y pagos.
- Conservar alternativas tecnológicas abiertas hasta definir necesidades reales.
- Delimitar roles de colaboración: codiseño, implementador y revisión proporcional; un agente principal por tarea.
- Identificar decisiones que bloquean una vertical real.

**Aceptación:** el equipo puede explicar el primer flujo, sus invariantes y sus incertidumbres sin suponer que la integración de Odoo, marketplace o POS ya está aprobada.

## Etapa 1 — Vertical de reserva interna (siguiente)

**Objetivo demostrable:** el operador visualiza una cancha, registra una reserva y otra petición simultánea incompatible queda rechazada por PostgreSQL.

Alcance:
1. Elegir la mínima composición web/API y autenticar un operador sintético con aislamiento de sede.
2. Inicializar React/TypeScript, Node/TypeScript, PostgreSQL/Drizzle y migraciones identificables.
3. Crear una sede y cancha de prueba con zona horaria y una tarifa simple vigente.
4. Implementar disponibilidad, confirmación, cancelación básica y políticas tipadas; conflicto de dominio.
5. Crear agenda responsive y acción rápida de reserva directa con cliente, contacto, origen y condiciones.
6. Probar exclusión real en PostgreSQL, aislamiento entre organizaciones y precio/política congelados.
7. Ejecutar lint, types, pruebas por riesgo y build; no se necesitan suites masivas ni microservicios.

**Fuera de esta vertical:** recurrencias generalizadas, pago en línea, POS completo, división de cuentas, inventario, notificaciones push, Odoo, móvil nativo y marketplace.

El primer vertical no estará listo para uso comercial hasta resolver los casos operativos que el piloto realmente requiera.

## Etapa 2 — Reserva pública y piloto comercial

- Alojar página por negocio; solicitudes de invitado con contacto y seguimiento seguro.
- Bandeja de aprobación/rechazo/contacto y solicitud de adelanto. Cerrar política de bloqueo y expiración.
- Registro de anticipos/pagos externos verificados por gestor. Fondos al negocio; suscripción separada de Frontis.
- Checkout integrado: decidir momento y proveedor; si entra, hold, expiración, webhook autenticado, pago tardío, devoluciones e idempotencia. Nunca confirmar por redirección.
- La reserva pública y aprobación pertenecen a la primera salida; automatización de pago por priorizar.

## Etapa 3 — Operación comercial de la primera cancha

- Cuenta asociada a reserva; renta y consumos.
- Abonos en cuenta de un responsable; sin división por jugador.
- Extensiones y cobro adicional; modo continuo cuando se valide su límite.
- Caja y cierre mínimos en la operación real.
- Inventario/POS solo en alcance confirmado; Odoo como evaluación independiente.

## Etapa 4 — Expansión

- Reserva recurrente pagada por visita con horizonte, excepciones y conflictos; adelantar si el piloto lo exige.
- Portal de descubrimiento, partidos abiertos, más sedes y métricas de adopción.
- Realtime, apps nativas u operaciones offline solo cuando el uso real demuestre su necesidad.

## Quality gates

- Aislamiento por tenant y autorización en servidor.
- Exclusión de solapamientos probada con PostgreSQL real.
- Contratos de dinero y pagos protegidos cuando estén en alcance; extensión concurrente probada cuando se implemente.
- Mantenimiento documental proporcional según AGENTS.md.
- UI operativa comprobable en desktop y móvil; el navegador simulado no reemplaza QA física cuando importe.
- Evidencia por revisión/entorno; PASS, FAIL, NOT RUN y BLOCKED diferenciados.
- Sin push a `main`, migraciones sobre datos de clientes o despliegues sin autorización.
