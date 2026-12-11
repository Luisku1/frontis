# Reservas, ocupación y operación de cancha

Estado: reglas de producto confirmadas y propuestas técnicas diferenciadas. No es un esquema implementado. La garantía física de exclusión está aceptada en [ADR 0001](../adr/0001-booking-exclusion.md).

## Vocabulario y autoridad

Una solicitud expresa intención; una ocupación adjudica capacidad; una visita registra uso real; un cargo expresa un importe debido. No son estados intercambiables. Las reservas directas, confirmaciones públicas, extensiones, ocurrencias recurrentes y bloqueos de mantenimiento compiten por el mismo tiempo de una cancha. La consulta previa mejora UX; la base de datos decide conflictos.

## Reglas confirmadas

- Una solicitud pública sin anticipo confirmado **no bloquea capacidad** y necesita aprobación del encargado. Se admiten varias solicitudes incompatibles.
- El interesado puede enlistarse para un horario. El encargado consulta los interesados, contacta y decide a quién confirmar si se libera capacidad; entrar a una lista no garantiza reserva. El orden de llegada será visible; la elección sigue siendo humana.
- El gestor puede apartar directamente a nombre de otra persona desde agenda o acción rápida (WhatsApp, teléfono, presencial). No obligar a recorrer un checkout ni exigir una solicitud de anticipo en esa captura; puede registrar un pago ya recibido o una reserva a cobrar. La excepción a una política obligatoria debe tener autoridad explícita; su detalle se acuerda antes de implementar.
- En solicitudes públicas, el gestor puede exigir adelanto para ese caso aunque la política normal no lo exija.
- Una reserva recurrente semanal permanece activa hasta cancelación, con pago por visita.
- Se puede extender la reserva si hay capacidad. El tiempo extra se cobra desde el final del intervalo originalmente acordado, no desde la hora real de inicio de juego. La tolerancia y redondeo son configurables.
- Un encargado autorizado puede cancelar y devolver un anticipo excepcionalmente, por ejemplo por cierre de emergencia. Registrar motivo, actor e impacto económico; devolver según [cuentas y pagos](accounts-payments.md).

## Configuración comercial

Se aprueba ofrecer opciones, no valores universales. Predeterminados por negocio y excepciones tipadas por cancha; ubicación y zona horaria pertenecen a sede. La tarifa/duración/incremento se definen para cada cancha.

| Política | Opciones |
| --- | --- |
| Anticipo público | Sin anticipo obligatorio (aprobación humana); monto fijo; porcentaje; pago completo |
| Cancelación | Plazo previo al inicio, devolución total/parcial, retención o decisión manual según condiciones; excepción autorizada |
| Duración reservable | Incrementos de 30 o 60 minutos según cancha; duración mínima configurable |
| Extensiones | Permitidas/deshabilitadas; tiempo exacto o bloques de 30/60 min; dirección de redondeo y tolerancia explícitas |
| Tarifa | Precio por cancha en MXN; franja diferenciada solo si el negocio la necesita |

Conservar tarifa, moneda y política acordadas en la reserva. Cambiar configuración futura no reescribe contratos confirmados. Definir explícitamente reglas de cambios de horario, nuevas condiciones y excepciones antes de aplicarlas.

## Flujo público y lista de espera

1. Consultar horarios; proporcionar nombre y contacto sin cuenta obligatoria. Mostrar condiciones y folio de seguimiento no predecible. Proteger consultas públicas y limitar abuso; los contactos son privados.
2. Si no existe capacidad confirmada, una solicitud queda pendiente sin bloquear. Si el horario está ocupado, ofrecer enlistarse sin garantía.
3. Bandeja del gestor: solicitudes ordenadas, detalles, contacto directo, aprobar/rechazar/pedir adelanto. Abrir WhatsApp o llamar no altera estado.
4. Confirmar adjudica intervalo de forma atómica. Si otra operación ya lo ocupó, responder conflicto; no confirmar silenciosamente. El resto puede permanecer en espera si así se eligió, no pierde ni gana capacidad por orden de llegada.
5. Cancelar/liberar capacidad permite revisar interesados y contactarlos; no promocionar automáticamente una solicitud ni cobrar a un interesado sin su acuerdo.

### Propuesta de confirmación con anticipo

Para el checkout integrado del MVP, retener capacidad solo cuando se inicia un intento de pago para un horario disponible (o una oferta válida del gestor). No retener por estar en lista de espera. La retención expira de forma persistida. Confirmar tras verificar el pago únicamente si la retención sigue válida y la política permite adjudicar automáticamente. Si llega tarde, no desplazar otra reserva: dejar el cobro pendiente de resolución/devolución. El plazo de retención, confirmación automática y reglas para una cancha físicamente ocupada están pendientes. Ver [cuentas y pagos](accounts-payments.md).

