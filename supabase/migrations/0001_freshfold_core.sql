-- FreshFold core schema. Run in Supabase SQL Editor on a NEW project.
-- This migration intentionally does not create public administrator signup.
create extension if not exists pgcrypto;

create type public.app_role as enum ('customer','shop_owner','delivery','admin');
create type public.application_status as enum ('pending','approved','rejected','suspended');
create type public.order_status as enum (
  'placed','accepted','pickup_scheduled','collected','received_at_shop',
  'inspection','cleaning','quality_check','ready_for_delivery',
  'out_for_delivery','delivered','cancelled','rejected'
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text,
  phone text,
  country text not null default 'India',
  preferred_language text not null default 'en',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null default 'customer',
  status public.application_status not null default 'approved',
  created_at timestamptz not null default now()
);

create table public.customer_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  marketing_opt_in boolean not null default false
);

create table public.shop_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles(id) on delete cascade,
  business_name text not null,
  description text,
  address text not null,
  city text,
  state text,
  postal_code text,
  country text not null default 'India',
  latitude double precision,
  longitude double precision,
  phone text,
  business_registration_ref text,
  verification_status public.application_status not null default 'pending',
  is_listed boolean not null default false,
  created_at timestamptz not null default now(),
  check (latitude is null or latitude between -90 and 90),
  check (longitude is null or longitude between -180 and 180)
);

create table public.delivery_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  vehicle_type text,
  vehicle_registration text,
  verification_status public.application_status not null default 'pending',
  available boolean not null default false
);

create table public.admin_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  provisioned_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.service_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true
);

create table public.shop_services (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shop_profiles(id) on delete cascade,
  category_id uuid references public.service_categories(id),
  name text not null,
  description text,
  pricing_unit text not null check (pricing_unit in ('piece','kg','pair','set')),
  price numeric(12,2) not null check (price >= 0),
  minimum_quantity numeric(10,2) not null default 1 check (minimum_quantity > 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.shop_operating_hours (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shop_profiles(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  opens_at time,
  closes_at time,
  closed boolean not null default false,
  unique(shop_id, weekday)
);

create table public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  label text not null default 'Home',
  address_line text not null,
  city text,
  state text,
  postal_code text,
  country text not null,
  latitude double precision,
  longitude double precision,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity unique,
  customer_id uuid not null references public.profiles(id),
  shop_id uuid not null references public.shop_profiles(id),
  status public.order_status not null default 'placed',
  pickup_address_id uuid references public.customer_addresses(id),
  pickup_address_snapshot jsonb not null,
  requested_pickup_at timestamptz,
  requested_delivery_at timestamptz,
  special_instructions text,
  estimated_total numeric(12,2) not null default 0 check (estimated_total >= 0),
  final_total numeric(12,2) check (final_total is null or final_total >= 0),
  currency char(3) not null default 'INR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  service_id uuid references public.shop_services(id),
  garment_category text not null,
  description text,
  quantity numeric(10,2) not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  line_total numeric(12,2) generated always as (quantity * unit_price) stored
);

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  changed_by uuid references public.profiles(id),
  old_status public.order_status,
  new_status public.order_status not null,
  note text,
  created_at timestamptz not null default now()
);

create table public.pickup_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  requested_at timestamptz not null,
  status text not null default 'requested',
  confirmation_code_hash text,
  created_at timestamptz not null default now()
);

create table public.delivery_assignments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  delivery_user_id uuid references public.delivery_profiles(user_id),
  task_type text not null check (task_type in ('pickup','return')),
  status text not null default 'offered',
  assigned_by uuid references public.profiles(id),
  accepted_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.clothing_inspections (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  inspected_by uuid references public.profiles(id),
  garment_category text,
  visible_condition text,
  detected_stains jsonb not null default '[]'::jsonb,
  visible_damage jsonb not null default '[]'::jsonb,
  recommended_care text,
  confidence numeric(5,4) check (confidence between 0 and 1),
  ai_disclaimer text not null default 'AI observations are suggestions and require human confirmation.',
  customer_acknowledged_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.clothing_photos (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  inspection_id uuid references public.clothing_inspections(id) on delete cascade,
  storage_path text not null,
  photo_stage text not null check (photo_stage in ('before','after','damage')),
  uploaded_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  customer_id uuid not null references public.profiles(id),
  provider text not null,
  provider_order_id text,
  provider_payment_id text,
  amount numeric(12,2) not null check (amount >= 0),
  currency char(3) not null default 'INR',
  status text not null default 'created' check (status in ('created','authorized','captured','failed','refunded')),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id),
  amount numeric(12,2) not null check (amount > 0),
  reason text,
  provider_refund_id text,
  status text not null default 'requested',
  created_at timestamptz not null default now()
);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id),
  invoice_number text not null unique,
  amount numeric(12,2) not null,
  currency char(3) not null default 'INR',
  issued_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id),
  customer_id uuid not null references public.profiles(id),
  shop_id uuid not null references public.shop_profiles(id),
  rating smallint not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);

