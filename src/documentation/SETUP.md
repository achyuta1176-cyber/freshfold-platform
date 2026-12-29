# FreshFold setup

Start with `DEPLOY_GITHUB_VERCEL.md` for the beginner-friendly GitHub and Vercel upload/deployment instructions.

For Supabase authentication, role applications, administrator provisioning and database setup, follow `documentation/SUPABASE_ROLE_SETUP.md`.

Run database migrations in this order, as separate SQL Editor queries:
1. `supabase/migrations/0001_freshfold_core.sql`
2. `supabase/migrations/0002_secure_role_applications.sql`

The app requires Node.js 20 LTS or newer. Use only the Supabase Project URL and publishable/anon key in `.env.local` and Vercel environment variables. Never use the service-role key in browser code.

## Dashboard upgrade: profile photos and sample workspace

This release adds dedicated section layouts and clearly labelled sample workspace content. The Achyuta / Royal Garment Care / FF-DEMO-001 records are illustrative UI examples only. They are not inserted into customer, shop, delivery, order or payment tables and must never be treated as real revenue or assignments.

Before using profile photo uploads, apply the additive migration `supabase/migrations/0003_profile_avatar_support.sql` in the Supabase SQL Editor. It adds `nickname` and `avatar_url` to `public.profiles` and configures the `avatars` Storage bucket with per-user upload/update policies. Existing tables and data are not dropped or reset.

Profile edits update Supabase Auth user metadata and the `public.profiles` row. If the migration has not been applied, profile photo/table persistence will not be complete. Never place Supabase service-role keys, Razorpay secrets or private AI credentials in frontend environment variables.

The dashboard now includes distinct content layouts for the available role navigation sections. Some workflows (live shop discovery, actual order creation, AI image analysis, Maps routing and Razorpay payments) remain integration tasks and are intentionally not simulated as successful transactions.
