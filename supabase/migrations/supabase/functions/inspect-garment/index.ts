
-- ============================================================
-- FRESHFOLD: COMPLETE GARMENT PHOTO INSPECTION DATABASE SETUP
-- Edge Function: inspect-garment
-- Database table: garment_inspections
-- No AI image analysis.
-- ============================================================

-- 1. Add view_side to clothing_photos.

ALTER TABLE public.clothing_photos
ADD COLUMN IF NOT EXISTS view_side TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.clothing_photos'::regclass
      AND conname = 'clothing_photos_view_side_check'
  ) THEN
    ALTER TABLE public.clothing_photos
    ADD CONSTRAINT clothing_photos_view_side_check
    CHECK (
      view_side IS NULL
      OR view_side IN ('front', 'back', 'detail')
    );
  END IF;
END $$;


-- 2. Create garment_inspections table.

CREATE TABLE IF NOT EXISTS public.garment_inspections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  order_id UUID NOT NULL
    REFERENCES public.orders(id) ON DELETE CASCADE,

  before_image TEXT,
  after_image TEXT,

  inspection_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (
      inspection_status IN (
        'pending',
        'awaiting_customer',
        'approved',
        'reclean_requested'
      )
    ),

  customer_decision TEXT NOT NULL DEFAULT 'pending'
    CHECK (
      customer_decision IN (
        'pending',
        'approved',
        'reclean_requested'
      )
    ),

  reclean_status TEXT,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS garment_inspections_order_id_idx
ON public.garment_inspections(order_id);

ALTER TABLE public.garment_inspections
ENABLE ROW LEVEL SECURITY;


-- 3. Configure clothing photo upload permissions.

DROP POLICY IF EXISTS "photos uploader participant"
ON public.clothing_photos;

DROP POLICY IF EXISTS "photos role stage upload"
ON public.clothing_photos;

DROP POLICY IF EXISTS "FreshFold photo stage upload"
ON public.clothing_photos;

CREATE POLICY "FreshFold photo stage upload"
ON public.clothing_photos
FOR INSERT
TO authenticated
WITH CHECK (
  uploaded_by = auth.uid()
  AND EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.id = order_id
    AND (
      (
        photo_stage = 'before'
        AND o.customer_id = auth.uid()
      )
      OR
      (
        photo_stage = 'after'
        AND EXISTS (
          SELECT 1
          FROM public.shop_profiles s
          WHERE s.id = o.shop_id
          AND s.owner_id = auth.uid()
        )
      )
      OR public.is_admin()
    )
  )
);


-- 4. Inspection SELECT policy.

DROP POLICY IF EXISTS
"Garment inspection visible participants"
ON public.garment_inspections;

CREATE POLICY "Garment inspection visible participants"
ON public.garment_inspections
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.id = order_id
    AND (
      o.customer_id = auth.uid()
      OR public.is_admin()
      OR EXISTS (
        SELECT 1
        FROM public.shop_profiles s
        WHERE s.id = o.shop_id
        AND s.owner_id = auth.uid()
      )
    )
  )
);


-- 5. Inspection INSERT policy.

DROP POLICY IF EXISTS
"Shop creates garment inspection"
ON public.garment_inspections;

CREATE POLICY "Shop creates garment inspection"
ON public.garment_inspections
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_admin()
  OR EXISTS (
    SELECT 1
    FROM public.orders o
    JOIN public.shop_profiles s ON s.id = o.shop_id
    WHERE o.id = order_id
    AND s.owner_id = auth.uid()
  )
);


-- 6. Inspection UPDATE policy.

DROP POLICY IF EXISTS
"Participants update garment inspection"
ON public.garment_inspections;

