# FreshFold — Supabase connection and role setup (beginner guide)

Follow these steps in order. Do not skip ahead. This guide assumes the separate `freshfold-platform` project folder.

## Before you begin

You need:
- A **new Supabase project dedicated to this separate FreshFold app**, which you own or are authorized to administer. This prevents conflicts with tables or settings used by your older app. Do not run the `0001` schema on an existing project containing an older FreshFold database.
- The FreshFold project folder extracted on your Windows computer.
- Node.js LTS installed.
- Access to the email inboxes used for testing.

**Important:** The browser app uses only the Supabase publishable key (or legacy `anon` key). Never paste a `service_role` key into `.env.local`, React, a screenshot, or a chat.

## Step 1 — Copy your Supabase URL and public key

1. Open <https://supabase.com/dashboard> and sign in.
2. Open the Supabase project you created for FreshFold.
3. Open **Project Settings** (gear icon) -> **API** (or **API Keys**, depending on the dashboard version).
4. Copy the **Project URL**.
5. Copy the **Publishable key**. If the dashboard only shows legacy keys, use the `anon` / `public` key.
6. Do not copy the `service_role` or `secret` key.

## Step 2 — Put the public values into the app

1. Open your extracted `freshfold-platform` folder.
2. Find `.env.example`.
3. Make a copy of it in the same folder.
4. Rename the copy to `.env.local` (make sure Windows did not name it `.env.local.txt`).
5. Open `.env.local` in Notepad.
6. Replace the example values like this:

```env
VITE_SUPABASE_URL=https://YOUR_REAL_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_REAL_PUBLISHABLE_OR_ANON_KEY
```

7. Save the file. Do not put quotation marks around the values. Do not add the service-role key.

## Step 3 — Install and start the app

1. In File Explorer, open the `freshfold-platform` folder.
2. Click the address bar, type `cmd`, and press Enter.
3. In the black Command Prompt window, run:

```bash
npm install
```

4. Wait until it finishes without an error.
5. Run:

```bash
npm run dev
```

6. Keep this window open.
7. Open the local address shown by Vite, usually `http://localhost:5173`.

If you changed `.env.local`, stop the server with `Ctrl + C`, then run `npm run dev` again.

## Step 4 — Run the database scripts in the correct order

This step creates the database tables, role security, and approval process.

1. Return to the Supabase Dashboard.
2. Select your FreshFold project.
3. Open **SQL Editor** from the left menu.
4. Click **New query**.
5. On your computer, open `supabase/migrations/0001_freshfold_core.sql` in VS Code or Notepad.
6. Press `Ctrl + A`, then `Ctrl + C`.
7. Return to Supabase SQL Editor, click the query area, and press `Ctrl + V`.
8. Click **Run**. Wait for the success message. If you see an error, stop and copy the exact error text before continuing.
9. Click **New query** again.
10. Open `supabase/migrations/0002_secure_role_applications.sql` on your computer.
11. Copy all of its contents and paste them into the new SQL Editor query.
12. Click **Run** and wait for success.

Run each migration once, in numerical order. Do not run migration 0002 before 0001.

## Step 5 — Configure email verification and redirect URLs

1. In Supabase, open **Authentication** -> **URL Configuration**.
2. Set **Site URL** to `http://localhost:5173` for local testing.
3. Add `http://localhost:5173/**` to the allowed Redirect URLs.
4. Save.
5. Open **Authentication** -> **Providers** -> **Email**.
6. Keep email/password sign-in enabled. Keep email confirmation enabled for real accounts.
7. For testing, use an inbox you can open and click the verification link.

Supabase's default email sender has restrictive limits. If verification emails are delayed or rate-limited, configure a trusted SMTP provider in **Project Settings / Authentication SMTP settings** (dashboard labels may vary). Do not disable verification as a workaround for a production app.

## Step 6 — Create a customer test account

1. Open the FreshFold website in Chrome.
2. Click **Start**.
3. Choose English or Hindi and India.
4. Select **Customer**.
5. Click **Continue**.
6. Select **Create account**.
7. Enter your name, mobile number, email, and a password of at least 8 characters.
8. Click **Create account**.
9. Open your email inbox and verify the address.
10. Return to FreshFold and sign in using the same email and password.

A customer account is created automatically by the database trigger. Passwords remain in Supabase Auth; FreshFold does not store them in its own profile table.

## Step 7 — Submit a shop-owner application

Use a different email address for this test.

