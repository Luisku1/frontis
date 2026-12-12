# Cuentas, cargos y pagos

Estado: comportamiento confirmado con propuestas de integración pendientes de validación. Complementa [reservas](reservations.md).

## Reglas confirmadas

- Una cuenta por visita/reserva y un responsable de pago; renta, extensiones y eventualmente consumos. Los jugadores no tienen subcuentas, saldos ni conciliación individual en el MVP.
- Calculadora informativa para dividir la cuenta entre participantes. No genera cargos, pagos ni reservas. Se liquida colectivamente ante el negocio, aunque pueda existir un anticipo y un saldo final.
- El negocio recibe los fondos directamente; suscripción Frontis independiente, sin comisión inicial.
- Registro manual de cobros externos comprobados por el operador (efectivo, transferencia, terminal/Mercado Pago). Checkout integrado con Mercado Pago, proveedor confirmado por el propietario, forma parte del MVP y no reemplaza cobros externos.

## Modelo conceptual y precisión

Separar obligación (cargo), cobro registrado o verificado (pago), saldo y devolución. Una reserva confirmada no implica que esté pagada; una devolución solicitada no es una devolución ejecutada. Conservar historial de correcciones, actor, motivo y fecha. No borrar deuda al liberar capacidad.

Guardar MXN en centavos enteros o decimal exacto, con límites y validación de moneda. Para minutos, usar razón exacta y redondear al final del cargo, no por cada minuto; redondear duración y dinero son reglas independientes. El total debe reconstruirse a partir de condiciones acordadas y cargos. La tarifa puede tener centavos aunque el negocio prefiera cobrar pesos enteros.

**Propuesta de calculadora:** elegir total o saldo pendiente y número positivo de jugadores. Repartir en centavos de forma determinista: cociente entero y resto distribuido de un centavo. Ejemplo: $350 entre 3 = $116.67 + $116.67 + $116.66. Mostrar que es una estimación para el grupo y no modificar persistencia financiera. No agregar perfiles de jugador, cuentas divididas, cobro por participante ni redondeos que pierdan centavos.

## Cobro manual

Registrar importe, método, momento, actor y referencia cuando exista. Una declaración o captura del cliente no equivale a recepción comprobada. El servidor valida permisos, empresa, estado y ausencia de duplicidad; diferenciar evidencia manual de verificación por proveedor. No automatizar un retiro, depósito ni devolución por el solo registro interno.

## Checkout integrado del MVP

Se eligió Checkout Pro alojado con Preferences para el adaptador local. **Operaciones externas desactivadas** por decisión del propietario. La [guía mexicana para plataformas](https://www.mercadopago.com.mx/developers/es/docs/checkout-pro-preferences/how-tos/integrate-marketplace) documenta el token OAuth del vendedor al [crear una preferencia](https://www.mercadopago.com.mx/developers/es/reference/online-payments/checkout-pro-preferences/create-preference/post). Omitir la comisión de plataforma y verificar receptor, sitio MX, artículos, importe y comisión cero. [Orders](https://www.mercadopago.com.mx/developers/es/docs/checkout-pro-orders/create-order) permite identificar el POST por clave de idempotencia, pero falta demostrar la misma vinculación y prueba del vendedor en este escenario. Para Preferences, persistir el intento antes de enviar y buscar pagos por referencia ante respuesta incierta. Nunca recrear la preferencia a ciegas.

Antes de conectar un negocio hay que validar elegibilidad, abono directo sin comisión de Frontis, [OAuth](https://www.mercadopago.com.mx/developers/es/reference/authentication/oauth/_oauth_token/post) con autorización del propietario, state, PKCE, vinculación exclusiva del receptor, rotación segura del refresh token y separación de ambientes. No almacenar tarjetas ni exponer credenciales. Sin transporte de red ni alta OAuth en el candidato. El contrato sólo admite inyección explícita para pruebas.

En la simulación se limita la [vigencia](https://www.mercadopago.com.mx/developers/es/docs/checkout-pro-preferences/additional-settings/term-of-preference) al menor entre 15 minutos y el inicio. Se solicita modo binario y se excluyen efectivo diferido y transferencia. Hay que verificar esos límites y los demás medios que realmente ofrece la cuenta antes de habilitarlos. Para [notificaciones de Payments](https://www.mercadopago.com.mx/developers/es/docs/checkout-pro-preferences/payment-notifications), validar HMAC con el ID de consulta, identificador de petición y timestamp. La tolerancia local de cinco minutos queda por contrastar. Las credenciales de prueba pueden no generar notificaciones de compra. Hace falta comprobar por separado consulta, simulador de notificaciones sobre HTTPS y [devolución](https://www.mercadopago.com.mx/developers/es/reference/online-payments/checkout-pro-preferences/create-refund/post) con clave estable. La simulación del panel tampoco acredita entrega real.

1. Crear intento de pago identificado para un cargo/reserva, con importe y moneda calculados por el servidor, política de anticipo y cuenta receptora fija.
2. Si el intento necesita adjudicar capacidad futura, utilizar la retención descrita en [reservas](reservations.md). Pagar una reserva ya confirmada no requiere nueva ocupación.
3. Webhook autenticado y consulta al proveedor: comprobar destinatario, importe, moneda, referencia y estado real. Procesar idempotentemente, incluso ante repetición, desorden o pérdida de respuesta. El retorno del navegador no acredita pago.
4. Conciliar el pago con su intento. Si satisface condiciones, retención vigente y cierre/disponibilidad operativa, confirmar automáticamente en la misma frontera local la adjudicación y sus efectos financieros. Si existe impedimento, conservar dinero recibido y resolución pendiente sin confirmación falsa. No mantener una transacción SQL abierta durante llamadas externas.
5. Pago confirmado después de expiración/conflicto: registrar dinero recibido en estado de resolución, sin adjudicar capacidad ajena. Presentar al gestor opción autorizada de reubicar con consentimiento o tramitar devolución. Registrar el resultado real y no simular reembolso por cambiar estado.
6. Reintentos o anotación manual de una operación ya conocida del proveedor no deben contabilizarla dos veces. No imponer un motor de receipts universal: utilizar identidad estable en los comandos que puedan repetirse y unicidad de los IDs externos en su ámbito.

En el piloto sólo el propietario puede autorizar con motivo excepciones de anticipo, cancelación con dinero registrado, corrección y devolución. Un gestor puede operar dentro de política en su sede. Mantener pendiente una devolución hasta comprobarla. El reembolso integrado se limita a la devolución completa de un pago identificado.

## Criterios de aceptación

- Anticipo y saldo se conservan sin deuda por jugador; liberar capacidad no altera el saldo.
- La calculadora reparte exactamente el importe mostrado, no modifica la cuenta y maneja cantidades no divisibles.
- Pago manual y verificado se distinguen; dos eventos de proveedor idénticos o una respuesta perdida no duplican abonos.
- Importe/moneda/receptor incorrecto, evento ajeno o firma inválida no confirman una reserva.
- Pago tardío no produce una segunda ocupación; devolución tiene identidad y estado verificable, aun si se pierde la respuesta.
- Solo el personal autorizado de la empresa registra correcciones o devuelve fondos según política.
