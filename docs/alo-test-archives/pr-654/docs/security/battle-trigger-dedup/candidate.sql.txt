-- DRAFT ONLY: no live application or migration.
BEGIN;
LOCK TABLE public.battles IN SHARE ROW EXCLUSIVE MODE;
DO $$
DECLARE
  target oid := to_regprocedure('public.on_battle_finished()');
  status_column smallint;
BEGIN
  SELECT attnum INTO status_column FROM pg_catalog.pg_attribute
  WHERE attrelid='public.battles'::regclass AND attname='status' AND NOT attisdropped;
  IF target IS NULL OR status_column IS NULL OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc WHERE oid=target AND prorettype='trigger'::regtype
      AND prosecdef AND md5(prosrc)='dc21b7e099efb8a1399cd78b0c8f72f6'
  ) THEN RAISE EXCEPTION 'Battle settlement function not confirmed'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger
    WHERE tgrelid='public.battles'::regclass AND tgname='on_battle_finished'
      AND tgfoid=target AND tgtype=17 AND tgenabled='O' AND NOT tgisinternal
      AND tgqual IS NULL AND tgnargs=0 AND tgconstraint=0
      AND tgattr::text=status_column::text
  ) THEN RAISE EXCEPTION 'Canonical battle settlement trigger not confirmed'; END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_trigger
    WHERE tgrelid='public.battles'::regclass AND tgname='on_battle_finished_trg') THEN
    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger
      WHERE tgrelid='public.battles'::regclass AND tgname='on_battle_finished_trg'
        AND tgfoid=target AND tgtype=17 AND tgenabled='O' AND NOT tgisinternal
        AND tgqual IS NULL AND tgnargs=0 AND tgconstraint=0 AND tgattr::text='') THEN
      RAISE EXCEPTION 'Unexpected legacy battle settlement trigger';
    END IF;
    DROP TRIGGER on_battle_finished_trg ON public.battles;
  END IF;
  IF (SELECT count(*) FROM pg_catalog.pg_trigger
    WHERE tgrelid='public.battles'::regclass AND NOT tgisinternal AND tgfoid=target) <> 1 THEN
    RAISE EXCEPTION 'Unexpected additional battle settlement trigger';
  END IF;
END $$;
COMMIT;
