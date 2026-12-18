-- BUG-001. Repair existing installations as well as new databases. One atomic
-- statement, scoped to application tables. Preserve other policies and roles.
DO $repair$
DECLARE
  target record;
  client name;
BEGIN
  PERFORM set_config('lock_timeout', '3s', true);
  FOR target IN
    SELECT oid, relname, relrowsecurity FROM pg_catalog.pg_class
    WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r','p')
      AND left(relname, 6) = 'tagad_' ORDER BY relname
  LOOP
    IF NOT target.relrowsecurity THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', target.relname);
    END IF;
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC, anon, authenticated', target.relname);
    IF NOT EXISTS (
      SELECT FROM pg_catalog.pg_policies WHERE schemaname = 'public' AND tablename = target.relname
        AND policyname = 'tagad_deny_data_api' AND permissive = 'RESTRICTIVE' AND cmd = 'ALL'
        AND roles @> ARRAY['anon','authenticated']::name[] AND qual = 'false' AND with_check = 'false'
    ) THEN
      EXECUTE format('DROP POLICY IF EXISTS tagad_deny_data_api ON public.%I', target.relname);
      EXECUTE format('CREATE POLICY tagad_deny_data_api ON public.%I AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false)', target.relname);
    END IF;
    FOREACH client IN ARRAY ARRAY['anon','authenticated']::name[] LOOP
      IF has_table_privilege(client, target.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
         OR has_any_column_privilege(client, target.oid, 'SELECT,INSERT,UPDATE,REFERENCES') THEN
        RAISE EXCEPTION 'Unresolved inherited grant for % on %', client, target.relname;
      END IF;
    END LOOP;
  END LOOP;
END
$repair$;