## Operación interna

Agenda por sede, cancha y día; distinguir pendiente, confirmada, en uso, fuera de servicio y saldo por cobrar. El último no es un estado de capacidad. Seleccionar hueco o acción rápida de nueva reserva; prellenar cancha y hora cuando se conoce. Capturar responsable y contacto útil, origen, duración, tarifa, notas opcionales y forma de cobro sin pasos innecesarios. Permitir teclado, ratón y tacto. Revalidar autoridad y disponibilidad al enviar; evitar doble envío y conservar borrador si falla.

## Visita, sobretiempo y extensión

Distinguir intervalo original, intervalo autorizado tras extensiones, inicio/fin reales y tiempo facturable. Toda extensión adquiere el tramo adicional dentro de la misma frontera de exclusión; conflicto deja la reserva anterior intacta. No existe derecho al siguiente intervalo por un temporizador.

**Propuesta de seguridad física:** una visita abierta que sobrepasa su fin obliga a verificar disponibilidad real antes de adjudicar el siguiente intervalo inmediato. No convertir una captura tardía en extensión retroactiva sobre una reserva ajena. Si se detecta sobretiempo sin registrar, separar aprobación de ocupación por el gestor de aceptación del cargo por el responsable cuando corresponda. Mantener la interpretación abierta hasta confirmar qué aprobación pidió el propietario. Un reloj continuo posterior requiere límite efectivo de cierre/capacidad, no un cronómetro en cliente.

El extra empieza en el fin originalmente reservado; acumular tiempo extra ya autorizado sin volver a cobrar minutos anteriores. La política define unidad de cobro, tolerancia y redondeo; una extensión facturada por bloque no implica ocupar automáticamente todo ese bloque si no se concedió. Liberar cancha no elimina deuda.

## Recurrencia indefinida

La serie conserva día semanal, hora local de sede y duración, sin fecha final obligatoria. Cada visita tiene una ocurrencia y su propia cuenta; cancelar una ocurrencia no cancela toda la serie. **Propuesta de implementación:** materializar ocurrencias hasta un horizonte móvil y proteger toda disponibilidad publicada dentro de él. No aceptar reservas por fuera del horizonte sin extender primero las ocurrencias pertinentes. La expansión/alta de series debe coordinarse para que ninguna ventana pública ignore una serie vigente. Si ya existe una reserva incompatible, informar el conflicto y exigir excepción explícita; nunca desplazarla. Renovar horizonte antes de ofrecer fechas adicionales, con reintentos idempotentes y señal de error. No generar infinitas filas.

## Cierre de emergencia

El gestor autorizado puede cerrar cancha/sede por siniestro. Registrar el bloqueo de capacidad y resolver reservas afectadas sin sobreventa; una cancelación excepcional no implica que el dinero ya se devolvió. Notificar/contactar al cliente; registrar motivo y devolución efectiva por separado. El alcance de cierre colectivo y su autorización exacta se valida antes de implementar.

## Decisiones pendientes que afectan diseño

- ¿Anticipo online verificado confirma automáticamente con retención vigente, o exige siempre decisión humana? Plazo de checkout/retención y expiración de solicitudes.
- ¿La aprobación ante sobretiempo no registrado se refiere al encargado confirmando disponibilidad física, al cliente responsable aceptando el cargo, o a ambos?
- Horizonte de publicación (propuesta inicial: 60 días), generación y resolución de ocurrencias incompatibles. Confirmar manejo de cancelación individual/serie y feriados.
- Permisos concretos para excepciones de anticipo y devolución; no-show, notificaciones y contacto.
- Límites de duración, redondeo, tolerancia y modo continuo: valores de negocio, no globales.

## Criterios de aceptación

- Solicitudes/espera no adjudican capacidad; confirmar dos solicitudes solapadas en paralelo produce un solo éxito.
- Reserva directa y pública compiten por la misma restricción; se preservan reservas contiguas y canchas distintas.
- Pago tardío no sobrevende; una retención expirada deja de bloquear mediante transición persistida.
- Extensión y alta concurrentes no pueden ganar ambas si se solapan; fallo conserva intervalo y cargos previos.
- Serie indefinida visible en todo el horizonte ofrecido; repetir generación no duplica ocurrencias y conflictos no eliminan reservas existentes.
- Cierre/cancelación libera o bloquea según operación autorizada, conserva historial y no inventa devolución.
- Acceso y datos privados aislados por tenant; pruebas PostgreSQL reales para exclusión y carreras, navegador para el recorrido y dispositivo físico cuando importe.
