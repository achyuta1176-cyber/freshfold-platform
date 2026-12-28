# FreshFold setup

Start with `DEPLOY_GITHUB_VERCEL.md` for the beginner-friendly GitHub and Vercel upload/deployment instructions.

For Supabase authentication, role applications, administrator provisioning and database setup, follow `documentation/SUPABASE_ROLE_SETUP.md`.

Run database migrations in this order, as separate SQL Editor queries:
1. `supabase/migrations/0001_freshfold_core.sql`
2. `supabase/migrations/0002_secure_role_applications.sql`

The app requires Node.js 20 LTS or newer. Use only the Supabase Project URL and publishable/anon key in `.env.local` and Vercel environment variables. Never use the service-role key in browser code.
