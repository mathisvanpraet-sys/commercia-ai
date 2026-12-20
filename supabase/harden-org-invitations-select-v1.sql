-- Preview hardening: org members must not read invitation token hashes via PostgREST.
-- Do NOT apply to Production without an explicit human order.
-- The Next.js API already omits token_hash.

revoke select on table public.organization_invitations from authenticated;
grant select (
  id,
  organization_id,
  email,
  role,
  expires_at,
  invited_by,
  created_at,
  accepted_at,
  revoked_at
) on table public.organization_invitations to authenticated;
