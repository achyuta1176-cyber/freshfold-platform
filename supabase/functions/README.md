# Supabase Edge Functions

## `inspect-garment`

Deploy: `supabase functions deploy inspect-garment`

This function securely registers a shop's after-treatment garment photo for customer review. It verifies the authenticated user, shop ownership, order, photo metadata and private Storage object, then creates or updates `public.garment_inspections`. It does not call an AI or vision provider.

Required Supabase-managed environment values: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. Do not put the service-role key in frontend environment variables.

## Razorpay payment functions

Deploy:

```bash
supabase functions deploy create-payment-order
supabase functions deploy verify-payment
```

Set these server-side secrets in Supabase Dashboard → Edge Functions → Secrets:

- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`

`create-payment-order` checks the signed-in customer owns the order and reads the amount from `orders.final_total` or `orders.estimated_total`. `verify-payment` validates the Razorpay HMAC signature before marking `payments.status = captured` and `orders.payment_status = paid`. Apply migration `0006_order_payment_status.sql` before using payment functions.

The browser receives only the Razorpay public key ID and provider order details. Never expose `RAZORPAY_KEY_SECRET` or `SUPABASE_SERVICE_ROLE_KEY` in Vite variables.

## Other production functions to implement before enabling their features

- `admin-review-application`: authorize with `public.is_admin()` and record an audit event.
- `send-notification`: authorize the triggering event and send email, push or in-app notifications.

Do not treat the payment or external-notification features as live until their functions, secrets, webhooks and integration tests are configured.
