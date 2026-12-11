# Harness y validación

Objetivo: que un agente encuentre el contexto correcto, modifique una unidad pequeña y compruebe su resultado sin multiplicar procesos. Este documento describe controles existentes y siguientes controles cuando exista código, no autoriza despliegues ni una suite por cada tarea.

## Control disponible

Desde la raíz (Node.js 22 y Git):

```sh
node scripts/check-docs.mjs
node --test scripts/check-docs.test.mjs
```

El primer comando revisa destinos relativos de enlaces Markdown inline en archivos versionados o nuevos no ignorados; omite enlaces remotos, anclas y ejemplos en bloques de código. No es un parser Markdown general ni comprueba anchors, contenido o vigencia semántica. El segundo prueba el verificador con fixtures desechables. Código de salida 0 = PASS; 1 = enlaces rotos; 2 = impedimento/ausencia de enlaces comprobados. No ejecutarlo por una modificación de color si no cambió documentación. No instalar dependencias para esta comprobación.

## Selección por impacto

| Cambio | Evidencia pertinente |
| --- | --- |
| Documentación | Enlaces y revisión semántica del contrato afectado |
| UI local | Recorrido afectado, consumidores, lint/build según cambio; navegador cuando depende de renderizado o interacción |
| Regla de dominio | Regresión representativa y casos límite, contrato actualizado |
| Identidad/tenancy | Casos permitidos y denegados, recurso ajeno y rutas/operaciones que lo consumen |
| Ocupación/recurrencia/extensión | PostgreSQL real, conexiones independientes, restricciones, rollback y conflictos |
| Dinero y checkout | Importes exactos, reintento, firma/estado, pago tardío y no doble efecto; sandbox de proveedor cuando corresponda |
| Cambios estructurales/configuración | Lint/imports, pruebas de consumidores; suite de paquete o completa si no se acota riesgo |
| Harness/Skill | Comportamiento de la herramienta y tarea representativa que muestre mejora; no reevaluar agente por cada PR |

Mocks y emulación no acreditan las garantías del sistema externo o dispositivo físico. Evitar duplicar casos que prueban la misma garantía; conservar casos de accesibilidad, teclado o continuidad cuando protegen una operación.

## Evidencia y cierre

En el handoff registrar revisión/base+diff, entorno/runtime, comandos, alcance, resultado y omisiones. PASS = ejecutado y aprobado para ese alcance; FAIL = ejecutado con incumplimiento; NOT RUN = no ejecutado; BLOCKED = prerrequisito concreto impide la comprobación. No aprobar un gate sin casos. Reutilizar evidencia si entradas pertinentes siguen iguales; después de integrar ramas validar interacciones nuevas, no solo último commit. No repetir toda la suite entre implementación/revisión/deploy sin causa. La evidencia de un build no acredita otro digest.

El repositorio mantiene contratos actuales; logs, prompts, planes temporales y resultados detallados van en PR/handoff o fuera del repo. No pedir actualizaciones por cambios visuales triviales; aplicar AGENTS.md. Los artefactos de un piloto de agente son distintos de los tests de aplicación.

## Próximos controles, aún no implementados

Con F1: fijar runtime y dependencias (lockfile), datos sintéticos y PostgreSQL desechable sin credenciales de negocio. Definir comandos reproducibles de tipos, lint, tests focales, integración y build. Aplicar regla real de dependencias de [arquitectura](../architecture/foundation.md) una vez existan módulos; verificar caso permitido y prohibido. No simular un PASS por falta de aplicación.

Con publicación: mantener la validación focal en desarrollo y gates de integración/release acordados. Separar evidencia local, revisión del candidato, artefacto inmutable, QA y autorización de despliegue. Aún no existe CI/CD de aplicación configurado por esta entrega.

Con evolución: observar errores repetidos (búsqueda de contexto, dependencia indebida, omisión de test, pérdida de borrador). Si se puede impedir con restricción ejecutable, preferirla a más texto. Si existe procedimiento especializado repetible con disparadores claros, evaluar Skill; si es conocimiento, conservarlo en contrato. Medir aceptación funcional, regresiones escapadas, intervenciones y tiempo hasta resultado correcto, no número de agentes/tokens. Empezar con una tarea representativa y revisar resultado; no crear catálogo de evals ni orquestador por defecto.

## Referencia de diseño

Se adopta el aprendizaje de PioApp sobre fuentes designadas, límites de Skills, testing por impacto, recuperación e identidad de artefactos; no se trasplantan sus contratos financieros o V2. En particular, los límites de comprobación son más importantes que acumular resultados verdes.
