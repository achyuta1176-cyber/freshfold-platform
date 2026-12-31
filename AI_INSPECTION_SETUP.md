# FreshFold AI Inspection Photo Integration

## What changed
- Replaced the customer AI inspection placeholder with a live order-linked garment photo workflow.
- Added the same workflow to the laundry-shop **Quality inspection** screen.
- Added front, back and detail views; phone-camera input; file upload; desktop webcam capture; preview/retake; private Supabase Storage upload; and signed-URL photo gallery.
- After a shop uploads an after-cleaning photo, the app creates or updates the matching `ai_inspections` row so the customer can approve or request re-cleaning.

## Apply the database migration
1. Open Supabase Dashboard → SQL Editor.
2. Open `supabase/migrations/0004_garment_photo_inspection.sql` from this ZIP.
3. Run the full SQL once.
4. Confirm the `garment-inspections` bucket exists and is **private**.

The migration adds `clothing_photos.view_side` if missing, creates `ai_inspections` only if missing, and configures participant access policies. It replaces the starter migration's broad `photos uploader participant` INSERT policy with role/stage-specific access.

## App environment
Keep the existing `.env.local` values:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Never put a Supabase service-role key in the browser app.

## Photo workflow
- Customer: uploads `before` photos.
- Shop owner: uploads `after` photos.
- Both can choose front, back or detail.
- Phone camera input uses the browser's camera chooser. Desktop webcam capture requires camera permission and a secure HTTPS origin (Vercel is HTTPS).
- Images are uploaded to `garment-inspections` using paths of the form:
  `orders/<order-id>/<before|after>/<front|back|detail>/<file>`
- Metadata is written to `public.clothing_photos`; the gallery requests 20-minute signed URLs after the participant-authorized database query.

## Important limitation
This is a secure photo capture, storage, review and customer-decision workflow. It does **not** perform genuine AI stain/damage recognition yet. The UI does not claim that a model has analyzed the garment. A trusted server-side AI endpoint still needs to be connected before presenting automated findings.
