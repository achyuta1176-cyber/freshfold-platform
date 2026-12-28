# FreshFold — independent application starter

This is a **new project**. It does not modify or depend on your previous FreshFold files.

## What is included now
- Premium dark welcome page with a seven-panel Indian textile-inspired ribbon.
- Wardrobe-inspired role selection with language and country choice.
- Separate role entry points for customer, shop owner, delivery partner and administrator.
- Supabase email/password registration and sign-in wiring (real auth only; no fake success).
- Public administrator registration blocked in the UI.
- Four role-specific dashboard navigation shells.
- Responsive desktop/mobile styling.
- Supabase PostgreSQL core schema and initial RLS policies.
- Secure shop-owner and delivery application submission with administrator approval migration.
- Database-authoritative role lookup after login; the selected role in the browser never grants access.
- Administrator-only approval RPC and first-admin SQL provisioning template.
- Environment-variable template and setup instructions.

## Important implementation status
This is the Supabase authentication and role-management milestone, not a finished production marketplace. Maps, Razorpay payments, AI vision, push notifications, full order mutations, additional business profile workflows and Android packaging still require their server-side functions, credentials and end-to-end tests. The dashboard currently displays honest empty states rather than fabricated data.

## Requirements
- Windows 10/11
- Node.js 20 LTS or newer
- Google Chrome
- A Supabase project

## Run on Windows
1. Extract `freshfold-platform.zip` to a folder such as `C:\\FreshFold`.
2. Install Node.js LTS from https://nodejs.org/ if it is not installed.
3. Open the extracted `freshfold-platform` folder.
4. Click the File Explorer address bar, type `cmd`, and press Enter.
5. Run:

   ```bash
   npm install
   ```

6. Copy `.env.example` and rename the copy to `.env.local`.
7. Open `.env.local` in Notepad. Enter your Supabase Project URL and publishable/anon key. Do not add a service-role key.
8. Follow `documentation/SUPABASE_ROLE_SETUP.md` for the complete beginner setup. Run `supabase/migrations/0001_freshfold_core.sql` first and `supabase/migrations/0002_secure_role_applications.sql` second.
9. In Supabase Dashboard -> Authentication -> URL Configuration, set your local Site URL to `http://localhost:5173`. Add `http://localhost:5173/**` to Redirect URLs if required.
10. In Supabase Authentication settings, configure email verification and SMTP before production. The default email service has sending limits.
11. Back in Command Prompt, run:

   ```bash
   npm run dev
   ```

12. Open the local address printed in the terminal, usually `http://localhost:5173`.

After changing `.env.local`, stop and restart `npm run dev`.

## Supabase auth notes
- Public signups are assigned the `customer` database role by the SQL trigger. The role selected in the UI is metadata only and does not grant privileges.
- Shop-owner and delivery applications are created as pending records by the database signup trigger. A trusted administrator approves them using a database function. Do not let users promote themselves by editing metadata.
- Administrator accounts must be provisioned by the project owner after the user exists in Auth. Use the SQL example at the end of the migration only after verifying the account identity.
- Passwords are managed by Supabase Auth, never stored in app tables.

## Supabase setup guide

See [`documentation/SUPABASE_ROLE_SETUP.md`](documentation/SUPABASE_ROLE_SETUP.md) for clear, numbered Windows/Supabase instructions and [`supabase/admin/first_admin_template.sql`](supabase/admin/first_admin_template.sql) for the owner-only first-admin provisioning script.

## Image assets
The first build uses remote Unsplash image URLs as visual placeholders. They are photographic, not illustrations. Before commercial launch, download selected assets from their original pages, verify each image's licence and retain attribution/records where required. If an image fails to load, replace its URL in `src/App.tsx`.

## Build check
Run `npm run build`. A successful build creates `dist/`.

## Production checklist before real customers
- Expand shop/delivery applications with document upload and additional verification fields; approval and role promotion are implemented in this milestone.
- Harden RLS with negative tests for cross-user access.
- Implement transactional order creation and status-transition RPCs.
- Implement Google Maps key restrictions and usage quotas.
- Implement payment create/verify/refund Edge Functions.
- Implement private Storage buckets and object-level policies for garment photos/documents.
- Implement AI inspection Edge Function with human review and data retention controls.
- Configure SMTP, notification provider and push delivery.
- Publish privacy policy, terms, refund/cancellation rules and account deletion.
- Security review, accessibility review, load testing and payment sandbox tests.
- Add Capacitor Android project, package identifier, permissions, signing and Play Console testing.

## Do not publish secrets
Never commit `.env.local`. Never place Supabase service-role, Razorpay secret, or AI provider keys in browser code.

## Deploy with GitHub and Vercel

Follow [`DEPLOY_GITHUB_VERCEL.md`](DEPLOY_GITHUB_VERCEL.md). This project is configured for Vercel with `vercel.json`; set the Vercel Root Directory to the folder containing `package.json` (normally `./`). Upload the complete project contents, including `src/`, to the GitHub repository.

Build command: `npm run build`  
Output directory: `dist`
