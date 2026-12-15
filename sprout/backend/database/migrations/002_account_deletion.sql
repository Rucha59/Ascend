BEGIN;

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS supabase_user_id uuid,
    ADD COLUMN IF NOT EXISTS deletion_pending boolean NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS users_supabase_user_id_key
    ON public.users (supabase_user_id);

COMMIT;
