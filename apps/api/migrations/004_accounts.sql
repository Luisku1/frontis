CREATE TABLE visit_accounts (
  booking_id uuid PRIMARY KEY,
  org_id uuid NOT NULL,
  responsible text NOT NULL CHECK (length(btrim(responsible))>0),
  currency text NOT NULL DEFAULT 'MXN' CHECK (currency='MXN'),
  rent integer NOT NULL CHECK (rent>=0),
  extra integer NOT NULL DEFAULT 0 CHECK (extra>=0),
  UNIQUE (org_id,booking_id),
  FOREIGN KEY (org_id,booking_id) REFERENCES bookings(org_id,id)
);
INSERT INTO visit_accounts(booking_id,org_id,responsible,rent)
  SELECT id,org_id,name,price FROM bookings WHERE status NOT IN ('hold','expired','block') AND name <> 'Fuera de servicio';

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  booking_id uuid NOT NULL,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  amount integer NOT NULL,
  kind text NOT NULL,
  method text NOT NULL,
  reference text NOT NULL,
  reason text NOT NULL DEFAULT '',
  reverses uuid UNIQUE,
  UNIQUE(org_id,booking_id,id),
  FOREIGN KEY (org_id,booking_id) REFERENCES visit_accounts(org_id,booking_id),
  FOREIGN KEY (org_id,booking_id,reverses) REFERENCES payments(org_id,booking_id,id),
  CHECK ((kind IN ('deposit','payment','online') AND amount>0) OR (kind IN ('refund','reversal') AND amount<0)),
  CHECK ((kind='reversal') = (reverses IS NOT NULL))
);
CREATE UNIQUE INDEX external_receipt ON payments(org_id,method,reference)
  WHERE method IN ('terminal','transfer','mercado_pago') AND reference<>'';
CREATE INDEX account_payments ON payments(booking_id);
CREATE VIEW balances AS
SELECT a.*,a.rent+a.extra AS total,coalesce(sum(p.amount),0)::int AS paid,
  coalesce(jsonb_agg(jsonb_build_object('id',p.id,'amount',p.amount,'createdAt',p.created_at,'method',p.method,
    'kind',p.kind,'reference',p.reference,'reverses',p.reverses) ORDER BY p.created_at,p.id)
    FILTER (WHERE p.id IS NOT NULL),'[]'::jsonb) AS payments
FROM visit_accounts a LEFT JOIN payments p ON p.booking_id=a.booking_id GROUP BY a.booking_id;
