# Frontis — Producto y dominio

## Visión

Plataforma para dueños y operadores de canchas deportivas: disponibilidad, reservas, cobro de renta, consumos y operación diaria desde web responsive. Posteriormente, los jugadores podrán encontrar canchas y partidos abiertos, reservar y participar en la comunidad.

La primera cancha interesada es el contexto comercial para validar el MVP. **Todavía no se han documentado sus procedimientos reales**, por lo que la visión completa no constituye compromiso para la primera versión.

## Requisitos confirmados por el propietario (2026-12-01)

| Necesidad | Contrato de intención, no implementación |
| --- | --- |
| Exclusividad | Ninguna pareja de reservas vigentes de la misma cancha puede ocupar intervalos superpuestos, aunque se creen simultáneamente |
| Políticas | El negocio configura horarios, ubicación, tarifa de cada cancha, plazo de cancelación y reserva con/sin anticipo |
| Operador | Agenda y acciones claras para visualizar ocupación, gestionar reservas, ventas y cobros en múltiples dispositivos |
| Recurrencia | Posibilidad de reservar un horario recurrente, p. ej. lunes a las 22:00 |
| Cuentas | El costo de cancha y consumos pueden registrarse en una cuenta compartida o asignarse a jugadores, con liquidación al terminar |
| Pagos online | Experiencia pública para apartar y pagar según política, con pasarela |
| Tiendas | Puede existir comercio dentro de la sede; Odoo es una alternativa planteada para su gestión |

## Personas y canales

- **Propietario / administrador del centro:** configura sede, canchas, políticas y supervisa ocupación y finanzas.
- **Personal de recepción / caja:** reserva, inicia y termina atención, registra consumo, pagos y cancelaciones según permisos.
- **Cliente organizador:** solicita una reserva, posiblemente recurrente, y recibe confirmación.
- **Jugador / participante:** puede pagar una parte o consumo propio; el alcance de su autenticación está pendiente.
- **Administración de Frontis:** gestiona suscripción y soporte sin adquirir por defecto acceso irrestricto a los datos de cada negocio.

Los roles son hipótesis de producto para especificar una matriz de permisos; no representan todavía tablas ni grants aceptados.

## Límites de dominio que conservaremos

| Dominio | Es responsable de | No debe confundir |
| --- | --- | --- |
| Identidad y membresía | Usuarios, acceso a organizaciones/sedes, autorizaciones | Acceso por poseer un ID de sede |
| Sedes y canchas | Ubicación, horarios base, recursos físicos | Reserva como propiedad permanente de la cancha |
| Políticas y precios | Reglas vigentes, tarifas y modalidades de apartado | Recalcular silenciosamente reservas ya confirmadas |
| Reservas | Ocupación temporal, bloqueos de mantenimiento, recurrencias y cambios de estado | Pago aprobado o ticket como sinónimos de confirmación |
| Cuentas y cargos | Responsabilidad de pago, renta, consumos y reparto entre participantes | Suma de pagos como monto originalmente debido |
| Pagos | Intentos, confirmaciones, devoluciones, conciliación, webhooks | Redirección exitosa como prueba de pago |
| POS e inventario futuro | Ventas, productos, existencias, caja y sus causas | Reserva como factura o ajuste directo de existencias |

## Primer recorrido candidato: reserva interna

1. El dueño configura sede, zona horaria y una cancha.
2. Define una tarifa y política de cancelación/anticipo para esa cancha.
3. El operador elige una fecha y un intervalo, identifica al cliente y consulta disponibilidad.
4. El servidor determina la política vigente, congela las condiciones aceptadas y crea la reserva si la base de datos admite el intervalo.
5. Ante dos solicitudes simultáneas incompatibles, **solo una queda vigente**; la otra recibe un conflicto claro y opciones de otro horario.
6. La agenda muestra reservas y ocupación, separando monto debido, pagos recibidos y saldo.

Este recorrido permite un primer piloto **sin prometer todavía checkout público, reparto por jugador ni POS completo**. Esas capacidades entran cuando sus decisiones se cierren.

## Hipótesis de evolución, no obligaciones del primer vertical

- Reserva pública con checkout alojado, confirmación por webhook e idempotencia.
- Reglas de reserva recurrente y administración de excepciones.
- Cuenta de cancha compartida, subcuentas por jugador y múltiples formas de pago.
- POS de tienda, caja, inventario y posible integración con Odoo.
- Portal de descubrimiento, partidos públicos y experiencia móvil nativa si la adopción lo requiere.

## Decisiones que el propietario debe cerrar antes de implementar los módulos relevantes

| Prioridad | Decisión | Por qué importa |
| --- | --- | --- |
| P0 | Deporte del primer cliente, duración mínima y granularidad de los horarios | Define intervalos, turnos y UX de agenda |
| P0 | ¿Una reserva sin anticipo se confirma o requiere aprobación humana? | Determina cuándo se bloquea la cancha |
| P0 | Reserva pagada en línea: ¿cuánto dura un bloqueo pendiente y qué pasa si llega pago después de expirar? | Evita doble venta y dinero sin reserva |
| P0 | Cancelación: ¿quién puede cancelar, cómo afecta anticipos y cuál es el plazo? | Define permisos, refunds y condiciones congeladas |
| P0 | ¿Quién recibe el dinero online: cada centro con su cuenta o Frontis como cobrador? | Determina integración, conciliación y obligaciones |
| P1 | Recurrencia: ¿hasta cuándo se repite y qué hacer ante conflictos o festivos? | Serie, ocurrencias, disponibilidad futura y DST |
| P1 | Cuenta de jugadores: ¿deuda individual o solo división voluntaria del total? | Afecta estructura de cargos y pagos parciales |
| P1 | Inventario y caja necesarios en la primera cancha | Decide el POS MVP y si la tienda puede esperar |
| P2 | Flujo real del personal, roles, emisión de comprobantes y horarios de cierre | UX operativa, permisos, estados y auditoría |
| P2 | Marketplace público y SEO en el primer lanzamiento | Determina necesidades reales de renderizado y framework web |

Las decisiones pendientes **no autorizan suposiciones silenciosas**. Para avanzar con un primer prototipo técnico se pueden utilizar datos sintéticos y reglas explícitamente provisionales que no creen compromisos comerciales.

## Fuera de compromiso actual

Móvil nativo, offline completo, contabilidad fiscal, facturación CFDI, marketplaces de jugadores, sincronización con Odoo, videoconferencia y motor universal de reglas configurables.
