# Frontis — Cimentación arquitectónica

Dirección y límites, no instalación de paquetes. Las reglas comerciales viven en [reservas](../domain/reservations.md) y [cuentas y pagos](../domain/accounts-payments.md). La garantía PostgreSQL está aceptada en [ADR 0001](../adr/0001-booking-exclusion.md).

## Stack de referencia

| Componente | Decisión / candidato |
| --- | --- |
| Web | React, Vite, TypeScript y TanStack Query para datos remotos compartidos. El borrador permanece en el formulario |
| API | Node.js, TypeScript estricto y Fastify |
| Persistencia | PostgreSQL con pg y Drizzle para lecturas y escrituras tipadas de capacidad. SQL explícito para migraciones, transacciones, vistas y restricciones nativas |
| Autenticación | Better Auth gestiona credenciales y sesiones. Frontis administra membresías, permisos e invitaciones |
| Repositorio | Monolito modular; web/API pueden convivir en un repo, sin Turborepo obligatorio |
| Pagos | Mercado Pago Checkout Pro mediante Preferences, con [alcance local y validación pendiente](../domain/accounts-payments.md) |
| Diferidos | Redis, BullMQ, realtime, Odoo, Expo, microservicios, runtime de asistentes propios y paquetes compartidos prematuros |

Dos workspaces npm y un lockfile fijan la instalación. Desarrollo inicia Vite y Fastify en loopback. El proxy expone las sondas y `/api/` bajo el mismo origen. Las escrituras del navegador requieren JSON y Origin válido. El webhook tiene su propia autenticación. El proceso de aplicación usa el rol limitado de su base. La [guía de validación](../engineering/validation.md) detalla la separación entre sonda, migrador, aplicación y pruebas.

