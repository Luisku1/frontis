# Reservas, ocupación y operación de cancha

Contrato de reservas y alcance del piloto sintético. La implementación de la exclusión se describe en [ADR 0001](../adr/0001-booking-exclusion.md).

## Vocabulario y autoridad

Una solicitud expresa intención; una ocupación adjudica capacidad; una visita registra uso real; un cargo expresa un importe debido. No son estados intercambiables. Las reservas directas, confirmaciones públicas, extensiones, ocurrencias recurrentes y bloqueos de mantenimiento compiten por el mismo tiempo de una cancha. La consulta previa mejora UX; la base de datos decide conflictos.

## Reglas confirmadas

- Una solicitud pública sin anticipo confirmado **no bloquea capacidad** y necesita aprobación del encargado. Se admiten varias solicitudes incompatibles.
- El interesado puede enlistarse para un horario. El encargado consulta los interesados, contacta y decide a quién confirmar si se libera capacidad; entrar a una lista no garantiza reserva. El orden de llegada será visible; la elección sigue siendo humana.
- El gestor puede apartar directamente a nombre de otra persona desde la agenda por WhatsApp, teléfono o atención presencial. Puede registrar un pago ya recibido o una reserva a cobrar. Sólo el propietario puede dispensar un anticipo obligatorio con motivo.
- En solicitudes públicas, el gestor puede exigir adelanto para ese caso aunque la política normal no lo exija.
- Una reserva recurrente semanal permanece activa hasta cancelación, con pago por visita. Si una fecha ya tiene una reserva incompatible, conservarla y permitir que el dueño omita explícitamente esa ocurrencia; nunca desplazar la reserva existente.
- Se puede extender la reserva si hay capacidad. El tiempo extra se cobra desde el final del intervalo originalmente acordado, no desde la hora real de inicio de juego. La tolerancia y redondeo son configurables.
- Existe un flujo explícito de cierre de visita que confirma la entrega física de la cancha. Si no existe cierre y una reserva posterior depende de esa entrega, queda sujeta a confirmación del encargado. El reloj por sí solo no acredita disponibilidad física. Cierre de visita y liquidación de saldo son hechos distintos.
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
2. Una solicitud para un horario libre queda pendiente sin bloquearlo. Si está ocupado, se puede solicitar entrar en espera sin garantía. Si la disponibilidad cambia al enviar, actualizar los horarios y conservar los datos de contacto en memoria para una nueva elección explícita.
3. La bandeja ordena las solicitudes por llegada y comprueba la ocupación de todo el intervalo de cada solicitud en su fecha y cancha, independientemente del día visible en la agenda. Si está ocupado, oculta aprobar y pedir anticipo. Abrir WhatsApp o llamar no altera el estado.
4. Confirmar adjudica intervalo de forma atómica. Si otra operación ya lo ocupó, responder conflicto; no confirmar silenciosamente. El resto puede permanecer en espera si así se eligió, no pierde ni gana capacidad por orden de llegada.
5. Cancelar/liberar capacidad permite revisar interesados y contactarlos; no promocionar automáticamente una solicitud ni cobrar a un interesado sin su acuerdo.

### Confirmación con anticipo

Regla confirmada: el pago del anticipo verificado por Mercado Pago confirma automáticamente si la retención sigue válida, cubre las condiciones acordadas y no existe impedimento operativo ni conflicto. Sin anticipo verificado, la solicitud requiere decisión humana. No retener por estar en lista de espera.

En la simulación local una solicitud con anticipo solicitado permite iniciar checkout. Adquirir la retención y persistir su caducidad antes de crear la preferencia. Si falta entrega física, impedir iniciar el checkout afectado. Si el impedimento surge después o el pago llega tarde, registrar el dinero para resolución individual sin adjudicar capacidad. Ver [cuentas y pagos](accounts-payments.md).

## Operación interna

Agenda por sede, cancha y día; distinguir pendiente, confirmada, en uso, fuera de servicio y saldo por cobrar. El último no es un estado de capacidad. Seleccionar hueco o acción rápida de nueva reserva; prellenar cancha y hora cuando se conoce. Capturar responsable y contacto útil, origen, duración, tarifa, notas opcionales y forma de cobro sin pasos innecesarios. Permitir teclado, ratón y tacto. Revalidar autoridad y disponibilidad al enviar; evitar doble envío y conservar borrador si falla.

## Visita, sobretiempo y extensión

Distinguir intervalo original, intervalo autorizado tras extensiones, inicio/fin reales y tiempo facturable. Toda extensión adquiere el tramo adicional dentro de la misma frontera de exclusión; conflicto deja la reserva anterior intacta. No existe derecho al siguiente intervalo por un temporizador.

