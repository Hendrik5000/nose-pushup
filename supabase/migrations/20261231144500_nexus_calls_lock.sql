-- Deliberate global Nexus call lock. Apply only as a reviewed migration.
-- Preserve the call history, missed-call inbox and normal conversations.
-- Existing active calls are ended (not marked missed/cancelled, so no new missed-call item).
BEGIN;

LOCK TABLE public.calls, public.call_signals IN SHARE ROW EXCLUSIVE MODE;

-- Deny even stale/reinstalled clients, while retaining the dormant protocol code for review.
REVOKE ALL ON FUNCTION
  public.start_call(uuid, text, uuid),
  public.respond_to_call(uuid, boolean),
  public.end_call(uuid, boolean),
  public.send_call_signal(uuid, text, jsonb),
  public.get_my_incoming_calls()
FROM PUBLIC, anon, authenticated, service_role;

-- A call RPC that was already authorised and in flight before revocation must also fail.
-- Keep these triggers in place until an explicit, reviewed migration re-enables calls.
CREATE FUNCTION public.nexus_calls_locked()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'nexus_calls_disabled' USING ERRCODE = '42501';
END;
$$;

REVOKE ALL ON FUNCTION public.nexus_calls_locked()
FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER nexus_calls_locked
  BEFORE INSERT OR UPDATE OF status ON public.calls
  FOR EACH ROW WHEN (NEW.status IN ('ringing', 'accepted'))
  EXECUTE FUNCTION public.nexus_calls_locked();

CREATE TRIGGER nexus_call_signals_locked
  BEFORE INSERT OR UPDATE ON public.call_signals
  FOR EACH ROW EXECUTE FUNCTION public.nexus_calls_locked();

-- Only currently open calls are affected. The existing terminal-state trigger removes
-- their transient signaling rows; historic call records and inbox entries are not deleted.
UPDATE public.calls
SET status = 'ended', ended_at = COALESCE(ended_at, pg_catalog.now())
WHERE status IN ('ringing', 'accepted');

COMMIT;
