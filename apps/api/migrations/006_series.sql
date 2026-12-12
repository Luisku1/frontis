CREATE TABLE weekly_series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  court_id uuid NOT NULL,
  first_day date NOT NULL,
  local_start time NOT NULL,
  minutes integer NOT NULL CHECK(minutes>0 AND minutes<=1440),
  through_day date NOT NULL,
  active boolean NOT NULL DEFAULT true,
  customer jsonb NOT NULL,
  policy jsonb NOT NULL,
  UNIQUE(org_id,court_id,id),
  FOREIGN KEY(org_id,court_id) REFERENCES courts(org_id,id)
);
CREATE INDEX series_horizon ON weekly_series(org_id,through_day) WHERE active;
CREATE TABLE omissions (
  series_id uuid NOT NULL REFERENCES weekly_series(id),
  local_day date NOT NULL,
  reason text NOT NULL,
  PRIMARY KEY(series_id,local_day)
);
ALTER TABLE bookings ADD COLUMN series_id uuid, ADD COLUMN local_day date,
  ADD CHECK ((series_id IS NULL)=(local_day IS NULL)),
  ADD FOREIGN KEY(org_id,court_id,series_id) REFERENCES weekly_series(org_id,court_id,id),
  ADD UNIQUE(series_id,local_day);