1. Sign out of the customer account.
2. Click **Start** -> choose **Laundry shop owner** -> **Continue**.
3. Keep **Create account** selected.
4. Enter the owner's name and mobile number.
5. Enter the shop name, full shop address, city, and optional postal code.
6. Enter the email and password.
7. Click **Create account** and verify the email.
8. Sign in again.

The database creates a shop profile with `verification_status = pending` and a role application. The applicant remains a customer-level account until an administrator approves it. The shop cannot be listed or accept orders while pending.

## Step 8 — Submit a delivery-partner application

Use another test email.

1. Sign out.
2. Click **Start** -> choose **Delivery personnel** -> **Continue**.
3. Enter name, mobile number, vehicle type, optional registration number, email, and password.
4. Create the account and verify the email.
5. Sign in again.

The delivery profile is created as pending and unavailable. The account cannot receive assignments until approval.

## Step 9 — Provision the first administrator securely

There is intentionally no administrator registration form in FreshFold.

1. Decide who is authorized to own the FreshFold platform. Use an email account controlled by that trusted person.
2. In Supabase Dashboard -> **Authentication** -> **Users**, create or invite that user (or first create the account through the customer registration flow using the chosen email).
3. Verify the email address. The user must exist in Supabase Auth and have `email_confirmed_at` set.
4. On your computer, open `supabase/admin/first_admin_template.sql`.
5. Replace `REPLACE_WITH_VERIFIED_ADMIN_EMAIL` with the exact verified email address. Keep the single quotes around the email.
6. Copy the entire SQL file.
7. In Supabase -> SQL Editor -> New query, paste it and inspect the email one more time.
8. Click **Run**. The script stops if it cannot find a verified Auth user.
9. The trusted user can now choose **Administrator** on the FreshFold role screen and sign in with that same email/password.

**Security warning:** Only the project owner should run this SQL. Never give this SQL Editor access to ordinary users. Never put admin credentials or a service-role key into the website.

To add another administrator, first invite/create and verify that person's Auth account, then run the same script with that person's exact email. Keep administrator access limited to people who genuinely need it.

## Step 10 — Approve shop and delivery applications

1. Sign in using the provisioned administrator account.
2. Open **Shop approvals** in the administrator sidebar.
3. Review the shop details and click **Approve** or **Reject**.
4. Open **Delivery approvals**.
5. Review the vehicle information and click **Approve** or **Reject**.
6. The decision is executed by the `review_role_application` database function. It checks the administrator's database role; hiding the buttons is not the security boundary.
7. After approval, the applicant should sign out and sign in again. FreshFold reads their database role and opens the correct dashboard.

## Step 11 — Check the database records

In Supabase -> **Table Editor**, inspect:
- `profiles`: one basic profile per Auth user.
- `user_roles`: the authoritative role and account status.
- `customer_profiles`: customer-specific profile row.
- `shop_profiles`: submitted shop details and verification state.
- `delivery_profiles`: vehicle details and verification state.
- `role_applications`: pending/approved/rejected applications.
- `admin_profiles`: provisioned administrators only.

Do not manually edit `user_roles` to approve ordinary shop or delivery applications. Use the administrator dashboard review buttons.

## Step 12 — If something does not work

- **Invalid login credentials:** confirm the email spelling, use the same password, and make sure email verification is complete.
- **No verification email / rate limit:** wait before retrying and configure custom SMTP. Repeated rapid retries can worsen the limit.
- **Account created but no session:** expected when email confirmation is enabled. Verify the email, then sign in.
- **Role application missing:** confirm migration 0002 ran successfully, then inspect the Auth user's `raw_user_meta_data` for `requested_role` and the required role fields. Do not edit roles manually.
- **Shop owner sees customer dashboard:** confirm the admin approved the application and that the user signed out/in again. Check `user_roles.role` in Table Editor.
- **Admin cannot sign in:** confirm the exact Auth email is verified and that `user_roles.role = admin`, `status = approved`, and an `admin_profiles` row exists.
- **Permission denied:** do not disable RLS. Copy the exact error and investigate the relevant policy/function.

## Current implementation boundary

This milestone connects real Supabase Auth, automatic profile creation, pending shop/delivery applications, administrator provisioning, approval decisions, and role-based dashboard routing. It does **not** yet mean the entire commercial platform is finished. Order processing, map discovery, payment verification, AI inspection, storage policies, notifications, and full business workflows are separate implementation and testing milestones.
