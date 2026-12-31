
# Supabase Edge Functions (server-side secrets only)

Create and deploy these functions before enabling the associated production features.

## 1. `create-payment-order`

- Verify the authenticated user's ownership or participation in the order.
- Calculate the payable amount using trusted database prices.
- Create the Razorpay order on the server.
- Store the Razorpay key secret only in Supabase Edge Function secrets.
- Never trust an amount supplied directly by the browser.

## 2. `verify-payment`

- Verify the Razorpay payment signature on the server.
- Confirm the payment belongs to the correct user and order.
- Update the payment status and order financial state only after successful verification.
- Never accept a browser-supplied `paid=true` value as proof of payment.

## 3. `inspect-garment`

**Purpose:** Securely register a shop's completed garment photographs and make them available for customer review.

Function location:

`supabase/functions/inspect-garment/index.ts`

### Required workflow

1. The customer or shop uploads garment photographs through the existing `InspectionWorkspace.tsx` interface.
2. Photographs are stored in the private Supabase Storage bucket:
   `garment-inspections`
3. Each photograph's metadata is registered in:
   `public.clothing_photos`
4. When the shop submits an after-treatment photograph, the frontend invokes:
   `supabase.functions.invoke('inspect-garment', ...)`
5. The Edge Function authenticates the caller and verifies that the caller is authorized for the order.
6. It validates the order ID, photograph path, upload metadata and photograph availability.
7. It retrieves the corresponding before-treatment photograph when available.
8. It creates or updates the corresponding record in:
   `public.ai_inspections`
9. The record is marked as awaiting customer review:
   - `ai_status`: `awaiting_customer`
   - `customer_decision`: `pending`
   - `reclean_status`: `null`
10. The customer can review the before-and-after photographs and approve the result or request re-cleaning.

### Database requirements

The function uses these existing database tables:

- `public.orders`
- `public.clothing_photos`
- `public.ai_inspections`
- `public.shop_profiles`
- `public.profiles`

The `ai_inspections` table name is retained for compatibility with the existing application. It does not mean that AI image analysis is being performed.

### Storage requirements

Use the private bucket:

`garment-inspections`

Allowed image formats:

- JPEG
- PNG
- WebP

Maximum file size:

`12 MB`

Storage paths must follow the existing application structure:

`orders/{order_id}/{stage}/{side}/{filename}`

Examples:

- `orders/{order_id}/before/front/image.jpg`
- `orders/{order_id}/after/front/image.jpg`

### Security requirements

- Require a valid authenticated Supabase user.
- Verify order and shop ownership before processing.
- Validate the uploaded photograph's order, stage and storage path.
- Keep the Supabase service-role key on the server only.
- Never expose service-role credentials in frontend code.
- Use the existing Supabase Row Level Security policies.
- Do not allow customers to submit shop after-treatment photographs as shop uploads.

### Important limitation

`inspect-garment` currently handles secure photograph registration and customer review. It does not call Gemini or another AI vision provider, and it does not automatically detect stains, fabric damage or cleaning quality.

Any quality decision must be made by an employee and confirmed by the customer.

## 4. `admin-review-application`

- Verify the caller using `public.is_admin()`.
- Record application approval or rejection.
- Save the review result and relevant details.
- Maintain an audit log of administrative actions.

## 5. `send-notification`

- Authorize the event that triggers the notification.
- Send the appropriate email, push or in-app notification.
- Keep email and push-provider secrets on the server.
- Prevent unauthorized users from triggering notifications.

---

## Supabase secrets

Set the required secrets using the Supabase CLI or:

Dashboard → Edge Functions → Secrets

Examples:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`

Only add the secrets required by each function.

Never add provider secrets to frontend `VITE_` variables.

## Deploy the garment inspection function

From the project root, run:

```bash
supabase functions deploy inspect-garment
```

The function must exist at:

```text
supabase/
  functions/
    inspect-garment/
      index.ts
```

## Production security checklist

The included SQL is a core schema foundation, not a complete commercial security audit.

Before production:

- Add transactional RPCs for order creation and status transitions.
- Add stricter column-level update controls.
- Review all Storage bucket policies.
- Add rate limits to sensitive endpoints.
- Add audit triggers for important operations.
- Test customer and shop permissions.
- Test payment verification and failure cases.
- Test photograph uploads, customer approval and re-cleaning requests.
- Verify all Edge Functions in a staging environment before production deployment.
