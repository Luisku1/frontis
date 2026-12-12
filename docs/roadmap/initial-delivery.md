# Frontis — Encargo inicial: H0 y Bloque A

Estado: plan de ejecución propuesto por la dirección técnica, 2026-12-11. Encargo versionado por solicitud expresa del propietario, no diario de trabajo. H0 se ejecuta primero; Bloque A requiere autorización posterior. Al cerrar el programa, conservar decisiones duraderas en sus fuentes y retirar este encargo de la navegación activa; Git conserva el histórico. No copiar este plan a AGENTS.md ni actualizarlo por cada tarea.

## 1. Objetivo y autoridad

Entregar primero un harness mínimo ejecutable y verificable. Después, un candidato local de Frontis que permita configurar negocios y canchas, operar agenda, confirmar reservas internas/públicas, manejar solicitudes/espera, probar checkout Mercado Pago, cerrar visitas, extender tiempo, calcular cuentas y crear recurrencias semanales sin solapamientos. El bloque termina en un candidato integrado, no en un lanzamiento ni en una implementación de todo Frontis.

Fuente de autoridad: [mapa del repo](../../README.md), [instrucciones](../../AGENTS.md), [producto](../product/context.md), [reservas](../domain/reservations.md), [cuentas/pagos](../domain/accounts-payments.md), [arquitectura](../architecture/foundation.md), [ADR 0001](../adr/0001-booking-exclusion.md) y [validación](../engineering/validation.md). Si hay contradicción, resolverla explícitamente con el propietario, no modificar el requisito para completar el plan.

El agente principal dirige y ejecuta. Modo de análisis/codiseño para decisiones materiales; modo de implementación para unidades autorizadas; revisión propia y revisión independiente en gates. Ultra es la configuración solicitada por el propietario, no una garantía de calidad ni una orden de usar muchos agentes. Si la herramienta permite delegar, un subagente es opcional para una investigación/revisión realmente independiente (p. ej., concurrencia o API de Mercado Pago), con entregable y acceso acotados. No delegación recursiva ni varios escritores sobre el mismo archivo. Integrar y verificar el resultado conjunto. No construir un orquestador.

Trabajar en una rama/worktree propios basados en la revisión de cimentación seleccionada, sin perder trabajo ajeno. El PR de cimentación puede permanecer abierto. Reportar base y HEAD, conservar unidades revisables; commits locales coherentes permitidos para separar harness/producto y reproducir resultados dentro de la tarea. No push, merge, modificación de main, despliegue, creación de servicios externos de pago, cargo real ni migración fuera del entorno local desechable sin autorización explícita. Puede instalar dependencias de proyecto y arrancar recursos locales de prueba con permiso aplicable; no elevar permisos globales, tocar PioApp/VPS ni usar credenciales/datos reales. Si falta acceso, reportar.

## 2. Secuencia y gates

| Hito | Resultado | Autoridad |
| --- | --- | --- |
| H0 | Entorno reproducible y controles ejecutables, demostración de mejora controlada | Primera tarea autorizable |
| G0 | Revisión independiente del harness, stack y decisiones abiertas; aceptación o correcciones | Propietario/dirección técnica; parada obligatoria |
| A1 | Identidad, tenancy, configuración y reserva interna real | Solo tras G0 y autorización explícita del Bloque A |
| A2 | Solicitud pública, lista de espera, aprobación y cierre operativo | Depende de A1 |
| A3 | Cuenta, pagos manuales, extensión y cálculo informativo | Depende de A1/A2 en sus contratos comunes |
| A4 | Checkout Mercado Pago, retención, webhook, resolución y devoluciones | Depende de A2/A3 y prueba de proveedor |
| A5 | Recurrencia semanal, excepciones e integración de recorridos | Depende de frontera estable de ocupación y cuenta |
| G1 | Revisión integrada del candidato local; lista de límites de piloto | Detenerse, no desplegar |

