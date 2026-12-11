# Frontis — Producto y dominio

## Visión

SaaS para dueños y operadores de centros deportivos: disponibilidad, reservas, renta, cuentas y operación diaria desde web responsive. Frontis aloja páginas públicas de cada negocio y monetiza mediante suscripción mensual. Posteriormente, los jugadores podrán descubrir canchas y organizar partidos. Los prospectos tienen configuraciones distintas de frontón, squash y frontball; sus procedimientos reales necesitan validación.

## Requisitos confirmados

- Exclusión de ocupaciones incompatibles por cancha incluso bajo concurrencia, respaldada por PostgreSQL e intervalos temporales.
- Gestión multidispositivo: agenda, reservas directas desde recepción para solicitudes externas (teléfono, WhatsApp, presencial), solicitudes públicas y cobros.
- Reserva pública sin exigir cuenta de jugador. Sin anticipo confirmado, necesita aprobación de un encargado. Este puede exigir adelanto en una solicitud concreta, aun si la política ordinaria no lo pide.
- Configuración por negocio/sede/cancha: ubicación, horarios, tarifas, duración (incluidas medias horas), cancelación y anticipo.
- Horario recurrente semanal; se paga cada visita, no una mensualidad de cancha.
- Extender uso cuando la capacidad lo permite. Configurar facturación de sobretiempo por minuto, media hora u hora; falta cerrar redondeo y modo de tiempo continuo.
- Una cuenta por visita/reserva con un responsable, renta, extensiones y eventualmente consumos. Sin conciliación de deuda por jugador.
- El negocio recibe los fondos directamente. El gestor verifica y registra pagos externos (p. ej. Mercado Pago, transferencia, efectivo). Frontis no centraliza fondos ni cobra comisión inicial. Checkout integrado sigue como capacidad separada por priorizar.
- POS/inventario según necesidad; evaluar aprendizajes de PioApp, hardware y Odoo sin comprometer una integración.

## Personas y dominios

Propietario configura y supervisa. Recepción/caja gestiona reservas, solicitudes, extensiones y cobros según permisos. Cliente responsable solicita con contacto y paga la cuenta. Jugador participa sin deuda individual. Administración Frontis gestiona suscripción y soporte sin acceso irrestricto por defecto. Matriz de permisos pendiente.

| Dominio | Responsabilidad |
| --- | --- |
| Identidad y membresía | Usuarios, acceso a organización/sede |
| Sedes y canchas | Ubicación, horarios base, recurso físico |
| Políticas y precios | Condiciones vigentes y aplicadas |
| Reservas y ocupación | Solicitudes, confirmación, bloqueos, recurrencias y extensiones |
| Cuentas y cargos | Renta, extras y consumos; un responsable |
| Pagos | Abonos manuales o verificados por proveedor, correcciones y devoluciones |
| POS e inventario | Ventas, existencias, caja y movimientos trazables cuando entren en alcance |

## Configuraciones candidatas (por validar)

Valores por defecto del negocio y excepciones por cancha. Ubicación/zona horaria pertenecen a sede, tarifa/duración/incremento a cancha. Exigir anticipo por caso no autoriza reducir un requisito obligatorio sin permiso explícito.

| Política | Opciones propuestas |
| --- | --- |
| Anticipo | Ninguno (aprobación humana), fijo, porcentaje o pago completo |
| Confirmación | Manual sin pago confirmado; automática tras verificación solo si se acuerda y habilita |
| Cancelación | Plazo antes del inicio, devolución total/parcial o retención del adelanto, excepción autorizada con motivo |
| Reserva | Duración mínima e incrementos de inicio/duración, p. ej. 30 o 60 min |
| Tiempo extra | Permitir/deshabilitar; minuto exacto o bloques de 30/60 min; dirección de redondeo y tolerancia explícitas |
| Dinero | MXN; precisión de centavos incluso cuando la tarifa sea entera |

Guardar condiciones acordadas; cambios posteriores de políticas no reescriben reservas confirmadas.

## Recorridos

### Reserva directa del gestor
Desde agenda o acción rápida: seleccionar cancha/intervalo, responsable existente o nuevo, contacto, origen, tarifa, anticipo y notas opcionales. Registrar confirmación o pendiente según política. La aprobación por gestor no elude un anticipo obligatorio. Un conflicto no adjudica capacidad.

### Solicitud pública
Consultar horarios, nombre, teléfono y condiciones. Enviar solicitud con folio y estado pendiente cuando no exista anticipo confirmado. Bandeja del encargado con contacto restringido y acciones aprobar, rechazar o pedir adelanto; llamar o abrir WhatsApp es una ayuda, no confirmación del sistema. Comunicar decisión al cliente por medio acordado. Confirmar verifica exclusión. Seguimiento mediante referencia no predecible y controles de abuso; sin cuenta obligatoria. No exponer contactos a otros clientes/tenants.

### Visita y extensión
Registrar inicio/fin real, ocupación autorizada y tiempo facturable como conceptos distintos. Extensión explícita transaccional cuando hay capacidad. Reloj continuo candidato: requiere límite efectivo de disponibilidad/cierre y protección ante solicitudes simultáneas. No basta un temporizador del navegador. Liberar cancha no elimina deuda.

### Recurrencia
Una serie semanal genera ocupaciones con horizonte explícito, conflicto y excepciones; cada visita tiene su cuenta. No bloquear indefinidamente mediante una regla invisible a disponibilidad.

## Decisiones pendientes

| Prioridad | Decisión |
| --- | --- |
| P0 | ¿Solicitud sin adelanto no vinculante o bloqueo temporal? Plazo de expiración. |
| P0 | ¿Anticipo verificado confirma automáticamente o siempre decide el encargado? Medio de comunicación al cliente. |
| P0 | Cancelación, devolución/retención, no-show y autoridad de excepciones. |
| P0 | Horarios/duraciones del piloto, permisos y autenticación del personal. |
| P1 | Extensión explícita vs continua, tolerancia, redondeo y límite de ocupación. |
| P1 | Recurrencia: horizonte, renovación, conflicto y cancelación de visita/serie. |
| P1 | Momento del checkout integrado frente a solicitud pública y registro manual. |
| P2 | POS, caja, inventario, hardware, Odoo, facturación, marketplace y SEO. |

No inventar reglas productivas. Prototipos pueden usar fixtures expresamente provisionales. Fuera del compromiso inicial: reparto por jugador, ERP integral, sincronización Odoo, contabilidad fiscal, móvil nativo, offline completo y marketplace.
