-- FreshFold garment photo inspection integration.
-- Safe to apply to an existing project: adds the missing view_side field and
-- creates ai_inspections only when it does not already exist.

alter table public.clothing_photos
  add column if not exists view_side text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.clothing_photos'::regclass
      and conname = 'clothing_photos_view_side_check'
  ) then
    alter table public.clothing_photos
      add constraint clothing_photos_view_side_check
      check (view_side is null or view_side in ('front','back','detail'));
  end if;
end $$;

create table if not exists public.ai_inspections (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  before_image text,
  after_image text,
  ai_status text not null default 'pending',
  ai_explanation text,
  customer_decision text,
  reclean_status text,
  created_at timestamptz not null default now()
);
alter table public.ai_inspections enable row level security;

-- Remove the broad insert policy from the starter migration so customers
-- cannot write after-cleaning records and shops cannot write before-cleaning records.
drop policy if exists "photos uploader participant" on public.clothing_photos;
create policy "photos role stage upload" on public.clothing_photos for insert
with check (
  uploaded_by = auth.uid()
  and exists (
    select 1 from public.orders o
    where o.id = order_id and (
      (photo_stage = 'before' and o.customer_id = auth.uid())
      or (photo_stage = 'after' and exists (
        select 1 from public.shop_profiles s
        where s.id = o.shop_id and s.owner_id = auth.uid()
      ))
      or public.is_admin()
    )
  )
);

-- Photo records remain readable only to the order participants (existing SELECT
-- policy is retained). Add the AI-inspection row permissions for the same parties.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='ai_inspections' and policyname='AI inspection visible participants') then
    create policy "AI inspection visible participants" on public.ai_inspections for select
    using (exists (
      select 1 from public.orders o
      where o.id = order_id and (
        o.customer_id = auth.uid()
        or public.is_admin()
        or exists (select 1 from public.shop_profiles s where s.id=o.shop_id and s.owner_id=auth.uid())
      )
    ));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='ai_inspections' and policyname='Shop creates AI inspection record') then
    create policy "Shop creates AI inspection record" on public.ai_inspections for insert
    with check (exists (
      select 1 from public.orders o join public.shop_profiles s on s.id=o.shop_id
      where o.id=order_id and s.owner_id=auth.uid()
    ) or public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='ai_inspections' and policyname='Participants update AI inspection decision') then
    create policy "Participants update AI inspection decision" on public.ai_inspections for update
    using (exists (
      select 1 from public.orders o
      where o.id=order_id and (
        o.customer_id=auth.uid()
        or public.is_admin()
        or exists (select 1 from public.shop_profiles s where s.id=o.shop_id and s.owner_id=auth.uid())
      )
    ))
    with check (exists (
      select 1 from public.orders o
      where o.id=order_id and (
        o.customer_id=auth.uid()
        or public.is_admin()
        or exists (select 1 from public.shop_profiles s where s.id=o.shop_id and s.owner_id=auth.uid())
      )
    ));
  end if;
end $$;

-- Private bucket. If it already exists, this updates only its privacy/size/MIME settings.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('garment-inspections','garment-inspections',false,12582912,
        array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public=false, file_size_limit=12582912,
    allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "FreshFold customer before photo upload" on storage.objects;
create policy "FreshFold customer before photo upload" on storage.objects for insert to authenticated
with check (
  bucket_id='garment-inspections'
  and split_part(name,'/',1)='orders'
  and split_part(name,'/',3)='before'
  and split_part(name,'/',4) in ('front','back','detail')
  and split_part(name,'/',5)<>''
  and exists (
    select 1 from public.orders o
    where o.id::text=split_part(name,'/',2) and o.customer_id=auth.uid()
  )
);

drop policy if exists "FreshFold shop after photo upload" on storage.objects;
create policy "FreshFold shop after photo upload" on storage.objects for insert to authenticated
with check (
  bucket_id='garment-inspections'
  and split_part(name,'/',1)='orders'
  and split_part(name,'/',3)='after'
  and split_part(name,'/',4) in ('front','back','detail')
  and split_part(name,'/',5)<>''
  and exists (
    select 1 from public.orders o
    join public.shop_profiles s on s.id=o.shop_id
    where o.id::text=split_part(name,'/',2) and s.owner_id=auth.uid()
  )
);

drop policy if exists "FreshFold participants view garment photos" on storage.objects;
create policy "FreshFold participants view garment photos" on storage.objects for select to authenticated
using (
  bucket_id='garment-inspections'
  and split_part(name,'/',1)='orders'
  and split_part(name,'/',3) in ('before','after')
  and split_part(name,'/',4) in ('front','back','detail')
  and split_part(name,'/',5)<>''
  and exists (
    select 1 from public.orders o
    where o.id::text=split_part(name,'/',2)
      and (
        o.customer_id=auth.uid()
        or public.is_admin()
        or exists (
          select 1 from public.shop_profiles s
          where s.id=o.shop_id and s.owner_id=auth.uid()
        )
      )
  )
);

-- This integration stores and displays photographs and customer decisions.
-- It does not perform AI image analysis; connect a trusted server-side model separately.
