-- Run in the Supabase SQL editor AFTER both migrations, and after creating
-- the administrator's account in Authentication > Users (email + password,
-- "Auto Confirm User" checked). Replace the two values below.
--
-- Creates one organization and makes that user its administrator.
select public.mr_bootstrap_organization(
  'Your Organization Name',          -- organization name
  'admin@example.org'                -- email of an EXISTING Supabase Auth user
);

-- To add more coordinators later, create their Auth users, then (signed in
-- as the admin in the app) or here in the SQL editor:
-- insert into public.memberships (org_id, user_id, role)
-- select o.id, u.id, 'coordinator' from public.organizations o, auth.users u
-- where o.name = 'Your Organization Name' and lower(u.email) = lower('coordinator@example.org');
