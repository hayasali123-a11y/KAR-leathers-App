ALTER TABLE public.tokens
  ADD COLUMN IF NOT EXISTS priority smallint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS category text,
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS called_at timestamptz,
  ADD COLUMN IF NOT EXISTS started_at timestamptz,
  ADD COLUMN IF NOT EXISTS completed_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'token_status' AND e.enumlabel = 'hold'
  ) THEN
    ALTER TYPE public.token_status ADD VALUE 'hold';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.tg_token_status_stamps()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'served' AND NEW.called_at IS NULL THEN
      NEW.called_at = now();
      NEW.started_at = now();
    END IF;
    IF NEW.status = 'completed' AND NEW.completed_at IS NULL THEN
      NEW.completed_at = now();
      IF NEW.called_at IS NULL THEN NEW.called_at = now(); END IF;
    END IF;
  END IF;
  NEW.updated_at = now();
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS tokens_status_stamps ON public.tokens;
CREATE TRIGGER tokens_status_stamps
BEFORE UPDATE ON public.tokens
FOR EACH ROW EXECUTE FUNCTION public.tg_token_status_stamps();

ALTER TABLE public.tokens REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'tokens'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.tokens;
  END IF;
END $$;