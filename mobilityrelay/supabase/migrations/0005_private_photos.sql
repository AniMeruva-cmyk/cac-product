-- MobilityRelay 0005: private photo storage
--
-- Before: the 'equipment-photos' bucket was public, so anyone who learned a
-- path could fetch a pending, rejected or withdrawn item's photo through
-- /storage/v1/object/public/... (public buckets bypass storage RLS).
--
-- After:
--   * The bucket is private. Every read goes through storage RLS and a
--     short-lived signed URL.
--   * Anyone (including signed-out visitors) may read a photo only while its
--     item is publicly listed: approved, available, at a verified organization.
--   * The uploader may read their own photos; members of the receiving
--     organization may read photos of items they manage.
--   * Withdrawn, rejected, pending, reserved and handed-off items' photos are
--     no longer public.
-- Uploads stay restricted to the uploader's own folder (policy from 0003),
-- 5 MB, JPEG/PNG/WebP. The browser re-encodes photos to strip EXIF before
-- upload (src/lib/strip-metadata.ts).
--
-- Rollback: set storage.buckets.public = true for 'equipment-photos' (restores
-- the 0003 behaviour); the policies below can stay.

create or replace function public.mr_photo_is_public(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.equipment_photos ph
    join public.equipment e on e.org_id = ph.org_id and e.id = ph.equipment_id
    join public.organizations o on o.id = e.org_id
    where ph.path = p_path
      and e.inspection = 'approved' and e.availability = 'available'
      and o.verification_status = 'verified'
  );
$$;

create or replace function public.mr_photo_readable(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.mr_photo_is_public(p_path)
    or (auth.uid() is not null and (
      split_part(p_path, '/', 1) = auth.uid()::text
      or exists (select 1 from public.equipment_photos ph where ph.path = p_path and public.mr_is_member(ph.org_id))
    ));
$$;

revoke all on function public.mr_photo_is_public(text), public.mr_photo_readable(text) from public;
grant execute on function public.mr_photo_is_public(text), public.mr_photo_readable(text) to anon, authenticated;

do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    update storage.buckets set public = false where id = 'equipment-photos';
    execute 'drop policy if exists mr_photos_select on storage.objects';
    execute $p$create policy mr_photos_select on storage.objects for select to anon, authenticated
      using (bucket_id = 'equipment-photos' and public.mr_photo_readable(name))$p$;
  end if;
end $$;