Se permite reordenar A2/A3/A4/A5 si no se viola una dependencia y se justifica en el handoff. No convertir el programa en una sola modificación masiva. Cada unidad deja código arrancable o una dependencia explícita; si una garantía obligatoria está BLOCKED, no aprobarla ni ocultarla al integrar otras unidades independientes. No ejecutar ningún A antes de G0. Un archivo editado, resultado PASS o aprobación de otro agente no sustituye la autorización del propietario.

## 3. H0 — Primera misión: construir el harness, no funcionalidades

### H0.1 Reconocimiento y decisiones locales

- Verificar estado Git, runtime, gestor de paquetes, Docker/PostgreSQL local, navegador, red y recursos disponibles; no inspeccionar secretos ni otros proyectos.
- Evaluar y proponer stack mínimo: TypeScript, React/Vite, Node/Fastify, PostgreSQL/Drizzle, Better Auth como primera opción y TanStack Query cuando exista estado remoto. Usar monorepo sencillo y un solo gestor/lockfile; npm workspaces es opción suficiente, pnpm si existe razón. Elegir versiones estables compatibles y fijarlas; no adoptar framework adicional por anticipación. Para auth comparar plugin de organizaciones con membresía propia (una autoridad); no inventar un sistema de credenciales. Registrar propuesta y evidencia de compatibilidad, llevar decisiones materiales a G0. Si se usan candidatos en un scaffold H0, son reversibles hasta esa aprobación; no implementar lógica de autorización productiva todavía.
- Identificar las preguntas de G0 sin reabrir acuerdos (Mercado Pago, roles, PostgreSQL, solicitud no bloqueante y recurrencia). Los datos del piloto serán sintéticos; no usar valores comerciales reales inventados.

### H0.2 Entorno ejecutable

Crear únicamente el esqueleto suficiente para probar herramientas: web React con página mínima de estado, API con health/readiness diferenciados y conexión local, configuración TypeScript estricta, lockfiles, instrucciones desde clon limpio, variables de entorno de ejemplo sin secretos. Elegir un runtime Node LTS compatible y fijar versión exacta. Preparar PostgreSQL desechable con versión fijada y nombre/puerto propios; migraciones y fixtures seguros, validación de destino antes de limpiar recursos. No conectar a una base de PioApp ni a una base de cliente. Probar un ejercicio mínimo temporal de migración/rollback y exclusión de rangos con dos conexiones independientes; la fixture no constituye esquema productivo ni prueba de reservas de negocio. No crear modelos de toda la aplicación, autenticación de producción, pantallas definitivas ni pagos durante H0.

H0 debe proporcionar comandos reales y documentados desde raíz para instalación reproducible, iniciar/parar entorno local, desarrollo, build, lint/tipos, prueba focal/unidad, integración PostgreSQL, arquitectura y documentación. Nombres sugeridos: dev, build, lint, typecheck, test, test:integration, check:architecture, check:docs; adaptar al tooling elegido. Un comando de integración obligatorio debe fallar/no aprobar si no ejecuta casos o faltan prerrequisitos. Usar herramientas nativas, no otro runner global ni selector complejo. Un check de docs se ejecuta solo cuando corresponda. Recomendar CI/gates de merge proporcionales en G0; no exigir publicación remota ni duplicar pruebas por rutina. Ninguna configuración de publicación/deploy en H0.

### H0.3 Restricciones y feedback

