CREATE EXTENSION btree_gist;

CREATE TABLE courts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  venue_id uuid NOT NULL,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  open text NOT NULL CHECK (open ~ '^([01][0-9]|2[0-3]):(00|30)$'),
  close text NOT NULL CHECK (close ~ '^([01][0-9]|2[0-3]):(00|30)$' AND close > open),
  step integer NOT NULL CHECK (step IN (30,60)),
  rate integer NOT NULL CHECK (rate BETWEEN 1 AND 1000000),
  deposit integer NOT NULL CHECK (deposit BETWEEN 0 AND 1000000),
  unit integer NOT NULL CHECK (unit IN (0,30,60)),
  tolerance integer NOT NULL CHECK (tolerance BETWEEN 0 AND 60),
  version integer NOT NULL DEFAULT 1,
  UNIQUE (org_id,id),
  UNIQUE (venue_id,name),
  FOREIGN KEY (org_id,venue_id) REFERENCES venues(org_id,id)
);

CREATE TABLE bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  court_id uuid NOT NULL,
  starts timestamptz NOT NULL,
  ends timestamptz NOT NULL,
  original_end timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('confirmed','active','closed','cancelled','block','hold','expired')),
  expires timestamptz,
  name text NOT NULL,
  contact text NOT NULL,
  channel text NOT NULL,
  notes text NOT NULL,
  price integer NOT NULL CHECK (price >= 0),
  policy jsonb NOT NULL,
  version integer NOT NULL DEFAULT 1,
  UNIQUE (org_id,id),
  FOREIGN KEY (org_id,court_id) REFERENCES courts(org_id,id),
  CHECK (isfinite(starts) AND isfinite(ends) AND starts < original_end AND original_end <= ends),
  CHECK (status <> 'hold' OR (expires IS NOT NULL AND expires <= starts)),
  CONSTRAINT court_capacity EXCLUDE USING gist
    (court_id WITH =, tstzrange(starts, ends, '[)') WITH &&)
    WHERE (status IN ('confirmed','active','closed','block','hold'))
);

CREATE TABLE operations (
  actor text NOT NULL,
  key uuid NOT NULL,
  org_id uuid NOT NULL REFERENCES organizations(id),
  signature text NOT NULL,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(actor,key)
);
CREATE TABLE activity (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES organizations(id),
  resource uuid NOT NULL,
  actor text NOT NULL,
  action text NOT NULL,
  reason text NOT NULL,
  previous jsonb,
  happened_at timestamptz NOT NULL DEFAULT now()
);
REVOKE UPDATE,DELETE ON activity,operations FROM public;
