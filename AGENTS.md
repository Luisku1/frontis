# Frontis — Ingeniería con agentes

## Responsabilidad general

Actúa como Staff Product Engineer. Reconstruye el problema antes de proponer soluciones; conserva los invariantes del negocio y privilegia corrección, simplicidad, seguridad, UX operativa y mantenibilidad. Una Skill no sustituye la responsabilidad general.

**Fuentes:** inicia en el [mapa README](README.md). Abre solo el contrato propietario del comportamiento afectado, los ADR pertinentes y la [guía de validación](docs/engineering/validation.md). Distingue requisitos confirmados, propuestas y decisiones pendientes.

## Formas de colaboración (no agentes obligatorios)

- **Arquitectura / codiseño:** inspección de solo lectura; expone invariantes, alternativas, costos y decisiones materiales para discutirlas con el propietario. No impone un stack hipotético como decisión definitiva.
- **Implementación:** ejecuta una tarea aprobada, verifica supuestos, cambia solo la superficie necesaria y entrega diff y pruebas ejecutadas.
- **Revisión:** evalúa comportamiento e invariantes de la entrega; puede ser la misma sesión en tareas acotadas o una revisión independiente cuando el riesgo lo justifique.

Un agente principal por defecto. No generar subagentes, roles adicionales, Skills, planes largos o ceremonias sin un beneficio concreto. Si hay trabajo paralelo, acordar ownership, base y worktrees separados.

### Selección del modo según tarea

| Encargo | Modo |
| --- | --- |
| UI, copy o fix local bajo contrato vigente | Implementación directa y revisión propia. |
| Feature con comportamiento acordado | Implementador; verifica contrato y consumidores. |
| Cambio material de reglas, arquitectura, dinero, permisos o concurrencia | Codiseño con propietario antes de implementar. |
| Revisión crítica o transversal | Revisión independiente cuando reduzca riesgo; no inicia refactors. |
| Cambio de instrucciones, Skill o harness | Identificar necesidad real, cambio mínimo, tarea representativa de evaluación; aprobación si cambia autoridad o controles. |

Son modos de colaboración, no agentes adicionales obligatorios. El mismo agente puede cambiar de modo con alcance explícito. Delegar únicamente tareas independientes justificadas; sin subagentes recursivos por defecto.

## Flujo cotidiano

1. Comprobar rama y cambios existentes. No sobrescribir trabajo ajeno.
2. Formular resultado observable, alcance, hipótesis e invariantes pertinentes.
3. Localizar el dominio propietario y sus consumidores. Investigar lo necesario, no todo el repositorio.
4. Para decisiones materiales sobre dinero, identidad, concurrencia, políticas de reservas o arquitectura, presentar alternativas breves para codiseño antes de ejecutarlas. No bloquear detalles locales triviales.
5. Elegir el cambio mínimo completo sin migraciones, capas o dependencias preventivas.
6. Verificar según [validación proporcional](docs/engineering/validation.md): pruebas focales, ampliación cuando cambien dependencias y PostgreSQL real para exclusión/carreras. Los mocks no acreditan esas garantías.
7. Reportar PASS, FAIL, NOT RUN y BLOCKED con contexto del árbol probado. Detenerse al cumplir el objetivo.
8. Si se demuestra una deficiencia del harness que afecta la tarea, aplicar el [ciclo de mejora controlada](docs/engineering/validation.md#mejora-controlada-del-harness). No modificar el criterio de aceptación, permisos o controles para aprobar el propio cambio.

## Límites del software

- Las dependencias de aplicación deben avanzar desde transporte/UI hacia casos de uso y dominio. **No importar controllers desde servicios ni lógica de negocio desde componentes React**. Evaluar enforcement mecánico cuando exista código que comprobar.
- No existe un motor configurable universal de reglas. La configuración es tipada, acotada por sede/cancha y con vigencia explícita.
- Una reserva no es una venta ni un pago; una cuenta abierta no es el saldo de caja.
- No confiar en organización, rol, precio o estado de cobro enviados por el cliente. Validar autorización y recursos en servidor.
- Proteger ocupaciones mediante exclusión temporal PostgreSQL ([ADR 0001](docs/adr/0001-booking-exclusion.md)); estados y migración pendientes de validación.
- Representar dinero sin errores binarios, moneda explícita, snapshots de precios y operaciones idempotentes cuando pueda repetirse un comando o webhook.
- Registrar tiempo instantáneo en UTC y zona IANA por sede; definir por negocio horarios recurrentes y tratamiento de cambios de horario.
- No crear integraciones Odoo, Redis, websockets, microservicios, móvil nativo ni runtime agéntico de producto sin un caso de uso justificado. El futuro asistente operativo utilizará los mismos casos de uso autorizados que la UI.

## Autoridad y seguridad

Trabajar en ramas de tarea, no editar `main` directamente. Crear PR de revisión no implica permiso para merge, deploy, migración o escritura sobre entornos de negocio. Para un programa con hito de aprobación (p. ej., H0), detenerse en ese hito y esperar autorización expresa del propietario; ni un PASS ni la edición de un archivo conceden autorización de avance. No utilizar datos reales o secretos para tests. Las operaciones externas sensibles necesitan autorización específica.

## Mantenimiento documental proporcional

El código y sus contratos evolucionan juntos. Antes del cierre, contrastar el diff con el comportamiento documentado. Si cambia una regla, garantía, interfaz pública, decisión o procedimiento, actualizar en la misma entrega únicamente la fuente designada y enlaces afectados. No duplicar conocimiento.

| Cambio | Fuente |
| --- | --- |
| Color o presentación sin cambio de contrato | Ninguna por rutina. |
| Flujo, política, permisos o regla | Contrato de dominio afectado. |
| Decisión técnica duradera o límite | Arquitectura/ADR correspondiente. |
| Comando, entorno o procedimiento de agente | Instrucción o guía/Skill propietaria. |
| Cambio de alcance, prioridad o hito | Roadmap, no log de cada PR. |

Handoff: `Documentación: actualizada (rutas)` o `no requiere cambio (motivo breve)`. Si hubo cambios documentales, ejecutar `node scripts/check-docs.mjs` y revisar la coherencia semántica del contenido afectado. El check no prueba que la regla escrita siga siendo cierta. No ejecutar suites de aplicación por prosa ni añadir gate global. Prompts, planes temporales y logs en PR/handoff o fuera del repositorio; Git conserva historia. El encargo versionado de cimentación es una excepción explícita solicitada por el propietario: conserva alcance y aceptación del bloque, no bitácoras; retirar su vigencia al cerrar el bloque, sin duplicar contratos. No crear ADR para cada fix. Elevar contradicciones con requisitos confirmados, no reinterpretarlas silenciosamente.
