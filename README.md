# JUSA Airtime Yako — Supabase edition

| Layer | Tech |
|---|---|
| Frontend | HTML5, CSS3, vanilla JS (ES modules, hash-routed SPA — no build step) |
| Backend | Supabase: Postgres, Auth, Storage, Edge Functions |
| Security | Row Level Security + `profiles.role` RBAC (`user` / `admin`) |
| Hosting | Any static host: Vercel, Netlify or Cloudflare Pages |

## Setup
1. **Database** – Supabase SQL editor → run `supabase/migrations/001_schema.sql` (tables, RLS, RBAC, avatars bucket, seed networks).
2. **Auth** – Authentication → Providers → Email enabled. (Turn off "Confirm email" while testing, or users must click the email link before signing in.) Set Site URL to your hosted URL.
3. **Edge Functions** (Supabase CLI):
   ```
   supabase link --project-ref YOUR_REF
   supabase secrets set PIN_HASH_SECRET=$(openssl rand -hex 32)
   supabase functions deploy start-voucher create-airtime-order finish-record
   ```
   `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically.
4. **Frontend config** – edit `js/config.js` with your project URL and **anon** key (Project settings → API). Never use the service-role key here.
5. **Make yourself admin** – sign up in the app, then run:
   `update public.profiles set role='admin' where id=(select id from auth.users where email='you@example.com');`
   Admins edit the shared network USSD codes in Settings.
6. **Run locally** – `npx serve .` (HTTPS/localhost needed for camera). **Deploy** – connect the repo to Vercel/Netlify/Cloudflare Pages, no build command, output dir `.`.

## How security works
- Browser → Supabase with the anon key + user JWT. RLS limits every table to the signed-in user's rows.
- `transactions` and `airtime_orders` are **read-only from the browser**. Creating and finishing them happens in Edge Functions (service role, user verified from JWT), which enforce status rules, phone/amount validation and keyed PIN hashing.
- Users can update only their own non-role profile columns (column-level grant), so nobody can self-promote to admin.
- `networks` readable by all signed-in users, writable by admins only (RLS + `is_admin()`).
- Avatars: private bucket, files only under `<user-id>/`.

## Changes from the PHP/Node versions
- The 4–8 digit app passcode is replaced by real accounts (Supabase Auth); each user has their own recipients, history and spend.
- USSD templates are now shared config managed by admins, not per-user.
- New: profile photo (Storage), sign up / sign in / sign out.
- Routes are hash-based (`#/airtime`, `#/result/12`), so no server rewrites are needed.
- Tesseract.js loads from jsDelivr; to self-host, change `TESS` in `js/views/vouchers.js`.
- The supplied JUSA Airtime Yako logo is used unchanged in the app header, sign-in screen, browser icon and install icon.