create table public.complaints (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id),
  raised_by uuid not null references public.profiles(id),
  subject text not null,
  details text not null,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create table public.platform_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  action text not null,
  target_table text,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index orders_customer_idx on public.orders(customer_id, created_at desc);
create index orders_shop_idx on public.orders(shop_id, created_at desc);
create index delivery_assignments_user_idx on public.delivery_assignments(delivery_user_id, status);
create index shop_services_shop_idx on public.shop_services(shop_id) where active;
create index shop_location_idx on public.shop_profiles(latitude, longitude) where is_listed;
create index notifications_user_idx on public.notifications(user_id, created_at desc);

-- Profile creation from Supabase Auth metadata. Requested role is not trusted as an authority:
-- all public signups receive customer role. Shop/delivery approval and admin provisioning
-- must be performed by trusted server-side procedures.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id, full_name, email, phone, country)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name',''),
    new.email,
    new.raw_user_meta_data->>'phone',
    coalesce(new.raw_user_meta_data->>'country','India')
  ) on conflict (id) do nothing;

  insert into public.user_roles(user_id, role, status)
  values (new.id, 'customer', 'approved') on conflict (user_id) do nothing;

  insert into public.customer_profiles(user_id)
  values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.current_role()
returns public.app_role language sql stable security definer set search_path = public
as $$
  select role from public.user_roles where user_id = auth.uid()
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$
  select exists(select 1 from public.user_roles where user_id = auth.uid() and role = 'admin' and status = 'approved')
$$;

-- Enable RLS on every application table.
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','user_roles','customer_profiles','shop_profiles','delivery_profiles',
    'admin_profiles','service_categories','shop_services','shop_operating_hours',
    'customer_addresses','orders','order_items','order_status_history','pickup_requests',
    'delivery_assignments','clothing_inspections','clothing_photos','payments','refunds',
    'invoices','notifications','reviews','complaints','platform_settings','audit_logs'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Profiles and role assignments: users may read/update their own basic profile only.
create policy "profile select own or admin" on public.profiles for select
using (id = auth.uid() or public.is_admin());
create policy "profile update own" on public.profiles for update
using (id = auth.uid()) with check (id = auth.uid());
create policy "roles read own or admin" on public.user_roles for select
using (user_id = auth.uid() or public.is_admin());
create policy "customer profile own" on public.customer_profiles for all
using (user_id = auth.uid() or public.is_admin())
with check (user_id = auth.uid() or public.is_admin());
create policy "shop owner read own or admin" on public.shop_profiles for select
using (owner_id = auth.uid() or (is_listed and verification_status = 'approved') or public.is_admin());
create policy "shop owner update own pending" on public.shop_profiles for update
using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "shop owner insert own" on public.shop_profiles for insert
with check (owner_id = auth.uid());
create policy "delivery own or admin" on public.delivery_profiles for select
using (user_id = auth.uid() or public.is_admin());
create policy "delivery update own limited" on public.delivery_profiles for update
using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "admin profile self read" on public.admin_profiles for select
using (user_id = auth.uid() or public.is_admin());

create policy "categories public read active" on public.service_categories for select
using (active = true or public.is_admin());
create policy "services public read approved shops" on public.shop_services for select
using (
  exists(select 1 from public.shop_profiles s where s.id = shop_id and s.is_listed and s.verification_status = 'approved')
  or exists(select 1 from public.shop_profiles s where s.id = shop_id and s.owner_id = auth.uid())
  or public.is_admin()
);
create policy "shop owner manage own services" on public.shop_services for all
using (exists(select 1 from public.shop_profiles s where s.id = shop_id and s.owner_id = auth.uid()) or public.is_admin())
with check (exists(select 1 from public.shop_profiles s where s.id = shop_id and s.owner_id = auth.uid()) or public.is_admin());
create policy "hours public or own" on public.shop_operating_hours for select
using (exists(select 1 from public.shop_profiles s where s.id = shop_id and (s.is_listed or s.owner_id = auth.uid())) or public.is_admin());
create policy "owner manage hours" on public.shop_operating_hours for all
using (exists(select 1 from public.shop_profiles s where s.id = shop_id and s.owner_id = auth.uid()) or public.is_admin())
with check (exists(select 1 from public.shop_profiles s where s.id = shop_id and s.owner_id = auth.uid()) or public.is_admin());

create policy "addresses own" on public.customer_addresses for all
using (customer_id = auth.uid() or public.is_admin())
with check (customer_id = auth.uid() or public.is_admin());

