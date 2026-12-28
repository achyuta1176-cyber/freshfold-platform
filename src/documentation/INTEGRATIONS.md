# Integration plan

## Google Maps
Enable Maps JavaScript API, Places API (New), Geocoding API only if address conversion is required, and Routes API if route calculation is needed. Restrict the browser key to your deployed domains and localhost during development. Use Supabase Edge Functions for privileged or server-side calls. Respect Google Maps Platform billing and terms.

## Razorpay (India)
Use Razorpay Checkout. Create an order on the server, return only the provider order ID and public key ID to the browser, then verify the payment signature server-side. Store provider IDs and verified state in `payments`. Keep Key Secret in Edge Function secrets. Test with Razorpay test mode before live activation.

## AI garment inspection
Upload photos to a private Storage bucket. Call a Supabase Edge Function that validates the caller and image, invokes a vision model with a strict JSON schema, and stores observations with confidence/uncertainty. AI cannot reliably infer hidden fabric composition; require a trained human to confirm care instructions and existing damage.

## Notifications
Use database notifications for in-app updates. Add an Edge Function and a provider such as a transactional email service for email. Add Firebase Cloud Messaging only when the Android client is introduced.