En [Dokploy](../engineering/validation.md#despliegue-de-prueba-en-dokploy), Fastify sirve los archivos compilados y la API bajo un único origen. El tráfico HTTPS llega por un salto de proxy. Solo el migrador tiene la clave administrativa de PostgreSQL además del propio servidor de base de datos. La aplicación recibe la clave del rol limitado y un secreto de sesión independiente. El inicializador genera las claves una vez en volúmenes privados.

El alta inicial usa fixtures en desarrollo y un comando privado de un solo uso en el despliegue de prueba. No hay registro abierto ni dos modelos de organización. Un propietario puede crear una organización, administrar sedes y canchas e invitar gestores para una sede por negocio. Las invitaciones duran 24 horas, se guarda su hash y al renovarlas se invalida el enlace anterior. El correo existente exige su contraseña. Cada operación protegida verifica membresía y alcance, con cookies HttpOnly, sin caché de sesión. Revocar elimina la membresía e invalida las sesiones del gestor. La recuperación de credenciales y entrega externa de invitaciones quedan fuera del entorno local.

Los comandos operativos usan una clave UUID, firma de los datos y resultado guardado en la misma transacción. Ante incertidumbre el formulario conserva la clave y el cuerpo para repetir exactamente la operación. Al recargar sólo queda un aviso en la pestaña. Consultar el estado antes de una nueva captura. El folio público es un secreto de acceso de alta entropía en el fragmento del enlace. Se consulta por POST, sin contacto personal en la respuesta ni en los logs. Los límites por IP son locales al proceso.

## Dependencias

```text
UI -> contrato HTTP -> controller/route -> caso de uso
                                           |-> reglas de dominio
                                           |-> persistencia / transacción
                                           |-> adaptador externo, fuera de la transacción
```

El transporte interpreta y valida entradas; el caso de uso aplica autorización efectiva y coordina la operación. Las reglas de dominio no dependen de HTTP, React ni SDK del proveedor. Los servicios no importan controladores; módulos se comunican por operaciones públicas, no por detalles internos. UI no decide dinero ni autorización. Reutilizar componentes y contratos sin un framework CRUD universal ni cinco capas para una lectura sencilla.

El [control de arquitectura](../../scripts/architecture.ts) recorre fuentes TypeScript de `apps/*/src` y `packages/*/src` incluidas en el tsconfig raíz. Resuelve rutas y alias con TypeScript, incluyendo imports de tipos, reexportaciones, `require` e imports dinámicos literales. Rechaza referencias sin resolver e imports calculados. Omite estilos CSS. Sigue dependencias locales transitivas. Las carpetas `application`, `services` y `domain` no pueden depender de HTTP, rutas o controladores. `domain` tampoco puede depender de `infrastructure`, `infra`, React o los drivers reconocidos. Mantener las capas bajo esas convenciones. Los alias de TypeScript no configuran por sí solos la resolución en Node.

La [prueba estructural](../../scripts/architecture.test.ts) acredita las prohibiciones mediante fixtures. El scaffold aún no contiene módulos de negocio. Al incorporarlos, comprobar los consumidores reales, las rutas de ejecución y las interfaces públicas. El análisis estático no demuestra aislamiento de datos ni la semántica de código arbitrario.

## Invariantes transversales

- **I-TENANT-01:** el servidor deriva contexto efectivo de identidad y membresía, verifica pertenencia de sede/cancha/reserva/cuenta y referencias relacionadas. Un ID o rol aportado por cliente no otorga autoridad. Restricciones y claves foráneas refuerzan integridad tenant. Rutas públicas exponen datos mínimos, no contactos ajenos.
- **I-BOOK-01:** toda adjudicación efectiva comparte la restricción de exclusión PostgreSQL. Intervalos semiabiertos, fin posterior a inicio, identidad inequívoca por cancha; mantenimiento, alta, extensión y ocurrencias compiten por la misma capacidad. Solicitudes sin retención no ocupan.
- **I-BOOK-02:** horizonte recurrente coherente con disponibilidad publicada; materialización idempotente, conflicto explícito, no reservas invisibles.
- **I-BOOK-03:** extensión no concede capacidad por reloj ni invade una reserva existente. Distinguir horario autorizado y uso físico; conservar el intervalo anterior si la escritura falla. El cierre operativo acredita entrega; la falta de cierre en una visita vencida deja sujeta a confirmación la siguiente adjudicación afectada, conforme al [contrato de reservas](../domain/reservations.md). La exclusión SQL no detecta presencia física: coordinar esa decisión y cierre por cancha, sin degradar reservas ya confirmadas.
- **I-CONF-01:** políticas tipadas y vigencia. Guardar condiciones aceptadas y permitir cambios solo por actores autorizados.
- **I-PAY-01:** importes exactos, autoridad del servidor, correlación y aplicación única del efecto. Idempotencia en comandos reintentables y eventos externos. Separar pago, deuda y ocupación. No mantener transacción abierta mientras se consulta al proveedor.
- **I-SESSION-01:** sesión y alcance capturado por operación; cambio de sede/identidad no debe mezclar datos, borradores ni resultados. No inventar logout, recuperación o revocación propios sin evaluar auth.

Los casos de uso que afectan varios dominios deben tener una frontera explícita para efectos inseparables. No universalizar transacciones/receipts ni adoptar event sourcing. Persistir instantes UTC, zona IANA de sede para reglas locales y recurrencia; no sumar semanas UTC para sustituir horario local.

## UX y lectura/escritura

Agenda y captura operativa primero. Separar estado remoto de formularios/borradores. La UI puede indicar solicitud en curso, pero no afirmar reserva confirmada antes de resultado del servidor. Ante respuesta incierta, consultar estado usando identidad estable antes de reenviar un comando que puede duplicar efectos. No incorporar una cola offline ni todo el protocolo V2 de PioApp de antemano.

Navegador real para flujos críticos; tacto, teclado, accesibilidad y continuidad del contexto. No sustituir QA física por jsdom. Consultar guía web especializada para necesidades reales de plataforma y compatibilidad; no instalar Skills externas globalmente por rutina.

## Asistente de gestión de producto (futuro)

No confundir el asistente operativo del negocio con los agentes de desarrollo. Diseñar casos de uso reutilizables para que una futura API de herramientas sirva al titular, con autoridad del servidor y los mismos invariantes que la UI. Las herramientas pueden consultar agenda y solicitudes, preparar una reserva o extensión, calcular cotización y, con autorización explícita, confirmar/cancelar. Credenciales por titular/tenant, revocables, alcance y ambiente identificados; revalidar permisos en cada llamada y auditar actor, operación y resultado.

Primera capacidad futura: lectura y preparación de acciones; cualquier escritura sensible requiere una política de confirmación humana y autorización del dominio. No exponer SQL, una API administrativa genérica, secretos, bypass de espera o acceso cruzado. El modelo no decide disponibilidad, valida pagos ni asigna privilegios. Versionar contratos de herramientas cuando existan. No crear MCP, runtime, orquestador ni integración con IA para el MVP por anticipación.

## Inventario y hardware

Cuando haya una necesidad real, evaluar patrones reutilizables de PioApp (movimientos trazables, precios históricos, ajustes, idempotencia), no copiar Mongoose ni mutaciones V2. Mantener propiedad de cada saldo/stock/ticket, evitar doble fuente de verdad con Odoo. Adaptadores de hardware separados del dominio, integración según equipo real.

## Verificación

Los criterios del dominio y [validación](../engineering/validation.md) gobiernan evidencia. Las pruebas unitarias no acreditan exclusión PostgreSQL ni pagos reales. Aislamiento por tenant, restricciones y carreras requieren integración real pertinente. No declarar soporte productivo por documentación o por el checker de enlaces.
