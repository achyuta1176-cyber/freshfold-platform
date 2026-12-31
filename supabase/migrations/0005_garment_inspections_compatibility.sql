-- Upgrade path for databases where the earlier ai_inspections migration ran.
-- Fresh installations already have garment_inspections from migration 0004.
DO $$
BEGIN
  IF to_regclass('public.ai_inspections') IS NOT NULL
     AND to_regclass('public.garment_inspections') IS NULL THEN
    ALTER TABLE public.ai_inspections RENAME TO garment_inspections;
  END IF;

  IF to_regclass('public.garment_inspections') IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema='public' AND table_name='garment_inspections' AND column_name='ai_status'
     )
     AND NOT EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema='public' AND table_name='garment_inspections' AND column_name='inspection_status'
     ) THEN
    ALTER TABLE public.garment_inspections RENAME COLUMN ai_status TO inspection_status;
  END IF;
END $$;

-- Remove the legacy AI-only explanation field if it exists.
ALTER TABLE public.garment_inspections DROP COLUMN IF EXISTS ai_explanation;