**Cierre operativo confirmado:** el gestor registra que la visita terminó y la cancha fue entregada. La visita abierta cuyo intervalo autorizado venció no acredita entrega. Una nueva reserva afectada queda sujeta a confirmación del encargado tras comprobar la cancha; no adquirir capacidad ficticia ni iniciar checkout de confirmación automática en esa condición.

El responsable constata la entrega al cerrar la visita anterior. Coordinar cierre, extensión y adjudicación bajo el bloqueo de cancha. Registrar el fin real, incluso si se produce tarde. Cualquier cargo por tiempo sin autorizar requiere resolución separada.

El extra empieza en el fin originalmente reservado. Acumular tiempo extra autorizado, descontar la tolerancia una sola vez y calcular al minuto o redondeando hacia arriba al bloque de 30 o 60 minutos. Se ocupa sólo el intervalo concedido. El piloto exige extensión explícita antes de que venza el turno y conserva las condiciones originales. Liberar cancha no elimina deuda.

## Recurrencia indefinida

La serie conserva día semanal, hora local de sede y duración, sin fecha final obligatoria. Cada visita tiene su propia cuenta. Renovar el horizonte antes de ofrecer fechas adicionales. Las excepciones son persistentes y los reintentos de generación no duplican visitas. Si hay conflicto, conservar la reserva anterior e informar de las fechas afectadas para decidir su omisión.

## Cierre de emergencia

Ante un siniestro, el gestor puede gestionar cancelaciones dentro de política y contactar al cliente. El propietario controla los bloqueos y las excepciones. Registrar por separado el motivo, las reservas afectadas y las devoluciones efectivas. El cierre colectivo de una sede queda pendiente.

## Alcance del piloto sintético

- El propietario administra las políticas y autoriza excepciones con motivo. Un gestor opera en su sede, puede cancelar un turno futuro sin pagos y registra cobros dentro de política. El propietario puede inhabilitar un intervalo libre, indicando motivo, y reabrirlo. Un bloqueo impide reservas, solicitudes y espera. Si hay reservas, resolverlas individualmente antes de bloquear.
- Se prueba un anticipo fijo en MXN por cancha, limitado a la renta. Contacto manual. Solicitudes y espera caducan al inicio del turno. Las condiciones se guardan al solicitar y se comprueba la compatibilidad horaria vigente antes de confirmar. Retención simulada de hasta 15 minutos, sujeta a [validación de proveedor](accounts-payments.md).
- Una visita vencida sin entrega afecta el turno en curso o inmediato de esa cancha. El piloto interpreta inmediato como el siguiente incremento configurado de la cancha. Conservar las confirmadas, indicar incidencia e impedir el inicio hasta constatar la entrega. Las fechas posteriores siguen abiertas.
- La [serie semanal](../../apps/api/src/application/series.ts) conserva su política de origen y genera cuentas por visita en los 60 días locales que empiezan hoy. Renovar al consultar o adjudicar, con unicidad por serie y fecha civil y conversión por zona IANA. No generar retrospectivamente turnos no publicados que ya empezaron. Horas locales inexistentes o ambiguas se rechazan. No se admiten dos compromisos semanales permanentes incompatibles.
- Se omiten fechas por conflicto o feriado sólo con selección explícita. Una cancelación individual mantiene la excepción. Cancelar la serie detiene nuevas visitas y cancela únicamente las confirmadas futuras sin movimientos. Las que tienen pagos requieren resolución individual. Conservar el pasado.

Los valores de prueba quedan separados de la política comercial. Faltan acordar no-show, condiciones definitivas de cancelación, modalidades adicionales de anticipo y excepciones de calendario fuera del horizonte.

## Criterios de aceptación

- Solicitudes/espera no adjudican capacidad; confirmar dos solicitudes solapadas en paralelo produce un solo éxito.
- Reserva directa y pública compiten por la misma restricción; se preservan reservas contiguas y canchas distintas.
- Pago verificado con retención vigente y sin impedimento confirma automáticamente; pago tardío no sobrevende. Una retención expirada deja de bloquear mediante transición persistida.
- Visita abierta vencida: solicitud posterior afectada no confirma automáticamente; tras cierre autorizado se puede reevaluar y confirmar si hay capacidad. Una reserva ya confirmada conserva su derecho y su entrega afectada se muestra como incidencia.
- Extensión y alta concurrentes no pueden ganar ambas si se solapan; fallo conserva intervalo y cargos previos.
- Serie indefinida visible en todo el horizonte ofrecido; repetir generación no duplica ocurrencias, omisión persiste y conflictos no eliminan reservas existentes.
- Cierre/cancelación libera o bloquea según operación autorizada, conserva historial y no inventa devolución.
- Acceso y datos privados aislados por tenant; pruebas PostgreSQL reales para exclusión y carreras, navegador para el recorrido y dispositivo físico cuando importe.