- Aplicar límite de dependencias ejecutable según [arquitectura](../architecture/foundation.md): application/domain no importa HTTP/controller; domain no importa infraestructura; alias resueltos. Usar lint o analizador nativo probado, no búsqueda textual frágil. Caso permitido y caso prohibido deben acreditar el check. Con módulos reales en A1, comprobarlos también; no afirmar enforcement productivo por fixtures solamente.
- Validar checker documental existente en el checkout y su prueba. Reusar, no reemplazar si cumple. Comprobar que una referencia ausente no puede aprobar.
- Health/readiness y logs útiles con correlación mínima, sin exponer datos personales. Evidencia de una ruta/entorno sano y de indisponibilidad (no inventar PASS).
- Preparar navegador de desarrollo local y prueba de humo web/API; captura desktop y móvil o bloqueo explícito. El mock no acredita integración, ni emulación prueba dispositivo físico.
- Mantener el [ciclo de mejora controlada](../engineering/validation.md#mejora-controlada-del-harness) como política estable; no construir software autónomo para reescribir su propio harness.

### H0.4 Demostración de automejora y control independiente

Primero congelar alcance, casos positivos/negativos y comandos de aceptación H0 en el handoff; conservar las pruebas/expectativas de esta sección. Ejecutar al menos dos pruebas de comportamiento del harness en copias/fixtures temporales:
1. Una dependencia prohibida se detecta y una permitida pasa; reparar la violación sin relajar la restricción.
2. Un impedimento real de contexto/entorno/verificación (ejemplo: integración sin PostgreSQL, referencia ausente o selección sin casos) produce señal útil, no un verde falso. Si se demuestra una deficiencia del harness, realizar una mejora mínima separada, con evidencia antes/después, regresión y reejecución de la tarea. Si los controles ya cubren el fallo, demostrarlo y no fabricar una mejora innecesaria.

No fabricar un defecto productivo, inventar métricas o sustituir la prueba por un resultado narrado. No autoaprobar cambios del criterio de aceptación ni aumentar autoridad del agente. Registrar problemas observados, clasificación, hipótesis, solución, resultado, límites y reversión. Máximo dos intentos de reparación del mismo mecanismo sin nueva evidencia, según política de validación. Un fallo de entorno o proveedor puede requerir intervención humana; no añadir herramientas para ocultarlo.

### G0 — Aceptación y parada

Entregar rama/base/HEAD y diff; versiones y dependencias; comandos para repetir instalación, arranque, checks y limpieza; resultado de pruebas en árbol exacto y errores no resueltos; muestra de UI mínima; explicación breve del grafo de dependencias y de la frontera de PostgreSQL; evaluación de auth y stack; evidencia de los dos ejercicios; lista de mejoras conservadas/rechazadas; riesgos, costo y alternativas. Incluir PASS/FAIL/NOT RUN/BLOCKED por alcance. Identificar claramente la distinción fixture de exclusión vs futura garantía de reservas.

Revisión independiente comprobará: reproducibilidad desde estado limpio; falta de secretos y ampliaciones de permisos; detección positiva/negativa; ausencia de éxito sin pruebas; límites de dependencia; señal ante indisponibilidad; calidad de evidencia y simplicidad. Puede inspeccionar diff y repetir selectivamente; no confiar solo en informe del implementador. Si no se puede ejecutar PostgreSQL o checks críticos, marcar G0 BLOCKED o pedir corrección; no saltar a A.

**DETENERSE en G0, incluso si todo pasa. No comenzar modelos/funciones de A1–A5 hasta que Luis autorice Bloque A después de esta revisión.**

## 4. Decisiones que se deben llevar a G0, no inventar en el producto

- Confirmadas: PostgreSQL/exclusión temporal, Mercado Pago, dos perfiles (propietario y gestor), solicitud sin anticipo no bloqueante, pago verificado confirma si retención válida y no hay impedimento, cierre operativo, omitir ocurrencia incompatible, recurrencia indefinida y pago por visita.
- Propuesta de permisos de MVP: propietario administra organización, sedes, canchas, políticas, membresías y finanzas; gestor solo sedes autorizadas, operación de agenda, solicitudes, cuentas, cierre/extension y pagos. Cambiar roles, configuración global o acceso a credenciales de cobro es del propietario. Excepciones de anticipo/cancelación/reembolso requieren acción autorizada con motivo; cerrar exactamente qué permite al gestor. No introducir más roles ni motor general de permisos.
- Propuestas iniciales para piloto sintético: horizonte público de 60 días; retención de checkout corta (p. ej., 15 min, sujeta a compatibilidad Mercado Pago y métodos de pago); horario, duración, precios y políticas de fixture no constituyen reglas comerciales. Solicitudes/espera caducan al dejar de ser operativamente útiles según política; nunca bloquean. Acordar expiración real y tratamiento de no-show antes de la unidad pertinente.
- Cierre físico: especificar qué intervalo inmediato queda afectado por visita vencida sin cierre, cómo se constata entrega, incidente sobre una reserva ya confirmada y qué sucede si se paga mientras aparece un impedimento. El contrato ya protege la reserva existente; no congelar todas las fechas futuras. Mantener capacidad temporal y uso real separados.
- Autenticación y onboarding: confirmar stack, autoridad de membresía, scope de gestor, alta de primer propietario/personal y recuperación; probar acceso cruzado y sesión revocada. Para público, folio/token no predecible sin cuenta obligatoria; decidir canal de comunicación (contacto manual inicial es opción) y límites de datos.
- Mercado Pago: proveedor decidido, modalidad alojada preferida, Orders vs Preferences según soporte real de vendedor OAuth/México, fondos directos sin comisión de Frontis y retenciones. Solicitar solo credenciales de prueba en entorno protegido cuando sea imprescindible y exista autorización; no compartir valores en chat/repo/logs. Si no hay cuenta/sandbox, A4 permanece sin verificación externa; no sustituir por proveedor ficticio ni afirmar cobro integrado listo.
- Extensión: política por cancha de unidad, tolerancia, sentido de redondeo, cargo desde fin original; cierre y cuenta no son el mismo estado. Mantener extensión explícita inicialmente, no un modo ilimitado de reloj. Resolver requisitos específicos de devoluciones y cancelación de serie/feriados cuando afecten A4/A5.
- No necesita esperar a que se decidan ERP/Odoo, marketplace, POS completo, app nativa, SEO avanzado ni asistente operativo.

Estas cuestiones pueden cerrarse con un codiseño breve antes de la unidad afectada. G0 debe marcar qué decisiones faltan y su impacto. No bloquear detalles locales que no cambian una regla material.

## 5. Bloque A — Alcance funcional tras autorización

### A1. Base de identidad y reserva interna (F1)

- Identidad de personal y sesión segura con librería acordada; dos perfiles y membresía por tenant/sede. Onboarding mínimo controlado/fixtures, sin signup que autoconcesa membresías. Configuración tipada de negocio/sede/cancha, zona IANA, horario, tarifa exacta, incrementos y condiciones.
- Modelo SQL y migraciones versionadas para capacidad efectiva según ADR 0001: campos no nulos, rango semiabierto, fin mayor al inicio, FK/identidad de tenant y cancha, exclusión GiST, estados coherentes. Todas las altas directas, bloqueos y futuras operaciones comparten la frontera; no almacenar intervalos que puedan evadirla.
- Casos de uso independientes de transporte, autorización y lectura; error estable de conflicto y respuesta tras commit. UI agenda responsive con datos sintéticos, selección de hueco o acción rápida, responsable/contacto/canal, confirmación, edición/cancelación mínima con conservación del histórico. Borrador y feedback ante fallo.
- Verificar PostgreSQL real con dos conexiones: exactamente una alta solapada gana, contiguas y canchas distintas pasan; cancelación libera y fallo no deja registro confirmado; tenant ajeno no lee/escribe, roles no se elevan y precios/políticas anteriores conservados. Navegador: configurar, reservar, consultar, cancelar; check de arquitectura en módulos reales.

### A2. Solicitud pública, espera y entrega operativa (núcleo F2)

- Página alojable por negocio, disponibilidad minimizada, invitado con contacto, condiciones y seguimiento seguro; solicitud pendiente sin adjudicar capacidad. Lista de espera para horario ocupado/no disponible, orden visible y decisión humana.
- Bandeja del gestor: detalles, contacto, pedir adelanto, aprobar/rechazar; confirmación vuelve a comprobar exclusión, autorización y entrega física cuando corresponda. Sin notificación automática/WhatsApp API en el bloque; enlace de contacto y seguimiento de estado, no confirmación por abrir chat.
- Inicio y cierre explícitos de visita. Visita vencida abierta, siguiente intervalo afectado sujeto a aprobación tras comprobar entrega; pago/fin de horario no cierran por sí solos. No alterar una reserva ya confirmada. Incidencia y bloqueo de entrega hasta cierre si corresponde.
- Pruebas: dos solicitudes simultáneas no ocupan; dos aprobaciones incompatibles solo una gana; espera no confirma ni cobra; enlace de seguimiento no revela contactos/tenant; cierre físico permite reevaluar, visita vencida impide confirmación automática de intervalo afectado y no cancela reservas existentes. UI responsive de ambos recorridos.

### A3. Cuenta, cobro manual y extensión (núcleo F3)

- Una cuenta por visita, responsable único, cargo de renta con snapshot, extensiones y saldo. Registro de anticipo/pago externo con actor, fecha, método, referencia e identidad estable para reintento; saldo y cierre de visita independientes. No borrar cobros, corregir con registro auditable. Calculadora informativa por centavos con resto determinista, sin subcuentas/tabla por jugador.
- Extender intervalo con misma exclusión transaccional, validar disponibilidad física/operativa y calcular extra desde fin original, según política exacta/30/60 minutos acordada. No duplicar minutos al repetir, no monetizar tiempo fuera de intervalo autorizado como extensión retroactiva; incidencias por separado. Cierre de visita y registro final del tiempo.
- Pruebas: cálculo de centavos/rounding y división exacta, pago repetido/resultado incierto no duplica, cambio de tarifa no reescribe, cierre no borra saldo, extensión vs reserva concurrente solo una gana; fallo conserva intervalo/cargo anterior. Operación visible en agenda/cuenta.
- Cierre excepcional de una cancha/reserva y registro de devolución pendiente/efectiva según permisos; no automatizar cancelación masiva ni contabilidad general.

### A4. Mercado Pago (F2)

- Spike documentado y revisado primero: escoger Orders/Preferences para Checkout Pro alojado según documentación oficial, MX, vinculación de vendedor, credenciales, fondos al negocio y no comisión de Frontis. Referencias en contrato de pagos. Evaluar métodos cuyo tiempo de aprobación sea compatible; deshabilitar en piloto métodos incompatibles antes que prometer capacidad. Registrar limitaciones, no introducir otra pasarela.
- Adaptador acotado; identidad estable de intento/operación, importe y moneda desde servidor, receptor fijo, referencia externa. Hold persistido dentro de misma exclusión, expiración y liberación segura coordinadas con proveedor. No mantener transacción SQL abierta en red. Proteger vinculación de cuenta/secretos/ambientes; usar prueba exclusivamente y no enviar credenciales al navegador.
- Webhook correspondiente a API elegida, autenticación/firma, consulta autorizada del recurso, correlación cuenta/moneda/importe/referencia, aplicación única, estados desordenados/duplicados y recuperación de resultado ambiguo. Retención vigente + requisitos + entrega física segura confirma automáticamente; pago tardío o impedimento conserva dinero y resolución sin adjudicar indebidamente. Devolución autorizada con resultado real, no cambiar estado para simularla. Diferenciar pago manual y proveedor.
- Tests locales reales de PostgreSQL y contratos del adaptador con dobles controlados (no son prueba de proveedor), simulaciones de eventos y carrera expiración/pago/otra reserva. Con autorización y credenciales de prueba ejecutar checkout sandbox con cuenta receptora verificada, webhook/consulta y devolución de prueba pertinente. Si faltan, reportar BLOCKED para garantía de proveedor, no completar A4 por un mock; permitir A5 independiente. No operar cuentas reales ni publicar endpoint público/túnel sin autorización.

### A5. Recurrencias y entrega integrada (núcleo F3)

- Serie semanal sin fecha fin obligatoria; día/hora local de sede, duración, cuenta por ocurrencia, pago por visita. Materializar hasta horizonte de disponibilidad acordado; proteger creación/renovación y ampliación concurrentes, unicidad de ocurrencia y excepciones persistidas. Mostrar conflictos y omisión explícita de fecha sin tocar reserva existente. Cancelar visita o serie hacia futuro conforme a regla; conservar historia y pagos. Usar reloj controlable para pruebas, no confiar en sumar semanas UTC.
- Tests reales de serie vs alta concurrente, reintento, omisión que no reaparece, extensión de horizonte antes de publicar y cancelación que no afecta historia. UX para crear/consultar/omitir serie y agenda.
- Ejecutar recorrido integrado con datos sintéticos de dos negocios y varias canchas: login/roles, configuración, reserva directa, solicitud/espera/aprobación, visita/cierre/extensión, cuenta y calculadora, anticipo checkout si está disponible, pago tardío no sobrevende, recurrencia y excepción. Revalidar interacciones nuevas entre unidades, no sumar resultados históricos para simular un global verde. Revisar frontend con teclado/tacto y viewport desktop/móvil, distinguir QA física. Construir y arrancar candidato con runtime fijado y migraciones reproducibles. Proteger accesos, datos y secretos; documentar límites de pilotaje.

## 6. Ciclo de trabajo por unidad (repetir A1–A5)

1. **Analizar:** leer contratos pertinentes, verificar base y consumidores, identificar invariantes, supuestos y riesgos. Si falta una decisión material, elevar solo esa decisión; continuar una unidad independiente si está autorizada.
2. **Planificar:** unidad observable, archivos/fronteras, aceptación verificable, prueba y fallback, riesgos y exclusiones. Plan breve externo al repo o handoff, no otro roadmap.
3. **Implementar:** mínimo completo, preferir patrones existentes; prueba de regresión cuando corresponda. No mezclar cambios de otras unidades ni abstraer consumidores hipotéticos.
4. **Verificar:** pruebas focales, reales cuando la garantía lo exige; ampliar por dependencias/riesgo. Revisar diff contra aceptación; no ajustar tests para poner todo verde.
5. **Revisar y corregir:** auto-revisión de la unidad, y revisión independiente si existe riesgo material o el gate la requiere. Clasificar bloqueantes vs opcionales, corregir bloqueantes y volver a verificar. Si aparece obstáculo del harness, aplicar ciclo de mejora controlada, separar diff y retomar; no iniciar una reescritura.
6. **Cerrar y continuar:** registrar árbol probado, comandos, evidencia, omisiones y documentación propietaria actualizada o no necesaria. Conservar cambio coherente y próximo paso. Si no hay avance verificable tras dos reparaciones del mismo bloqueo sin evidencia nueva, elevarlo en vez de insistir; no crear una ola de agentes.

Si hay cambio de contexto o sesión, recuperar estado desde rama, contratos y handoff; no reabrir auditoría general. Usar criterio de validación proporcional. No inventar aprobaciones; los agentes pueden proponer cambios de alcance, no autorizarlos.

## 7. G1 — Definition of Done del bloque

Entregar candidato local en rama identificable, diff y commits por unidad, comandos para repetir arranque/fixtures, demo de flujos y evidencias de cada garantía; matriz breve de alcance entregado vs pendiente (en handoff, no documentación duplicada), estado exacto de integración PostgreSQL, sandbox Mercado Pago, pruebas navegador, permisos y QA física. Mostrar decisiones arquitectónicas y cambios del harness con antes/después. Actualizar fuentes propietarias solo cuando cambien contratos; no roadmap por cada commit.

Criterio de aceptación: no reservas incompatibles, no acceso cruzado, no efectos financieros duplicados, solicitudes/espera no bloqueantes, cierre físico respetado, cuenta exacta, recurrencia/excepción coherente, UI utilizable y pruebas pertinentes realmente ejecutadas. Bloqueantes no se marcan PASS. Si sandbox o una garantía crítica no pudo verificarse, entregar candidato parcial y condición precisa para cerrarlo, sin afirmar MVP listo. Revisión independiente final y autorización humana de piloto/despliegue son actividades posteriores. Detenerse aquí aun si hay capacidad para más.

Fuera del bloque: ERP/Odoo e inventario general, venta de productos/POS completo, caja avanzada, facturación, suscripción automatizada de Frontis, marketplace social, asistente operativo/MCP, pagos por jugador, realtime/websockets, offline, app nativa, microservicios, colas genéricas, sobrearquitectura de permisos, promociones automáticas de espera, reloj continuo ilimitado y despliegue productivo. No iniciar F4 ni construir un sistema universal de harness.
