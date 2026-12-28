# FreshFold — GitHub and Vercel deployment (beginner guide)

## Important: upload the project ROOT, not its parent folder

After extracting this ZIP, open the folder containing **package.json**. That exact folder is the project root. At the same level you must see:

- `package.json`
- `index.html`
- `vite.config.ts`
- `tsconfig.app.json`
- `src/` (contains `App.tsx` and `main.tsx`)
- `supabase/`
- `documentation/`

Do not upload only `src`, `documentation`, or the outer Downloads folder. Do not create a second nested `freshfold-platform/freshfold-platform` folder.

## A. Extract the ZIP

1. Right-click the ZIP and choose **Extract All**.
2. Open the extracted folder.
3. Confirm `package.json` and `src` are visible together.

## B. Upload to GitHub using the website

1. Sign in at https://github.com/.
2. Click **New repository**.
3. Name it `freshfold-platform`.
4. Choose Private or Public as you prefer.
5. Create the repository.
6. In the new empty repository, choose **Add file → Upload files**.
7. On your computer, open the extracted project-root folder (the folder where `package.json` is visible).
8. Select the project contents, including the `src`, `supabase`, and `documentation` folders and all root files. Drag them into GitHub's upload area. If your browser does not allow folder drag-and-drop, use GitHub Desktop instead.
9. Make sure `src/App.tsx`, `src/main.tsx`, `package.json`, and `tsconfig.app.json` are present in the upload list.
10. Click **Commit changes**.

Never upload `.env.local`, `.env`, `node_modules`, or `dist`. The included `.gitignore` excludes the local environment file and generated folders. Do not put a Supabase secret/service-role key in GitHub.

## C. Import the repository into Vercel

1. Sign in at https://vercel.com/.
2. Choose **Add New → Project**.
3. Import the `freshfold-platform` GitHub repository.
4. Set **Root Directory** to `./` (the repository root — the folder where `package.json` exists). Do not select `src` or `documentation`.
5. Framework Preset: **Vite**.
6. Build Command: `npm run build`.
7. Output Directory: `dist`.
8. Install Command: `npm install`.
9. Expand **Environment Variables** and add these two variables using the values from your Supabase project:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY` (use the Supabase publishable key, or legacy anon/public key)
10. Apply the variables to Production, Preview, and Development if those environments are needed.
11. Click **Deploy**.

The repository root contains `vercel.json` with matching Vite build settings. If Vercel displays different settings, use the values above.

## D. If Vercel again reports TS18003

`TS18003` means TypeScript cannot find files matching the `include` pattern from the selected project root. Check the GitHub **Code** page first. The repository root must show `package.json`, `tsconfig.app.json`, `index.html`, `vite.config.ts`, and a `src` folder. Inside `src`, `App.tsx` and `main.tsx` must be visible.

If GitHub shows a `freshfold-platform` folder and the files are inside that folder, either set Vercel **Root Directory** to `freshfold-platform` or move the project contents to the repository root. Do not point Vercel at `src`.

After correcting the repository or Root Directory, open Vercel → Deployments → latest deployment → **Redeploy**.

## E. Supabase production URL settings

After Vercel gives you a deployment URL, return to Supabase → Authentication → URL Configuration:

- Set **Site URL** to your final production domain.
- Add your Vercel deployment domain to **Redirect URLs**, for example `https://your-project.vercel.app/**`.
- Keep the local URL `http://localhost:5173/**` too while developing locally.

Use the actual URL Vercel assigns; the example above is not your real domain.

## F. Build locally before deploying (recommended)

Open Command Prompt in the project root and run:

```bash
npm install
npm run build
```

A successful build creates a `dist` folder. `dist` is generated output; do not upload it as a replacement for your source code.
