# Frontis — Cimentación arquitectónica

## Alcance de esta fase

Se define la **dirección y los invariantes**, no una instalación de paquetes ni un diseño definitivo de infraestructura. Conservar explícitas las alternativas abiertas.

### Stack de referencia y estado

- React + TypeScript en web y Node.js + TypeScript en API: dirección preferida del proyecto.
- PostgreSQL e intervalos: aceptado ([ADR 0001](../adr/0001-booking-exclusion.md)); Drizzle candidato preferido, comprobar soporte de migraciones SQL específicas.
- Monolito modular: una responsabilidad de negocio por módulo, con casos de uso y contratos claros. Puede contener web y API en un monorepo, pero Turborepo no es obligatorio.
- Vite versus Next.js: decidir según SEO, portal público, autenticación y arquitectura de despliegue, no por popularidad.
- Fastify versus NestJS: decidir según complejidad de casos de uso y equipo. No hace falta un framework de inyección de dependencias sin necesidad real.
- Better Auth y auth gestionada: opciones. Elegir una después de definir flujos de dueño, personal y cliente, entornos y manejo de sesiones. **Autorización y membresías por organización permanecen siempre en el servidor.**
- Proveedor de cobros, Odoo, Redis, BullMQ, realtime, Supabase y Expo: no son parte del núcleo aprobado.

## Flujo de dependencias

```text
HTTP / UI  ->  caso de uso (aplicación)  ->  reglas de dominio
                         |
                         +-> persistencia / transacción / integración externa
```

Los controladores se ocupan del transporte y la autorización de entrada; los casos de uso coordinan dominio y persistencia. Servicios de aplicación **no importan controladores** para reutilizar operaciones. Los módulos publican contratos explícitos en vez de consultar directamente modelos internos de otros módulos. Evitar una capa por catálogo cuando no aporta claridad.

No implementar un event bus, CQRS generalizado, microservicios o un framework de plugins desde el primer commit. En cuanto existan módulos reales, evaluar restricciones ejecutables de imports y pruebas focales de arquitectura.

## Invariantes de reserva y ocupación

**I-BOOK-01: ninguna cancha puede tener dos reservas vigentes con intervalos superpuestos**, bajo cualquier carrera concurrente.

- Persistir instantes en UTC, conservar zona horaria IANA de la sede y mostrar hora local.
- Intervalos semiabiertos `[inicio, fin)`: dos reservas pueden tocar sus extremos sin superponerse.
- Usar restricción de exclusión PostgreSQL sobre `court_id` y rango temporal, condicionada a los estados que bloquean capacidad. La lista definitiva de esos estados está pendiente.
- Una consulta previa de disponibilidad mejora UX, pero no reemplaza la restricción.
- Error de conflicto mapeado a resultado de dominio estable; no exponer detalles SQL al cliente.
- Los bloqueos de mantenimiento deben respetar la misma exclusividad de capacidad.
- Si hay apartados temporales, su expiración debe materializar un cambio de estado. Una condición SQL dependiente de `now()` no es sustituto de limpiar expirados.
- Los intentos de pago requieren correlación e idempotencia; un pago confirmado tardíamente nunca debe sobreescribir otra reserva vigente.

La decisión y ejemplo SQL se mantienen en el [ADR 0001](../adr/0001-booking-exclusion.md). Confirmación, mantenimiento, recurrencias y extensiones compiten por la misma capacidad protegida. Solicitudes pendientes sin capacidad adjudicada no constituyen ocupación.

**I-BOOK-02: recurrencia coherente.** Una regla de calendario (lunes 22:00) no es por sí sola una reserva confirmada. Deben existir ocurrencias y una política explícita de conflictos, horizonte y cambios de hora. Ninguna ocurrencia elude I-BOOK-01. Cada visita se cobra por separado.

**I-BOOK-03: extensión.** Ampliar el intervalo protegido en la misma frontera transaccional; un conflicto conserva el intervalo anterior. El reloj no concede capacidad. Distinguir ocupación autorizada, tiempo real y tiempo facturable. Cualquier modo continuo exige un límite efectivo y una política de disponibilidad futura.

## Configuración: flexible no significa arbitraria

Requisitos candidatos por organización/sede/cancha:

- Ubicación y zona horaria.
- Horarios de apertura/cierre y excepciones.
- Tarifa por cancha, y tarifas por franja/día solo cuando el negocio las necesite.
- Política de cancelación con vigencia.
- Anticipo y cancelación: opciones tipadas del [contrato de producto](../product/context.md), valores por negocio, excepciones por cancha y requisito específico autorizado por reserva.
- Duración e incrementos de reserva separados de facturación de sobretiempo.