CREATE POLICY "Participants update garment inspection"
ON public.garment_inspections
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.id = order_id
    AND (
      o.customer_id = auth.uid()
      OR public.is_admin()
      OR EXISTS (
        SELECT 1
        FROM public.shop_profiles s
        WHERE s.id = o.shop_id
        AND s.owner_id = auth.uid()
      )
    )
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.id = order_id
    AND (
      o.customer_id = auth.uid()
      OR public.is_admin()
      OR EXISTS (
        SELECT 1
        FROM public.shop_profiles s
        WHERE s.id = o.shop_id
        AND s.owner_id = auth.uid()
      )
    )
  )
);


-- 7. Create private storage bucket.

INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'garment-inspections',
  'garment-inspections',
  false,
  12582912,
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp'
  ]
)
ON CONFLICT (id)
DO UPDATE SET
  public = false,
  file_size_limit = 12582912,
  allowed_mime_types = ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp'
  ];


-- 8. Customer before-photo upload policy.

DROP POLICY IF EXISTS
"FreshFold customer before photo upload"
ON storage.objects;

CREATE POLICY "FreshFold customer before photo upload"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'garment-inspections'
  AND split_part(name, '/', 1) = 'orders'
  AND split_part(name, '/', 3) = 'before'
  AND split_part(name, '/', 4) IN ('front', 'back', 'detail')
  AND split_part(name, '/', 5) <> ''
  AND EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.id::text = split_part(name, '/', 2)
    AND o.customer_id = auth.uid()
  )
);


-- 9. Shop after-photo upload policy.

DROP POLICY IF EXISTS
"FreshFold shop after photo upload"
ON storage.objects;

CREATE POLICY "FreshFold shop after photo upload"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'garment-inspections'
  AND split_part(name, '/', 1) = 'orders'
  AND split_part(name, '/', 3) = 'after'
  AND split_part(name, '/', 4) IN ('front', 'back', 'detail')
  AND split_part(name, '/', 5) <> ''
  AND EXISTS (
    SELECT 1
    FROM public.orders o
    JOIN public.shop_profiles s ON s.id = o.shop_id
    WHERE o.id::text = split_part(name, '/', 2)
    AND s.owner_id = auth.uid()
  )
);


-- 10. Participants can view garment photos.

DROP POLICY IF EXISTS
"FreshFold participants view garment photos"
ON storage.objects;

CREATE POLICY "FreshFold participants view garment photos"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'garment-inspections'
  AND split_part(name, '/', 1) = 'orders'
  AND split_part(name, '/', 3) IN ('before', 'after')
  AND split_part(name, '/', 4) IN ('front', 'back', 'detail')
  AND split_part(name, '/', 5) <> ''
  AND EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.id::text = split_part(name, '/', 2)
    AND (
      o.customer_id = auth.uid()
      OR public.is_admin()
      OR EXISTS (
        SELECT 1
        FROM public.shop_profiles s
        WHERE s.id = o.shop_id
        AND s.owner_id = auth.uid()
      )
    )
  )
);


-- ============================================================
-- REQUIRED APPLICATION CODE CONNECTION
-- ============================================================
--
-- EDGE FUNCTION FILE:
-- supabase/functions/inspect-garment/index.ts
--
-- The Edge Function must use:
--
-- supabase.from('garment_inspections')
--
-- It must save:
--
-- inspection_status: 'awaiting_customer'
-- customer_decision: 'pending'
-- reclean_status: null
--
-- REACT FILE:
-- src/components/InspectionWorkspace.tsx
--
-- Replace every:
--
-- .from('ai_inspections')
--
-- With:
--
-- .from('garment_inspections')
--
-- Replace old ai_status references with inspection_status.
--
-- Invoke the Edge Function using:
--
-- supabase.functions.invoke('inspect-garment', {
--   body: {
--     order_id: selectedOrder,
--     after_image: path
--   }
-- })
--
-- IMPORTANT:
-- These application instructions are comments, not executable SQL.
-- The Edge Function and React file must be updated separately.
--
-- ============================================================
-- END OF FRESHFOLD GARMENT INSPECTION DATABASE SETUP
-- ============================================================
