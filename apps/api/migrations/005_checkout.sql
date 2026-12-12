-- Recupera cuentas históricas incluso si la persona se llamaba como la etiqueta de bloqueo.
INSERT INTO visit_accounts(booking_id,org_id,responsible,rent)
  SELECT id,org_id,name,price FROM bookings WHERE status IN ('confirmed','active','closed')
  ON CONFLICT (booking_id) DO NOTHING;

ALTER TABLE requests ADD UNIQUE (org_id,id);
CREATE TABLE attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  request_id uuid NOT NULL,
  booking_id uuid NOT NULL UNIQUE,
  key uuid NOT NULL,
  seller text NOT NULL,
  cents integer NOT NULL CHECK(cents > 0),
  preference text,
  url text,
  UNIQUE (org_id,key),
  UNIQUE (seller,id),
  FOREIGN KEY (org_id,request_id) REFERENCES requests(org_id,id),
  FOREIGN KEY (org_id,booking_id) REFERENCES bookings(org_id,id)
);
CREATE TABLE receipts (
  seller text NOT NULL,
  payment_id text NOT NULL,
  attempt_id uuid NOT NULL,
  received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  reason text NOT NULL,
  refund_key uuid UNIQUE,
  refund_id text,
  PRIMARY KEY (seller,payment_id),
  FOREIGN KEY (seller,attempt_id) REFERENCES attempts(seller,id)
);
CREATE UNIQUE INDEX single_credit ON receipts(attempt_id) WHERE reason='applied';
CREATE INDEX active_hold_expiry ON bookings(court_id,expires) WHERE status='hold';
-- Una referencia externa no puede registrarse como terminal y luego como proveedor.
CREATE UNIQUE INDEX provider_reference ON payments(org_id,reference)
  WHERE method IN ('terminal','mercado_pago') AND reference<>'';
