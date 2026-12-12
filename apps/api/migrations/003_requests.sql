ALTER TABLE bookings ADD COLUMN actual_start timestamptz, ADD COLUMN actual_end timestamptz;
ALTER TABLE bookings ADD CHECK (
  (status='active' AND actual_start IS NOT NULL AND actual_end IS NULL) OR
  (status='closed' AND actual_start IS NOT NULL AND actual_end >= actual_start AND actual_end IS NOT NULL) OR
  (status NOT IN ('active','closed') AND actual_start IS NULL AND actual_end IS NULL)
);
CREATE UNIQUE INDEX open_visit_per_court ON bookings(court_id) WHERE status='active';

CREATE TABLE requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  court_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE,
  status text NOT NULL CHECK(status IN ('pending','waiting','approved','rejected','deposit','expired')),
  starts timestamptz NOT NULL,
  ends timestamptz NOT NULL CHECK(ends>starts),
  name text NOT NULL,
  contact text NOT NULL,
  policy jsonb NOT NULL,
  deposit integer NOT NULL CHECK(deposit >= 0),
  booking_id uuid UNIQUE,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY (org_id,court_id) REFERENCES courts(org_id,id),
  FOREIGN KEY (org_id,booking_id) REFERENCES bookings(org_id,id),
  CHECK ((status='approved')=(booking_id IS NOT NULL))
);
CREATE INDEX open_requests ON requests(org_id,court_id,starts,created_at);
