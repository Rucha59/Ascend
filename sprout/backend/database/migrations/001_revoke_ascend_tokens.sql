-- Run as the Spring database role so it owns this table.
-- A separate migration role must preserve Spring's SELECT, INSERT, DELETE, and RLS bypass here.
BEGIN;

CREATE TABLE IF NOT EXISTS public.revoked_ascend_tokens (
    token_id uuid PRIMARY KEY,
    expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS revoked_ascend_tokens_expires_at_idx
    ON public.revoked_ascend_tokens (expires_at);

ALTER TABLE public.revoked_ascend_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.revoked_ascend_tokens FROM PUBLIC;

-- These roles exist in Supabase and may be absent in a plain Postgres installation.
DO $$
DECLARE
    client_role name;
BEGIN
    FOR client_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
    LOOP
        EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.revoked_ascend_tokens FROM %I', client_role);
    END LOOP;
END;
$$;

COMMIT;
