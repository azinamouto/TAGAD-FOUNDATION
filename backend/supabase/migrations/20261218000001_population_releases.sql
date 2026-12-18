-- No backfill. Only an explicit publication can create a public snapshot.
CREATE TABLE tagad_population_releases (
  id UUID PRIMARY KEY,
  series_id UUID NOT NULL,
  owning_office_id UUID NOT NULL,
  period VARCHAR(50) NOT NULL CHECK (period ~ '^[0-9]{4}(-(Q[1-4]|0[1-9]|1[0-2]))?$'),
  snapshot JSONB NOT NULL CHECK (jsonb_typeof(snapshot) = 'array' AND jsonb_array_length(snapshot) = 25),
  published_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  published_by UUID NOT NULL REFERENCES tagad_users(id) ON DELETE RESTRICT,
  withdrawn_at TIMESTAMP(3),
  withdrawn_by UUID REFERENCES tagad_users(id) ON DELETE RESTRICT,
  CHECK ((withdrawn_by IS NULL) = (withdrawn_at IS NULL)),
  FOREIGN KEY (series_id, owning_office_id)
    REFERENCES tagad_provisional_gad_series(id, owning_office_id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX tagad_population_releases_live
  ON tagad_population_releases(series_id, period) WHERE withdrawn_at IS NULL;
ALTER TABLE tagad_population_releases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE tagad_population_releases FROM PUBLIC, anon, authenticated;
CREATE POLICY tagad_deny_data_api ON tagad_population_releases
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