Preferir campos o registros tipados y reglas comprensibles. Resolver la configuración efectiva en servidor al crear la reserva y almacenar un snapshot de la tarifa, moneda y política aplicada. Cambiar precios o plazos no reescribe retroactivamente contratos confirmados.

**I-CONF-01:** el actor solo puede cambiar reglas para su organización y sus sedes autorizadas.

## Cobros y cuentas

- `Booking` reserva capacidad; `Charge` expresa un importe debido; `Payment` evidencia movimientos de dinero. No utilizar un campo `paid: true` como modelo financiero completo.
- Una cuenta por visita/reserva agrupa renta, extensiones y consumos con un responsable; puede recibir abonos. Sin reparto de deuda por jugador. Liberar cancha no elimina saldo.
- Importes en centavos enteros o decimal exacto y moneda explícita. Para cobrar por minuto calcular mediante razón exacta y redondear una vez por cargo, no cada minuto. Redondear duración y redondear dinero son decisiones independientes; un eventual redondeo a pesos debe conservar base y ajuste explícito.
- Permitir pagos parciales, reintentos idempotentes, reversas explícitas y conciliación con proveedor.
- Para checkout público, el retorno del navegador no confirma el pago. Verificar firma de webhook, consultar el recurso del proveedor y aplicar cambios idempotentes.
- Fondos directos al negocio, suscripción separada y sin comisión inicial. Pago externo: registro por personal autorizado tras comprobar recepción, con importe, método, actor y momento. Diferenciar evidencia manual de verificación por proveedor. Si se integra checkout, correlacionar cuenta receptora, importe, moneda y evitar duplicidad de abonos.

## Interfaz operativa: trabajo frecuente antes que decoración

La vista inicial del operador debe permitir:

- Ver por cancha y hora: libre, reservada, en uso, pendiente de cobro o fuera de servicio.
- Reserva directa desde agenda/acción rápida, responsable, canal, adelanto y edición/cancelación según política.
- Bandeja de solicitudes con contacto restringido, folio, acciones aprobar/rechazar/pedir anticipo. Contactar no equivale a confirmar.
- Iniciar/terminar visita, extender cuando haya capacidad, registrar renta/extras/consumos y cobros sin perder contexto de agenda.
- Trabajar con teclado en recepción y con tacto en móvil/tablet.
- Visualizar estado de sincronización y conflictos; no presentar una reserva como confirmada antes del commit.

No comprometer todavía drag-and-drop, realtime o un POS integral: validar primero el recorrido de recepción con la primera cancha.

## Odoo y puntos de venta

Reservas, precios de cancha, disponibilidad, cargos de renta y control de cobros deben pertenecer a Frontis. Odoo se evalúa como **integración opcional** para tiendas que lo justifiquen. Evitar dos fuentes de verdad para el mismo stock, ticket o pago. Evaluar edición, licencia, API y operación cuando una tienda lo necesite. Antes de construir inventario, estudiar patrones de movimientos y ajustes trazables de PioApp, sin trasladar Mongoose o V2 indiscriminadamente. Separar adaptadores de hardware del dominio.

## Validación mínima de la primera vertical

- Dos peticiones simultáneas sobre la misma cancha/intervalo: exactamente una confirmada.
- Reservas contiguas en intervalos semiabiertos: ambas permitidas.
- Canchas diferentes en el mismo intervalo: ambas permitidas.
- Organización ajena: no consulta ni crea reserva.
- Cambio de tarifa/configuración: reserva previa conserva condiciones aceptadas.
- Error de persistencia o confirmación sin capacidad: no deja una reserva ficticia.
- Cuando entren extensiones: carrera extensión vs nueva reserva, solo una gana; conservar intervalo anterior si falla extensión.
- Cuando entren pagos: registro único, distinguir manual de proveedor y tratar pago tardío sin sobreventa.
- Test real con PostgreSQL para exclusión y transacciones; tests unitarios solo no acreditan carrera.

Esas pruebas pertenecen a la primera vertical ejecutable; **no se ejecutaron en la fase documental**.

## Decisiones arquitectónicas aún por resolver

1. Estados, bloqueo/expiración de solicitudes, confirmación, no-show y devolución.
2. Recurrencia, extensión continua o explícita, tiempo facturable y redondeo.
3. Momento/proveedor de checkout y conciliación manual; fondos al negocio ya decididos.
4. Identidad del personal, autorización y seguimiento seguro de invitados.
5. SEO, topología web/API y despliegue.
6. POS, reutilización, hardware y Odoo.

Registrar ADR cuando se apruebe cada decisión duradera, no por cada respuesta o tarea.
