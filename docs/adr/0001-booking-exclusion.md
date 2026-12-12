# ADR 0001 — Exclusión temporal por cancha

Estado: aceptado como decisión; implementación y validación pendientes.

## Contexto
Reservas, extensiones, recurrencias y bloqueos de mantenimiento compiten por capacidad. Consultar antes de insertar no evita carreras.

## Decisión
PostgreSQL protege toda ocupación efectiva mediante intervalos semiabiertos `[inicio, fin)` y una restricción de exclusión GiST por cancha. La consulta previa solo mejora UX. Todas las escrituras que adjudican capacidad participan en la misma frontera. Solicitudes no confirmadas no implican necesariamente ocupación: estados, retención y modelo físico se definen después.

## Alternativas
Consulta previa sola: insuficiente ante concurrencia. Slots discretos únicos: restringen duraciones variables. Bloqueos explícitos/serialización: pueden complementar operaciones compuestas; no sustituyen la restricción.

## Consecuencias
Ejemplo conceptual, no migración definitiva:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE court_occupancy
  ADD CONSTRAINT valid_interval CHECK (ends_at > starts_at),
  ADD CONSTRAINT no_overlap_per_court
  EXCLUDE USING gist (
    court_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  ) WHERE (blocks_capacity);
```

Modelo definitivo exige campos no nulos, fin posterior a inicio, identidad inequívoca de cancha y coherencia tenant/estado/capacidad. Si la identidad no es global, incluir tenant. No confiar en un booleano de capacidad del cliente. Liberar retenciones con cambio persistido, no predicado dependiente del reloj. Mapear conflicto a resultado de dominio.

## Validación
PostgreSQL real con conexiones independientes: dos altas incompatibles, exactamente una gana; contiguas y distintas canchas admitidas; mantenimiento vs reserva, extensión vs nueva reserva, cancelación/liberación y aislamiento por tenant. Verificar extensión y migración en entorno objetivo. No ejecutado.
