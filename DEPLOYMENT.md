# Farmstarck TPMS — Step-by-Step Deployment Guide

This walks you through getting the app live, with real cross-device data, from a completely empty starting point. No prior backend experience assumed. Expect 30–45 minutes the first time.

**What you're connecting:** Supabase (your database + login system) → GitHub (where your code lives) → Vercel (what makes it a live website).

---

## Before you start — what you need

- A computer with internet access
- The project folder from this download, unzipped somewhere you can find it
- [Node.js](https://nodejs.org) installed (if `node -v` in a terminal shows a version number, you already have it)
- Free accounts at: [supabase.com](https://supabase.com), [github.com](https://github.com), [vercel.com](https://vercel.com)

---

## Part 1 — Create your Supabase project (your database)

1. Go to **[supabase.com](https://supabase.com)** and click **Start your project**. Sign in with GitHub or email.
2. Click **New project**.
3. Fill in:
   - **Name**: anything, e.g. `farmstarck-tpms`
   - **Database Password**: generate a strong one and **save it somewhere** (a password manager, a note) — you likely won't need it again, but if you ever connect a database tool directly, you will.
   - **Region**: pick the one closest to your team (e.g. nearest to Nigeria/West Africa if available, otherwise Europe)
4. Click **Create new project**. Wait 1–2 minutes while Supabase sets up your database. You'll land on the project dashboard automatically when it's ready.

---

## Part 2 — Run the database schema

This creates all the tables (team members, reports, blockers, audit log) and the security rules that enforce your three permission tiers.

1. In the left sidebar of your Supabase project, click the **SQL Editor** icon (looks like `</>`).
2. Click **New query** (or it may already show a blank query tab).
3. Open the file **`supabase/schema.sql`** from this project folder on your computer, in any text editor or even Notepad.
4. **Before copying it**, find this line near the bottom of the file:
   ```sql
   values (gen_random_uuid(), 'malachi@farmstarck.com', 'Malachi', 'CEO', 'super_admin', 'malachi@farmstarck.com', false)
   ```
   Replace `malachi@farmstarck.com` (both places it appears in that line) with **your real email address**. This is the email you'll use to sign in as the first Super Admin.
5. Select the entire contents of `schema.sql`, copy it, and paste it into the Supabase SQL Editor.
6. Click the green **Run** button (top right), or press **Ctrl+Enter** (Windows) / **Cmd+Enter** (Mac).
7. You should see "Success. No rows returned" or similar. If you see a red error instead, see the **Troubleshooting** section at the bottom before continuing.

---

## Part 3 — Get your API keys

These two values let your deployed app talk to your Supabase database.

1. In the left sidebar, click the gear icon for **Project Settings**.
2. Click **API Keys** (sometimes called **Data API** in some account ages).
3. You'll see one of two layouts depending on when your project was created — both work fine, just copy from whichever one you see:

   **If you see a "Publishable and secret API keys" tab:**
   - Copy the **Publishable key** (starts with `sb_publishable_...`)

   **If you see "Legacy API Keys" only, or a single "Project API keys" section:**
   - Copy the **anon / public** key (a long string starting with `eyJ...`)

4. Also copy your **Project URL** at the top of this same page (looks like `https://abcdefgh.supabase.co`).
5. Keep this browser tab open — you'll paste these into Vercel in Part 6.

> **Note:** Both key formats work with this app. Whichever one Supabase shows you is the right one to use — no extra setup needed either way.

---

## Part 4 — Put the code on GitHub

GitHub is just where your code lives so Vercel can find it. If you've never used Git before, follow exactly:

1. Go to **[github.com](https://github.com)**, sign in, and click the **+** icon top right → **New repository**.
2. Name it `farmstarck-tpms` (or anything). Leave it **Private**. Don't check any of the "Initialize with..." boxes. Click **Create repository**.
3. GitHub will show you a page with setup commands. Keep that page open.
4. On your computer, open a terminal (Command Prompt, Terminal, or PowerShell) and navigate into the unzipped project folder:
   ```bash
   cd path/to/farmstarck-app
   ```
5. Run these commands one at a time:
   ```bash
   git init
   git add .
   git commit -m "Farmstarck TPMS initial build"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/farmstarck-tpms.git
   git push -u origin main
   ```
   Replace `YOUR-USERNAME` with your actual GitHub username — the exact URL is shown on the GitHub page from step 3.
6. If prompted to log in, follow GitHub's on-screen instructions (it may open a browser window to confirm).
7. Refresh your GitHub repository page — you should now see all your project files there.

---

## Part 5 — Deploy to Vercel

1. Go to **[vercel.com](https://vercel.com)** and sign in — choosing **Continue with GitHub** is easiest since it connects the two automatically.
2. Click **Add New** → **Project**.
3. Find your `farmstarck-tpms` repository in the list and click **Import**.
4. Vercel will auto-detect this as a Next.js project — you don't need to change any build settings.
5. Before clicking Deploy, click to expand **Environment Variables** and add exactly these two:

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Your Project URL from Part 3 |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Your Publishable key or anon key from Part 3 |

   (Yes, use `NEXT_PUBLIC_SUPABASE_ANON_KEY` as the name even if your key is the newer `sb_publishable_...` format — that's just the variable name the code looks for.)

6. Click **Deploy**. Wait about 1–2 minutes.
7. When it finishes, click **Visit** (or copy the URL shown, something like `https://farmstarck-tpms.vercel.app`). **This is your live, permanent website address.**

---

## Part 6 — Tell Supabase about your live website

This step is what makes the email sign-in links actually work. Skipping it means links will try to redirect to `localhost` and fail.

1. Go back to your Supabase project → **Authentication** (left sidebar) → **URL Configuration**.
2. Set **Site URL** to your Vercel URL from Part 5, e.g. `https://farmstarck-tpms.vercel.app`
3. Under **Redirect URLs**, click **Add URL** and enter: `https://farmstarck-tpms.vercel.app/auth/callback`
   (same domain as above, just with `/auth/callback` added on)
4. Click **Save**.

---

## Part 7 — Your first login

1. Open your live Vercel URL in a browser.
2. You'll land on the login page. Type **the exact email you put into the schema in Part 2**.
3. Click **Send sign-in link**.
4. Check that email inbox. You'll get an email from Supabase with a sign-in link. **Check spam/junk if you don't see it within a minute or two** — this is common for the first email from a brand-new project.
5. Click the link. It opens your app and logs you straight in as Super Admin.

---

## Part 8 — Add your team

1. Once logged in, click the **Admin** tab in the top navigation.
2. For each team member: enter their **name**, their **real email address**, choose their **role**, and choose their **permission tier** (Member / Admin / Super Admin). Click **Add**.
3. Send them your Vercel URL. They go there, enter their email, get their own sign-in link — no password, ever, for anyone.

---

## Troubleshooting

**"Error: relation already exists" when running the schema** — you've already run it once. This is harmless; it means the tables exist. Skip ahead to Part 3.

**Magic link email never arrives** — check spam first. If it's still missing after a few minutes, Supabase's free-tier email sender is rate-limited; wait a bit and try again, or see the note on upgrading to Resend below.

**Clicking the magic link leads to an error page or "no_profile"** — usually means the email you signed in with doesn't exactly match what's in the database (check for typos, capitalization, or extra spaces) or you skipped editing the email in Part 2 before running the schema.

**Magic link redirects to `localhost` and fails** — you skipped or mistyped Part 6. Double check the Site URL and Redirect URL match your real Vercel domain exactly, including `https://`.

**Build fails on Vercel** — almost always a missing or misspelled environment variable. Re-check Part 5, step 5 — the names must match exactly: `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

---

## Scaling past the free-tier email limit

Supabase's built-in email sender is meant for testing — it's rate-limited to a handful of emails per hour, which is fine for setting this up and testing with your team, but will get rate-limited fast under regular daily use by 8 people.

When you're ready: in Supabase, go to **Authentication → Email Templates → SMTP Settings**, and connect a provider like **[Resend](https://resend.com)** (also has a generous free tier). This is purely a settings change inside Supabase — no code changes, no redeployment needed.

---

## What stayed exactly the same

Per your instruction, nothing about the scoring engine, the task/evidence UI, the permission tiers, or the audit log changed. The math, the views, and the rules are the same logic you already approved — only the storage layer changed from `localStorage` to a real cloud database, and login changed from name+password to email magic link.

---

## Project structure (for reference)

```
app/
  page.tsx                → root page, checks auth, loads your profile
  login/page.tsx           → magic link request screen
  auth/callback/route.ts   → handles the magic link redirect
components/
  TpmsApp.tsx               → the entire dashboard/reports/admin UI
lib/
  tpms.ts                    → scoring engine + shared types (unchanged math)
  supabase/
    client.ts                → browser Supabase client
    server.ts                 → server Supabase client
    middleware.ts              → session refresh logic (used by proxy.ts)
proxy.ts                     → Next.js request handling (session refresh on every request)
supabase/
  schema.sql                  → run this once in the Supabase SQL Editor
```
