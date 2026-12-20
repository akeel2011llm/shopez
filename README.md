# ShopEz

Smart shopping for Bahrain: a catalogue of real, scraped shop prices and collaborative shopping lists, installable as a PWA.

`CLAUDE.md` holds the standing engineering rules and verified commands; this file is the overview. If the two disagree, `CLAUDE.md` and the code win.

## What it does

- **Catalogue** of observed prices from the shops an admin registers. Every price is shown with its freshness; a stale or failed row shows the last good price and says so.
- **Shopping lists** with a planner and shoppers. Access follows ownership and accepted membership, enforced by the database, not the UI.
- **Shopper mode** for in-store use on a phone.
- **Shared with me**, **History** and **Notifications**, all read from the database.
- **Accounts** need both a confirmed email and admin approval. Admins approve or reject sign-ups at `/admin/users`.
- **Website scraping** is managed at `/admin/sources`: add, edit and delete sources and queue manual or scheduled refreshes. A refresh creates a job that stays QUEUED until the worker claims it.

All money is integer fils (1 BHD = 1000 fils), shown with three decimals.

## Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Vite 6, React 18, TypeScript, React Router, Tailwind 4, Radix UI |
| Backend | Supabase (Postgres with RLS, Auth) |
| Worker | Node script in `worker/`, polls the job queue (service-role key, server only) |
| Hosting | Vercel (frontend); the worker runs outside the browser |

## Getting started

```bash
npm ci
cp .env.example .env   # set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev             # http://localhost:3000
```

Use the publishable/anon key only. Every `VITE_` value is public; never put a service-role key in one. If either variable is missing the app shows a configuration screen instead of starting.

### Commands

| Command | Purpose |
|---------|---------|
| `npm run dev` | Vite dev server on port 3000 |
| `npm run typecheck` | TypeScript for the app and the worker |
| `npm run build` | Production build into `dist` |
| `npm test` | Vitest (extraction tests launch a real Chromium) |
| `npm run worker` / `worker:once` | Scrape worker (needs `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`) |
| `npm run probe -- <https-url>` | Inspect one page through the worker's guard, no credentials |

There are no lint or format scripts.

## Supabase setup

1. Create a project and apply `supabase/migrations/` in order.
2. In Auth settings, require email confirmation and add your site URL and `/auth/callback` and `/reset-password` to the redirect allow-list.
3. Make the first admin by setting `role = 'admin'` and `status = 'approved'` on that profile directly in the database; there is deliberately no way to do it from the app.

Database authorization tests are SQL files in `supabase/tests/`; see `CLAUDE.md` for how to run them against a disposable Postgres.

## PWA

`public/manifest.json` and `public/sw.js` make the app installable. The service worker caches the app shell and static assets only. It never caches Supabase auth, REST or storage responses, and its caches are cleared on sign-out. There is no offline data or write queue yet.

## Not built yet

Arabic/RTL, realtime subscriptions, an offline queue, and monetization. See [PROJECT_STATUS.md](./PROJECT_STATUS.md).

## License

Private. All rights reserved.
