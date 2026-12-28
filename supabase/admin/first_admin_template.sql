-- Run this ONLY while signed into the Supabase Dashboard as the project owner.
-- Replace the email with the exact, verified email of the trusted first administrator.
-- This is deliberately not callable from the FreshFold browser application.
do $$
declare
  target_user uuid;
  target_email text := lower(trim('REPLACE_WITH_VERIFIED_ADMIN_EMAIL'));
begin
  if target_email = '' or target_email = 'replace_with_verified_admin_email' then
    raise exception 'Replace the placeholder with the verified administrator email first';
  end if;

  select id into target_user
  from auth.users
  where lower(email) = target_email
    and email_confirmed_at is not null;

  if target_user is null then
    raise exception 'No email-verified Supabase Auth user found for %', target_email;
  end if;

  insert into public.user_roles(user_id, role, status)
  values (target_user, 'admin', 'approved')
  on conflict (user_id) do update set role = 'admin', status = 'approved';

  insert into public.admin_profiles(user_id)
  values (target_user)
  on conflict (user_id) do nothing;
end $$;
