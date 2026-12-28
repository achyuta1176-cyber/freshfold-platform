# Supabase Edge Functions (server-side secrets only)

Create these functions before enabling the associated production features:

1. `create-payment-order`: verify user/order ownership, calculate amount from database prices, create provider order using Razorpay key secret stored as an Edge Function secret.
2. `verify-payment`: verify Razorpay signature on the server, then update payment status and order financial state. Never accept a browser-supplied `paid=true`.
3. `ai-clothing-inspection`: authorize order participant, validate image type/size, call vision provider using server-side secret, persist structured observations with uncertainty, and require employee/customer confirmation.
4. `admin-review-application`: verify caller using `public.is_admin()` and record approval/rejection plus audit log.
5. `send-notification`: authorize event and send email/push/in-app notification.

Set secrets with Supabase CLI or Dashboard -> Edge Functions -> Secrets. Never add provider secrets to VITE_ variables.

The included SQL is a core schema foundation, not a complete commercial security audit. Before production, add transactional RPCs for order creation/status transitions, stricter column-level update controls, storage bucket policies, rate limits, audit triggers, and integration tests.
