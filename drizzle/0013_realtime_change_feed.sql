-- Change feed for live updates. Any committed change to a factory table moves settings.version, which
-- open browsers watch through a Neon Realtime live query (src/server/realtime.ts). This also covers
-- changes the app does not make itself, such as an edit in the Neon console or a script.
--
-- A transaction that sets bsf.quiet (set_config('bsf.quiet', 'on', true)) does not move the counter.
-- The tick loop and MCP call bookkeeping use it, because they already report their changes.

-- Fires once per row at commit, and moves the counter once per transaction.
CREATE OR REPLACE FUNCTION bsf_bump_version() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  xid text := pg_current_xact_id()::text;
BEGIN
  IF coalesce(current_setting('bsf.quiet', true), '') = 'on' THEN RETURN NULL; END IF;
  IF coalesce(current_setting('bsf.bumped', true), '') = xid THEN RETURN NULL; END IF;
  PERFORM set_config('bsf.bumped', xid, true);
  UPDATE settings SET version = version + 1, updated_at = now() WHERE id = 1;
  RETURN NULL;
END $$;
--> statement-breakpoint

-- A direct change to the settings row moves the counter too, unless the change already moved it.
CREATE OR REPLACE FUNCTION bsf_settings_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.version = OLD.version AND coalesce(current_setting('bsf.quiet', true), '') <> 'on' THEN
    NEW.version := OLD.version + 1;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint

DROP TRIGGER IF EXISTS bsf_settings_version ON settings;
--> statement-breakpoint
CREATE TRIGGER bsf_settings_version BEFORE UPDATE ON settings FOR EACH ROW EXECUTE FUNCTION bsf_settings_version();
--> statement-breakpoint

-- Adds the change-feed trigger to every table in the public schema that lacks it. Idempotent.
-- scripts/migrate.ts calls it after every migration run, so tables added later are covered too.
CREATE OR REPLACE FUNCTION bsf_watch_tables() RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relispartition AND c.relname <> 'settings'
      AND NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgrelid = c.oid AND t.tgname = 'bsf_change_feed')
  LOOP
    EXECUTE format(
      'CREATE CONSTRAINT TRIGGER bsf_change_feed AFTER INSERT OR UPDATE OR DELETE ON public.%I DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION bsf_bump_version()',
      r.relname);
  END LOOP;
END $$;
--> statement-breakpoint
SELECT bsf_watch_tables();
