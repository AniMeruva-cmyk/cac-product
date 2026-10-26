-- Run in the Supabase SQL editor AFTER migrations 0001, 0002 and 0003.
--
-- MobilityRelay has two kinds of administrator:
--   * a PLATFORM administrator verifies organizations (nobody else can), and
--   * an ORGANIZATION administrator manages one organization's staff and settings.
--
-- 1. Create your account in the app at /signup and confirm the email.
-- 2. Make that account a platform administrator (replace the email):
insert into public.platform_admins (user_id)
select id from auth.users where lower(email) = lower('you@example.org')
on conflict do nothing;

-- 3. In the app, register the organization at /org/register (you become its
--    administrator), apply for verification in /org/settings, then approve it
--    at /admin. Only then does it appear publicly and accept donations/requests.
--
-- Legacy option (still supported): create an organization directly and attach
-- an existing user as its administrator. It starts UNVERIFIED like any other.
-- select public.mr_bootstrap_organization('Your Organization Name', 'admin@example.org');
