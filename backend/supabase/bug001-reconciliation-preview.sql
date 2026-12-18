\set ON_ERROR_STOP on

BEGIN ISOLATION LEVEL REPEATABLE READ;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';
SET LOCAL TIME ZONE 'UTC';
SET LOCAL search_path = pg_catalog, public;

DO $preflight$
BEGIN
  IF current_database() <> 'tagad_restore' OR inet_server_addr() IS DISTINCT FROM inet '127.0.0.1' THEN
    RAISE EXCEPTION 'BUG-001 preview requires the local restore';
  END IF;
  IF to_regclass('supabase_migrations.schema_migrations') IS NOT NULL
      OR to_regclass('public._prisma_migrations') IS NOT NULL THEN
    RAISE EXCEPTION 'Application migration history differs from the verified source';
  END IF;
  IF EXISTS (
    SELECT FROM unnest(ARRAY['table_definitions','datasets','indicators','dimensions','provenance','observations']) AS domain(name)
    WHERE to_regclass('public.tagad_statistical_' || name) IS NULL
  ) OR EXISTS (
    SELECT FROM unnest(ARRAY['classification','pub_status','verif_status']) AS domain(name)
    WHERE to_regtype('public.canonical_stat_' || name) IS NULL
  ) OR EXISTS (
    SELECT FROM unnest(ARRAY['table_def_domain','table_def_classification','dataset_year_agency',
      'dataset_publication_status','indicator_table_definition','observation_dataset_table',
      'observation_barangay_period','observation_indicator']) AS domain(name)
    WHERE to_regclass('public.idx_stat_' || name) IS NULL
  ) THEN
    RAISE EXCEPTION 'The existing statistical domain is incomplete';
  END IF;
END
$preflight$;

CREATE TEMP TABLE bug001_new_columns (relation oid, column_name text);
INSERT INTO bug001_new_columns VALUES
  ('public.tagad_statistical_table_definitions'::regclass, 'is_system_table'),
  ('public.tagad_statistical_table_definitions'::regclass, 'is_archived'),
  ('public.tagad_barangays'::regclass, 'latitude'),
  ('public.tagad_barangays'::regclass, 'longitude'),
  ('public.tagad_barangays'::regclass, 'boundary'),
  ('public.tagad_barangays'::regclass, 'geo_source'),
  ('public.tagad_barangays'::regclass, 'geo_verified');

CREATE TEMP TABLE bug001_new_tables AS
SELECT name FROM unnest(ARRAY[
  'tagad_table_dimension_bindings', 'tagad_citizen_feedback', 'tagad_revoked_tokens',
  'tagad_provisional_gad_series', 'tagad_provisional_gad_references', 'tagad_provisional_gad_entries'
]) AS relation(name);

DO $baseline$
BEGIN
  IF EXISTS (SELECT FROM bug001_new_tables WHERE to_regclass('public.' || name) IS NOT NULL)
      OR EXISTS (SELECT FROM bug001_new_columns JOIN pg_attribute ON attrelid = relation
                 AND attname = column_name AND NOT attisdropped)
      OR to_regclass('public.idx_stat_table_def_system_archived') IS NOT NULL THEN
    RAISE EXCEPTION 'Source schema no longer matches the reviewed six tables and seven columns';
  END IF;
END
$baseline$;

CREATE FUNCTION pg_temp.bug001_preservation()
RETURNS TABLE (relation oid, row_count bigint, row_digest bytea, permissions jsonb)
LANGUAGE plpgsql AS $preservation$
DECLARE target record;
BEGIN
  FOR target IN
    SELECT catalog.oid AS relation_id, schema_info.nspname, catalog.relname,
           ARRAY(SELECT column_name FROM pg_temp.bug001_new_columns
                 WHERE bug001_new_columns.relation = catalog.oid) AS added_columns,
           jsonb_build_array(catalog.relowner, catalog.relacl, catalog.relrowsecurity, catalog.relforcerowsecurity,
             (SELECT jsonb_agg(to_jsonb(policy) ORDER BY policy.polname) FROM pg_policy AS policy WHERE policy.polrelid = catalog.oid),
             (SELECT jsonb_object_agg(attribute.attname, attribute.attacl) FROM pg_attribute AS attribute
              WHERE attribute.attrelid = catalog.oid AND attribute.attnum > 0 AND NOT attribute.attisdropped
                AND NOT EXISTS (SELECT FROM pg_temp.bug001_new_columns AS added
                                WHERE added.relation = catalog.oid AND added.column_name = attribute.attname))) AS permissions
    FROM pg_class AS catalog JOIN pg_namespace AS schema_info ON schema_info.oid = catalog.relnamespace
    WHERE catalog.relkind IN ('r', 'p') AND schema_info.nspname !~ '^pg_' AND schema_info.nspname <> 'information_schema'
      AND NOT EXISTS (SELECT FROM pg_temp.bug001_new_tables AS added WHERE schema_info.nspname = 'public' AND added.name = catalog.relname)
  LOOP
    RETURN QUERY EXECUTE format($query$
      SELECT $2, count(*), sha256(convert_to(coalesce(string_agg(digest, '' ORDER BY digest COLLATE "C"), ''), 'UTF8')), $3
      FROM (SELECT encode(sha256(convert_to((to_jsonb(row_data) - $1)::text, 'UTF8')), 'hex') AS digest
            FROM ONLY %I.%I AS row_data) AS hashes
    $query$, target.nspname, target.relname)
    USING target.added_columns, target.relation_id, target.permissions;
  END LOOP;
