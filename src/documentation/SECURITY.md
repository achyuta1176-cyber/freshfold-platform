# Security boundaries

- Browser code contains only the Supabase publishable/anon key. RLS is mandatory.
- Never trust role, price, payment state, shop approval, delivery assignment, or order status sent by the browser.
- Shop and delivery approval, admin provisioning, payment verification, refunds and AI provider calls must execute server-side.
- Keep private identity documents and clothing inspection images in private Supabase Storage buckets with scoped policies and signed URLs.
- Restrict Google Maps browser keys by allowed website referrers and enabled APIs. Apply quotas and billing alerts.
- Add rate limits, audit trails, validation, abuse monitoring and account deletion before launch.
- Do not store card data. Let the payment provider handle payment details.
- The supplied RLS migration is an initial baseline and requires security testing before production use.
