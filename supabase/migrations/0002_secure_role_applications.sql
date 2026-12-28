-- FreshFold role applications and secure approval workflow.
-- Run AFTER 0001_freshfold_core.sql in Supabase SQL Editor.

create table if not exists public.role_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  requested_role public.app_role not null check (requested_role in ('shop_owner','delivery')),
  status public.application_status not null default 'pending',
  details jsonb not null default '{}'::jsonb,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.role_applications enable row level security;
create policy "applicant reads own application" on public.role_applications
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "admin reads all applications" on public.role_applications
  for select to authenticated using (public.is_admin());

-- Replace the signup trigger: all public accounts start as customers.
-- Shop/delivery requests create PENDING applications only; metadata never grants a role.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  requested text;
begin
  insert into public.profiles(id, full_name, email, phone, country, preferred_language)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name',''),
    new.email,
    new.raw_user_meta_data->>'phone',
    coalesce(new.raw_user_meta_data->>'country','India'),
    coalesce(new.raw_user_meta_data->>'preferred_language','en')
  ) on conflict (id) do nothing;

  insert into public.user_roles(user_id, role, status)
  values (new.id, 'customer', 'approved') on conflict (user_id) do nothing;

  insert into public.customer_profiles(user_id)
  values (new.id) on conflict (user_id) do nothing;

  requested := new.raw_user_meta_data->>'requested_role';
  if requested = 'shop_owner'
     and nullif(trim(new.raw_user_meta_data->>'business_name'),'') is not null
     and nullif(trim(new.raw_user_meta_data->>'shop_address'),'') is not null
     and nullif(trim(new.raw_user_meta_data->>'shop_city'),'') is not null then
    insert into public.shop_profiles(
      owner_id, business_name, address, city, postal_code, country, phone,
      verification_status, is_listed
    ) values (
      new.id,
      trim(new.raw_user_meta_data->>'business_name'),
      trim(new.raw_user_meta_data->>'shop_address'),
      trim(new.raw_user_meta_data->>'shop_city'),
      nullif(trim(new.raw_user_meta_data->>'shop_postal'),''),
      coalesce(new.raw_user_meta_data->>'country','India'),
      new.raw_user_meta_data->>'phone',
      'pending', false
    );
    insert into public.role_applications(user_id, requested_role, details)
    values (new.id, 'shop_owner', jsonb_build_object(
      'applicant_name', new.raw_user_meta_data->>'full_name',
      'applicant_email', new.email,
      'applicant_phone', new.raw_user_meta_data->>'phone',
      'country', coalesce(new.raw_user_meta_data->>'country','India'),
      'business_name', new.raw_user_meta_data->>'business_name',
      'address', new.raw_user_meta_data->>'shop_address',
      'city', new.raw_user_meta_data->>'shop_city',
      'postal_code', new.raw_user_meta_data->>'shop_postal'
    )) on conflict (user_id) do nothing;
  elsif requested = 'delivery'
     and nullif(trim(new.raw_user_meta_data->>'vehicle_type'),'') is not null then
    insert into public.delivery_profiles(user_id, vehicle_type, vehicle_registration, verification_status, available)
    values (new.id, trim(new.raw_user_meta_data->>'vehicle_type'),
      nullif(trim(new.raw_user_meta_data->>'vehicle_registration'),''), 'pending', false)
    on conflict (user_id) do nothing;
    insert into public.role_applications(user_id, requested_role, details)
    values (new.id, 'delivery', jsonb_build_object(
      'applicant_name', new.raw_user_meta_data->>'full_name',
      'applicant_email', new.email,
      'applicant_phone', new.raw_user_meta_data->>'phone',
      'country', coalesce(new.raw_user_meta_data->>'country','India'),
      'vehicle_type', new.raw_user_meta_data->>'vehicle_type',
      'vehicle_registration', new.raw_user_meta_data->>'vehicle_registration'
    )) on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;

-- The user may update ordinary profile fields, but never their role or approval state.
revoke update on public.user_roles from anon, authenticated;
revoke update on public.admin_profiles from anon, authenticated;

-- Restrict sensitive shop columns: a shop owner cannot approve or list their own business.
revoke update on public.shop_profiles from anon, authenticated;
grant update (business_name, description, address, city, state, postal_code, country,
              latitude, longitude, phone, business_registration_ref)
  on public.shop_profiles to authenticated;

-- Delivery partners can edit vehicle details and availability, not verification status.
revoke update on public.delivery_profiles from anon, authenticated;
grant update (vehicle_type, vehicle_registration, available)
  on public.delivery_profiles to authenticated;

-- Admin-only review function. Approval is the only route that promotes a requested role.
create or replace function public.review_role_application(
  p_application_id uuid,
  p_decision text,
  p_review_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  application_row public.role_applications%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Administrator permission required' using errcode = '42501';
  end if;
  if p_decision not in ('approved','rejected') then
    raise exception 'Decision must be approved or rejected';
  end if;

  select * into application_row
  from public.role_applications
  where id = p_application_id
  for update;

  if not found then raise exception 'Application not found'; end if;
  if application_row.status <> 'pending' then
    raise exception 'This application has already been reviewed';
  end if;

  update public.role_applications
  set status = p_decision::public.application_status,
      reviewed_by = auth.uid(), reviewed_at = now(),
      review_note = nullif(trim(p_review_note),''), updated_at = now()
  where id = p_application_id;

  if application_row.requested_role = 'shop_owner' then
    update public.shop_profiles
      set verification_status = p_decision::public.application_status,
          is_listed = (p_decision = 'approved')
    where owner_id = application_row.user_id;
  else
    update public.delivery_profiles
      set verification_status = p_decision::public.application_status,
          available = false
    where user_id = application_row.user_id;
  end if;

  if p_decision = 'approved' then
    update public.user_roles
      set role = application_row.requested_role, status = 'approved'
    where user_id = application_row.user_id;
  end if;

  insert into public.audit_logs(actor_id, action, target_table, target_id, metadata)
  values (auth.uid(), 'role_application_' || p_decision, 'role_applications',
          p_application_id::text, jsonb_build_object('user_id', application_row.user_id,
          'requested_role', application_row.requested_role, 'note', p_review_note));

  insert into public.notifications(user_id, title, body)
  values (application_row.user_id,
    case when p_decision = 'approved' then 'FreshFold application approved' else 'FreshFold application update' end,
    case when p_decision = 'approved'
      then 'Your application has been approved. Sign in again to open your role dashboard.'
      else coalesce(nullif(trim(p_review_note),''), 'Your application was not approved. Contact FreshFold support for details.') end);
end;
$$;

revoke all on function public.review_role_application(uuid,text,text) from public, anon;
grant execute on function public.review_role_application(uuid,text,text) to authenticated;

-- Applicants can only see their own application; no direct insert/update/delete grants are added.
grant select on public.role_applications to authenticated;

-- IMPORTANT: provision the first administrator manually as the project owner.
-- First create/invite the trusted user in Supabase Authentication and verify their email.
-- Then run the following SQL separately, replacing the email exactly:
--
-- do $$ declare target_user uuid; begin
--   select id into target_user from auth.users where lower(email)=lower('owner@example.com');
--   if target_user is null then raise exception 'No Auth user found for that email'; end if;
--   insert into public.user_roles(user_id, role, status)
--     values (target_user, 'admin', 'approved')
--     on conflict (user_id) do update set role='admin', status='approved';
--   insert into public.admin_profiles(user_id)
--     values (target_user) on conflict (user_id) do nothing;
-- end $$;
--
-- Never run an admin provisioning query for an email you have not personally verified.
