# Frontis — Producto y dominio

## Visión

Sistema operativo cotidiano para dueños y gestores de centros deportivos. Agenda, reservas, renta, cuentas y operación diaria desde web responsive; cada negocio tiene página pública alojada por Frontis. El negocio paga una suscripción mensual a Frontis y recibe directamente el dinero de sus clientes, sin comisión inicial de plataforma. Posteriormente: descubrimiento de canchas, partidos abiertos y asistente de gestión.

Los prospectos conocidos combinan frontón largo/mediano/corto y squash, con una cancha de frontball en construcción. No codificar una política comercial por deporte; adaptar por sede/cancha. Sus horarios, precios y procedimientos reales necesitan validación.

## Personas y dominios

Para el MVP se confirman solo dos perfiles del negocio: propietario y gestor. Propietario configura, administra membresías y supervisa finanzas. Gestor opera agenda, solicitudes, visitas y cobros según permisos y sedes asignadas. Cliente responsable solicita con contacto y liquida la cuenta, sin registro obligatorio; los participantes no tienen deudas individuales. Administración Frontis es una responsabilidad de plataforma futura, no un tercer rol empresarial ni permiso global implícito. Los permisos sensibles y excepciones concretos se cierran en el codiseño previo a su implementación.

| Dominio | Responsabilidad |
| --- | --- |
| Identidad y membresía | Identidad, acceso a organización/sede y permisos |
| Sedes y canchas | Ubicación, horario base y recurso físico |
| Políticas y precios | Condiciones vigentes y aplicadas |
| Reservas y ocupación | [Solicitudes, lista de espera, confirmación, capacidad y uso](../domain/reservations.md) |
| Cuentas y cargos, pagos | [Renta, extensiones, consumos, saldo y checkout](../domain/accounts-payments.md) |
| POS e inventario | Ventas, existencias, caja y movimientos trazables cuando entren en alcance |

## Alcance inicial

- Reservación desde recepción para teléfono, WhatsApp y atención presencial; página pública sin registro de jugador obligatorio; bandeja de solicitudes y lista de espera.
- Políticas configurables de agenda, duración, tarifa, anticipo y cancelación; exclusión concurrente PostgreSQL.
- Horario fijo semanal indefinido con pago por visita; extensiones y sobretiempo desde el final reservado.
- Una cuenta con un responsable, cobros manuales y Mercado Pago integrado en el MVP (proveedor confirmado). Calculadora informativa de división, sin conciliación de jugadores.
- POS de tienda completo, inventario, hardware, facturación y Odoo requieren evidencia de necesidad. En el MVP no se exige un ERP ni sincronización Odoo.
- Asistente de gestión como dirección futura: consultar agenda y facilitar operaciones autorizadas, sin duplicar el dominio ni confiarle permisos. Su arquitectura se describe en [fundación técnica](../architecture/foundation.md); no compromete implementarlo en el MVP.

El [roadmap](../roadmap/foundation.md) ordena incrementos; una vertical interna no equivale al producto comercial listo.

## Pendientes de descubrimiento

- Matriz exacta de permisos y excepciones de los dos perfiles confirmados, onboarding y autenticación del personal.
- Horarios, tarifas, cancelaciones y flujo real de los prospectos.
- Marca y datos públicos, canales de notificación, necesidad de SEO/directorio.
- POS, inventario y hardware: evaluar patrones de PioApp, no importar su arquitectura ni asumir Odoo.

Las decisiones operativas aún abiertas se conservan en los contratos de reservas y pagos. No inventar valores productivos. Prototipos pueden usar fixtures expresamente provisionales.
