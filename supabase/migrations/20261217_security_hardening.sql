-- =============================================================================
-- 20261217_security_hardening.sql
-- =============================================================================
-- 1. Replace legacy profiles.role check on results SELECT policy with is_admin_or_faculty()
-- 2. Add BEFORE INSERT OR UPDATE trigger on public.profiles so non-privileged users
--    cannot escalate their own profiles.role via client-side INSERT/UPDATE.
-- =============================================================================

-- 1. Harden results admin SELECT policy (remove reliance on mutable profiles.role)
DROP POLICY IF EXISTS "Admins can view all results" ON public.results;
CREATE POLICY "Admins can view all results"
  ON public.results
  FOR SELECT
  USING (public.is_admin_or_faculty());

-- 2. Protect profiles.role from client-side privilege escalation
CREATE OR REPLACE FUNCTION public.protect_profile_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  jwt_role TEXT;
  caller_email TEXT;
  roster_role TEXT;
  roster_pgy TEXT;
  roster_track TEXT;
  canonical_role TEXT;
BEGIN
  jwt_role := COALESCE(auth.role(), '');

  -- Allow service_role and verified admin/faculty to set roles explicitly
  IF jwt_role = 'service_role' OR public.is_admin_or_faculty() THEN
    RETURN NEW;
  END IF;

  -- Otherwise derive canonical role strictly from authorized_roster (default: 'resident')
  caller_email := LOWER(TRIM(COALESCE(NEW.email, auth.jwt() ->> 'email', '')));
  SELECT
    LOWER(TRIM(COALESCE(role, ''))),
    LOWER(TRIM(COALESCE(pgy, ''))),
    LOWER(TRIM(COALESCE(track, '')))
  INTO roster_role, roster_pgy, roster_track
  FROM public.authorized_roster
  WHERE LOWER(TRIM(email)) = caller_email
  LIMIT 1;

  IF roster_role IN ('admin', 'faculty', 'gme_staff', 'resident') THEN
    canonical_role := roster_role;
  ELSIF roster_pgy = 'faculty' OR roster_track = 'faculty' THEN
    canonical_role := 'faculty';
  ELSE
    canonical_role := 'resident';
  END IF;

  NEW.role := canonical_role;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_role ON public.profiles;
CREATE TRIGGER trg_protect_profile_role
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_role();
