# Frontis — Roadmap de cimentación y MVP

Programa de capacidades, no registro de cada commit. Las reglas viven en [producto](../product/context.md), los contratos [reservas](../domain/reservations.md) y [cuentas/pagos](../domain/accounts-payments.md), [arquitectura](../architecture/foundation.md) y [validación](../engineering/validation.md).

## F0 — Cimentación (actual)

Definir visión, dominios, decisiones pendientes, autoridad y límites. Aceptar exclusión temporal PostgreSQL; mantener instrucciones concisas y comprobación de enlaces ejecutable. No confundir documentación/harness inicial con app construida. Las decisiones materiales pendientes se resuelven antes del caso de uso que las necesita, no mediante otra auditoría general.

## F1 — Primera vertical ejecutable

- Acordar framework web/API, autenticación de personal y runtime/versiones; lockfiles, PostgreSQL local desechable y migraciones identificables.
- Configurar organización, sede y cancha con políticas mínimas. Agenda responsive y captura directa por gestor.
- Crear/confirmar/cancelar reserva con validación de permisos, conflictos y condiciones acordadas.
- Realizar prueba de exclusión concurrente PostgreSQL con dos conexiones independientes y pruebas de aislamiento; comprobar recorrido con navegador.
- Introducir controles ejecutables de límites de dependencias al existir módulos; comandos focales de lint, tipos, tests y build.

**Aceptación:** una segunda solicitud concurrente no adjudica el mismo intervalo; contiguas y distintas canchas funcionan, el tenant ajeno no accede y la captura no promete confirmación ficticia.

## F2 — Reserva pública, solicitudes y checkout (MVP)

- Página pública por negocio, disponibilidad, solicitud de invitado, contacto, seguimiento y lista de espera.
- Bandeja del gestor; aprobar/rechazar, exigir adelanto y gestionar contacto; las solicitudes no bloquean capacidad.
- Checkout alojado, fondos directos al negocio, retención temporal persistida cuando corresponda, webhook verificable, idempotencia y tratamiento de pagos tardíos. Cobros manuales y registro de devolución.
- Suscripción mensual de Frontis separada; automatizar su cobro solo si aporta al piloto.

**Aceptación:** el cliente puede solicitar/pagar por internet; el operador decide las solicitudes no pagadas, no se sobrevende ni se confirma por redirección. Cuenta comercial receptora y entorno de pruebas validados.

## F3 — Visita, cuenta y recurrencia (MVP)

- Una cuenta por responsable, renta, anticipo, saldo final; calculadora informativa de división.
- Inicio/fin, extensión explícita, políticas de cobro adicional y control de sobretiempo sin registro según codiseño.
- Horario semanal indefinido con horizonte protegido y pago por visita; excepciones y cancelación.
- Cierre de emergencia, cancelaciones y devoluciones autorizadas.

**Aceptación:** el gestor opera visitas reales sin conciliación por jugador, con saldo reproducible, disponibilidad no solapada y recurrencias visibles en el horizonte publicado.

F2 y F3 pueden avanzar en unidades independientes tras F1 cuando los contratos compartidos estén estables. El MVP cobrable requiere las capacidades confirmadas y QA del piloto, no terminar F4 ni automatizar toda la tienda.

## F4 — Expansión por adopción

Consumos/venta de productos, inventario y caja según necesidad del cliente; evaluar hardware y Odoo. Asistente operativo de gestión (lectura/preparación primero), portal de descubrimiento, partidos, realtime, móvil nativo y offline según demanda. No crear estas dependencias por anticipación.

## Gates

Los contratos y [validación](../engineering/validation.md) definen checks por riesgo. Separar implementación, evidencia, integración, compatibilidad de datos y despliegue. Ningún push a main, migración de clientes o despliegue por inferencia.
