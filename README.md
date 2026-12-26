# Loan Admin Panel

React + Vite + Tailwind + Supabase. Customer applications (Draft, Pending, Approved, Disbursed, Completed, Rejected),
poori details, documents, approve / reject with reason, loan modify, customer password reset, customers count,
date filter, aur website ke andar notifications.

## Setup (Cursor terminal)
1. `npm install`
2. `.env.example` ko copy kar ke `.env` banayein aur Supabase URL + anon key likhein
   (Supabase → Project Settings → API).
3. Supabase → **SQL Editor** → `supabase/schema.sql` poora paste → **Run** (ek baar).
   ⚠️ Agar aap ki website pehle se apni alag tables use karti hai, pehle unke column names check karein.
4. Apne aap ko admin banayein (SQL Editor, email badal kar):
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'aap-ka-email@example.com';
   ```
   (Agar account nahi hai: Authentication → Users → Add user → email + password, "Auto confirm" ON.)
5. Supabase → **Edge Functions** → Deploy new function → Via Editor →
   naam `admin-users`, `index.ts` mein `supabase/functions/admin-users/index.ts` ka code paste → Deploy.
   (Is function ke liye "Verify JWT" ON hi rehne dein.)
6. `npm run dev` → link kholein → admin email/password se login.

## Cloudflare par live karna
```
npm run build
npx wrangler pages deploy dist --project-name=loan-admin --branch=main
```
(PowerShell error aaye to Command Prompt terminal use karein ya `npx.cmd`.)

## Customer website
`customer-side/README.md` dekhein — form save, documents upload, submit, resubmit aur notification bell ka code.
