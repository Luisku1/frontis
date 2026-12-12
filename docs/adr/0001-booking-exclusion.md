# ADR 0001 — Exclusión temporal por cancha

Aceptado e implementado para PostgreSQL local. Validación de despliegue pendiente.

## Contexto
Reservas, extensiones, recurrencias y bloqueos de mantenimiento compiten por capacidad. Consultar antes de insertar no evita carreras.

## Decisión
PostgreSQL protege toda ocupación efectiva mediante intervalos semiabiertos `[inicio, fin)` y una restricción de exclusión GiST por cancha. La consulta previa mejora la UX. Todas las escrituras que adjudican capacidad participan en la misma frontera. Las solicitudes viven aparte de las ocupaciones.

## Alternativas
Consulta previa sola: insuficiente ante concurrencia. Slots discretos únicos: restringen duraciones variables. Bloqueos explícitos/serialización: pueden complementar operaciones compuestas; no sustituyen la restricción.

## Consecuencias
La [migración de capacidad](../../apps/api/migrations/002_capacity.sql) usa UUID global de cancha, clave compuesta de organización y cancha, extremos finitos obligatorios y fin posterior al inicio. `court_capacity` protege `confirmed`, `active`, `closed`, `block` y `hold`. Cerrar registra entrega y conserva el intervalo histórico. Cancelar o expirar libera la capacidad. Las lecturas filtran retenciones vencidas y las adquisiciones persisten su expiración antes de adjudicar. Las operaciones compuestas bloquean primero la fila de cancha. El transporte traduce 23P01 a HTTP 409.

## Validación
Las [pruebas de negocio](../../apps/api/test) ejercitan altas simultáneas, contigüidad, canchas distintas, mantenimiento, extensiones, pagos tardíos, series y aislamiento con PostgreSQL. La sonda H0 verifica por separado la espera entre conexiones y el SQLSTATE de exclusión. Verificar la extensión y las migraciones en cada entorno objetivo.
