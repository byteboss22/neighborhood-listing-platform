-- Forward-only correction from Grace's scoped security review.
-- Public listing/API projections do not need creation timestamps. Preserve all
-- historical migrations, ownership/RLS rules and trusted operator privileges.
BEGIN;
REVOKE SELECT (created_at) ON public.properties FROM anon, authenticated;
REVOKE SELECT (created_at) ON public.sponsors FROM anon, authenticated;
COMMIT;