END
$preservation$;

CREATE TEMP TABLE bug001_before AS SELECT * FROM pg_temp.bug001_preservation();
CREATE TEMP TABLE bug001_defaults AS SELECT * FROM pg_default_acl;

SET LOCAL ROLE postgres;
SET LOCAL search_path = public, pg_catalog;
\ir migrations/20260831000003_table_dimension_bindings.sql
ALTER TABLE public.tagad_table_dimension_bindings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tagad_table_dimension_bindings FROM PUBLIC, anon, authenticated;
CREATE POLICY tagad_deny_data_api ON public.tagad_table_dimension_bindings AS RESTRICTIVE
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
\ir migrations/20260914230700_barangay_geography.sql
\ir migrations/20260916041906_feedback_review.sql
\ir migrations/20261017000001_revoked_tokens.sql
\ir migrations/20261017000002_provisional_gad_entries.sql
RESET ROLE;
SET LOCAL search_path = pg_catalog, public;

DO $verification$
DECLARE
  target record;
  has_rows boolean;
BEGIN
  IF EXISTS (SELECT * FROM bug001_before EXCEPT SELECT * FROM pg_temp.bug001_preservation())
      OR EXISTS (SELECT * FROM bug001_defaults EXCEPT SELECT * FROM pg_default_acl)
      OR EXISTS (SELECT * FROM pg_default_acl EXCEPT SELECT * FROM bug001_defaults) THEN
    RAISE EXCEPTION 'Existing data, table/column grants, RLS or default privileges changed';
  END IF;
  IF EXISTS (SELECT FROM bug001_new_columns LEFT JOIN pg_attribute ON attrelid = relation
             AND attname = column_name AND NOT attisdropped WHERE attname IS NULL) THEN
    RAISE EXCEPTION 'Expected columns are missing after reconciliation';
  END IF;
  IF EXISTS (SELECT FROM public.tagad_barangays WHERE latitude IS NOT NULL OR longitude IS NOT NULL
             OR boundary IS NOT NULL OR geo_source IS NOT NULL OR geo_verified IS DISTINCT FROM false)
      OR EXISTS (SELECT FROM public.tagad_statistical_table_definitions
                 WHERE is_system_table IS DISTINCT FROM false OR is_archived IS DISTINCT FROM false) THEN
    RAISE EXCEPTION 'Existing records did not retain unknown geometry and false defaults';
  END IF;
  FOR target IN SELECT name, to_regclass('public.' || name) AS relation FROM bug001_new_tables LOOP
    IF target.relation IS NULL OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid = target.relation)
        OR has_table_privilege('anon', target.relation, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
        OR has_table_privilege('authenticated', target.relation, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
        OR NOT EXISTS (SELECT FROM pg_policies WHERE schemaname = 'public' AND tablename = target.name
                       AND policyname = 'tagad_deny_data_api' AND permissive = 'RESTRICTIVE' AND cmd = 'ALL'
                       AND roles @> ARRAY['anon','authenticated']::name[] AND qual = 'false' AND with_check = 'false') THEN
      RAISE EXCEPTION 'Missing or unprotected new table: %', target.name;
    END IF;
    EXECUTE format('SELECT EXISTS (SELECT FROM %s)', target.relation) INTO has_rows;
    IF has_rows THEN RAISE EXCEPTION 'Expected new table to be empty: %', target.name; END IF;
  END LOOP;
END
$verification$;

SELECT format('Preview PASS: %s existing tables unchanged; six empty protected tables and seven columns added.', count(*)) FROM bug001_before;
ROLLBACK;