create policy "orders visible to participants" on public.orders for select
using (
  customer_id = auth.uid()
  or exists(select 1 from public.shop_profiles s where s.id = shop_id and s.owner_id = auth.uid())
  or exists(select 1 from public.delivery_assignments d where d.order_id = id and d.delivery_user_id = auth.uid())
  or public.is_admin()
);
create policy "customer create order" on public.orders for insert
with check (customer_id = auth.uid() and exists(
  select 1 from public.shop_profiles s where s.id = shop_id and s.is_listed and s.verification_status = 'approved'
));
create policy "participant order update limited by app" on public.orders for update
using (
  exists(select 1 from public.shop_profiles s where s.id = shop_id and s.owner_id = auth.uid())
  or public.is_admin()
)
with check (
  exists(select 1 from public.shop_profiles s where s.id = shop_id and s.owner_id = auth.uid())
  or public.is_admin()
);
create policy "order items participants" on public.order_items for select
using (exists(select 1 from public.orders o where o.id = order_id and (
  o.customer_id = auth.uid()
  or exists(select 1 from public.shop_profiles s where s.id = o.shop_id and s.owner_id = auth.uid())
  or public.is_admin()
)));
create policy "customer add order items" on public.order_items for insert
with check (exists(select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid()));
create policy "order history participants" on public.order_status_history for select
using (exists(select 1 from public.orders o where o.id = order_id and (
  o.customer_id = auth.uid() or exists(select 1 from public.shop_profiles s where s.id=o.shop_id and s.owner_id=auth.uid())
  or exists(select 1 from public.delivery_assignments d where d.order_id=o.id and d.delivery_user_id=auth.uid())
  or public.is_admin()
)));
create policy "order history insert participant" on public.order_status_history for insert
with check (changed_by = auth.uid() and exists(select 1 from public.orders o where o.id=order_id and (
  o.customer_id=auth.uid() or exists(select 1 from public.shop_profiles s where s.id=o.shop_id and s.owner_id=auth.uid())
  or public.is_admin()
)));

create policy "pickup visible participants" on public.pickup_requests for select
using (exists(select 1 from public.orders o where o.id=order_id and (o.customer_id=auth.uid() or public.is_admin()
  or exists(select 1 from public.shop_profiles s where s.id=o.shop_id and s.owner_id=auth.uid()))));
create policy "delivery assignment visible participants" on public.delivery_assignments for select
using (delivery_user_id=auth.uid() or public.is_admin() or exists(
  select 1 from public.orders o join public.shop_profiles s on s.id=o.shop_id
  where o.id=order_id and (o.customer_id=auth.uid() or s.owner_id=auth.uid())
));

create policy "inspection visible participants" on public.clothing_inspections for select
using (exists(select 1 from public.orders o where o.id=order_id and (
  o.customer_id=auth.uid() or public.is_admin() or exists(select 1 from public.shop_profiles s where s.id=o.shop_id and s.owner_id=auth.uid())
)));
create policy "shop staff add inspection" on public.clothing_inspections for insert
with check (inspected_by=auth.uid() and exists(select 1 from public.orders o join public.shop_profiles s on s.id=o.shop_id where o.id=order_id and s.owner_id=auth.uid()));
create policy "photos visible participants" on public.clothing_photos for select
using (exists(select 1 from public.orders o where o.id=order_id and (
  o.customer_id=auth.uid() or public.is_admin() or exists(select 1 from public.shop_profiles s where s.id=o.shop_id and s.owner_id=auth.uid())
)));
create policy "photos uploader participant" on public.clothing_photos for insert
with check (uploaded_by=auth.uid() and exists(select 1 from public.orders o where o.id=order_id and (
  o.customer_id=auth.uid() or exists(select 1 from public.shop_profiles s where s.id=o.shop_id and s.owner_id=auth.uid())
)));

create policy "payments customer read or admin" on public.payments for select
using (customer_id=auth.uid() or public.is_admin());
create policy "refunds admin read" on public.refunds for select using (public.is_admin());
create policy "invoice participants read" on public.invoices for select
using (exists(select 1 from public.orders o where o.id=order_id and (o.customer_id=auth.uid() or public.is_admin()
  or exists(select 1 from public.shop_profiles s where s.id=o.shop_id and s.owner_id=auth.uid()))));
create policy "notifications own" on public.notifications for select using (user_id=auth.uid() or public.is_admin());
create policy "notifications update own" on public.notifications for update using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy "reviews public read" on public.reviews for select using (true);
create policy "customer create review" on public.reviews for insert with check (customer_id=auth.uid());
create policy "complaints own or admin" on public.complaints for select using (raised_by=auth.uid() or public.is_admin());
create policy "complaints create own" on public.complaints for insert with check (raised_by=auth.uid());
create policy "settings read" on public.platform_settings for select using (true);
create policy "audit admin only" on public.audit_logs for select using (public.is_admin());

-- Admins are provisioned out-of-band by the project owner using the Supabase SQL editor
-- after verifying the target auth.users record. Never expose service_role to the browser.
-- Example (replace UUID after creating a trusted account):
-- insert into public.user_roles(user_id, role, status) values ('USER_UUID','admin','approved');
-- insert into public.admin_profiles(user_id) values ('USER_UUID');
