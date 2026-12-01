# Frontis — Cimentación arquitectónica

## Alcance de esta fase

Se define la **dirección y los invariantes**, no una instalación de paquetes ni un diseño definitivo de infraestructura. Conservar explícitas las alternativas abiertas.

### Stack de referencia y estado

- React + TypeScript en web y Node.js + TypeScript en API: dirección preferida del proyecto.
- PostgreSQL + Drizzle: primera elección por soporte SQL, transacciones y exclusión de intervalos. Antes de adoptar una versión del ORM, probar que las migraciones permiten SQL específico sin perder trazabilidad.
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

**Patrón SQL a validar en una migración, no DDL listo para producción:**

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
-- Ejemplo conceptual: reemplazar estados, columnas y tipos al diseñar el modelo.
ALTER TABLE booking
  ADD CONSTRAINT no_overlap_per_court
  EXCLUDE USING gist (
    court_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  )
  WHERE (status IN ('confirmed', 'pending_payment', 'held'));
```

No ejecutar ese DDL hasta definir el ciclo de vida y el tratamiento de intervalos bloqueados.

**I-BOOK-02: recurrencia coherente.** Una regla de calendario (lunes 22:00) no es por sí sola una reserva confirmada. Deben existir ocurrencias y una política explícita de conflictos, horizonte y cambios de hora. Ninguna ocurrencia elude I-BOOK-01.

## Configuración: flexible no significa arbitraria

Requisitos candidatos por organización/sede/cancha:

- Ubicación y zona horaria.
- Horarios de apertura/cierre y excepciones.
- Tarifa por cancha, y tarifas por franja/día solo cuando el negocio las necesite.
- Política de cancelación con vigencia.
- Modalidad de apartado: libre, anticipo obligatorio o pago completo, según reglas confirmadas.

Preferir campos o registros tipados y reglas comprensibles. Resolver la configuración efectiva en servidor al crear la reserva y almacenar un snapshot de la tarifa, moneda y política aplicada. Cambiar precios o plazos no reescribe retroactivamente contratos confirmados.

**I-CONF-01:** el actor solo puede cambiar reglas para su organización y sus sedes autorizadas.

## Cobros y cuentas

- `Booking` reserva capacidad; `Charge` expresa un importe debido; `Payment` evidencia movimientos de dinero. No utilizar un campo `paid: true` como modelo financiero completo.
- Un `Tab` o cuenta comercial puede agrupar renta y consumos. La distribución entre jugadores se representa como asignación de deuda/cargos; no confundirla con que varias personas abonen una cuenta conjunta.
- Conservar montos en unidades menores enteras o decimal definido y moneda explícita. No usar `number` binario como autoridad de importes.
- Permitir pagos parciales, reintentos idempotentes, reversas explícitas y conciliación con proveedor.
- Para checkout público, el retorno del navegador no confirma el pago. Verificar firma de webhook, consultar el recurso del proveedor y aplicar cambios idempotentes.
- El beneficiario real de los fondos y modelo de comisiones del marketplace son decisiones abiertas; Mercado Pago ofrece modelos de checkout y split, pero no imponer OAuth de vendedores hasta elegir modelo comercial.

## Interfaz operativa: trabajo frecuente antes que decoración

La vista inicial del operador debe permitir:

- Ver por cancha y hora: libre, reservada, en uso, pendiente de cobro o fuera de servicio.
- Crear una reserva con pocos pasos, identificar responsable, editar/cancelar según política.
- Abrir una cuenta, agregar consumo/cargo y cobrar sin perder el contexto del calendario.
- Trabajar con teclado en recepción y con tacto en móvil/tablet.
- Visualizar estado de sincronización y conflictos; no presentar una reserva como confirmada antes del commit.

No comprometer todavía drag-and-drop, realtime o un POS integral: validar primero el recorrido de recepción con la primera cancha.

## Odoo y puntos de venta

Reservas, precios de cancha, disponibilidad, cargos de renta y control de cobros deben pertenecer a Frontis. Odoo se evalúa como **integración opcional** para tiendas que lo justifiquen. Evitar dos fuentes de verdad para el mismo stock, ticket o pago. Investigar licenciamiento y restricciones de API según la edición de Odoo real del cliente antes de incluirlo en alcance.

## Validación mínima de la primera vertical

- Dos peticiones simultáneas sobre la misma cancha/intervalo: exactamente una confirmada.
- Reservas contiguas en intervalos semiabiertos: ambas permitidas.
- Canchas diferentes en el mismo intervalo: ambas permitidas.
- Organización ajena: no consulta ni crea reserva.
- Cambio de tarifa/configuración: reserva previa conserva condiciones aceptadas.
- Error de persistencia o pago: no deja una confirmación ficticia ni duplica cargo.
- Test real con PostgreSQL para exclusión y transacciones; tests unitarios solo no acreditan carrera.

Esas pruebas pertenecen a la primera vertical ejecutable; **no se ejecutaron en la fase documental**.

## Decisiones arquitectónicas aún por resolver

1. Ciclo de vida de reserva, hold, anticipo, cancelación, no-show y reembolso.
2. Políticas de periodicidad y conflictos.
3. Emisor y destino de cobros: plataforma versus cuenta del centro.
4. Identidad de usuarios, roles y cuentas invitadas.
5. SEO del portal público, topología de web/API y despliegue.
6. Alcance real del POS y relación con tiendas/Odoo.

Registrar ADR cuando se apruebe cada decisión duradera, no por cada respuesta o tarea.
