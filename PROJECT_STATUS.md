# Project Status: ShopEz

> Standing rules and verified commands live in [CLAUDE.md](./CLAUDE.md). Where this file disagrees with CLAUDE.md or the code, those win.
> Status below is what the code does. Anything that needs a live Supabase project, a deployed worker or a real device is listed as unverified.

## Summary

The app is a Vite + React + TypeScript frontend on Supabase. Every screen reads the database; there is no mock data and no mock authentication. Scraping is done by a separate worker that claims queued jobs; the browser never scrapes.

## Working in code

| Area | State |
|------|-------|
| Auth | Supabase Auth with email + password. Access needs a confirmed email AND admin approval, enforced in the database (migration 002). |
| Email links | `/auth/callback` handles the confirmation landing, `/reset-password` sets a new password after a recovery link. Expired or reused links show an error and a way back. |
| Admin approvals | `/admin/users` lists pending, approved and rejected accounts and approves or rejects them through the database's approval functions. |
| Profile errors | A failed profile fetch shows an error with Retry. It no longer looks like "waiting for approval". |
| Supabase config | A missing `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY` shows a configuration screen. There is no placeholder client. |
| Lists | Ownership and accepted-membership access via migration 005; totals are computed from items, in integer fils. |
| Shopper mode | Price entry goes through `parseBhd`; written as NUMERIC(10,3) dinars via `filsToBhd`. |
| Catalogue | Reads `scraped_offers`; every price carries its freshness. |
| Notifications | Read from the database; the unread count drives the badge in the sidebar, header and mobile nav. |
| Mobile nav | Bottom bar: Home, Catalogue, Lists, Shared, More. More opens the drawer with History, Notifications, Profile and admin links. |
| Sources and jobs | `/admin/sources` writes real rows and queues real jobs; it says QUEUED until a worker claims one. |
| PWA | Manifest, 192/512 PNG icons and apple-touch icon, theme colour `#d63f00`. The service worker caches the app shell and static assets only, never Supabase auth, REST or storage responses, and its caches are cleared on sign-out. |

## Database

Migrations 001 to 007 under `supabase/migrations/`. Authorization tests are SQL suites in `supabase/tests/` (002 to 007); run each against its own disposable Postgres as described in CLAUDE.md. They have not been run against a live Supabase project.

## Not built

- Arabic/RTL (an owner requirement, deferred)
- Realtime subscriptions
- Offline data and a write queue (the service worker is shell-only)
- Monetization (intended, unselected; do not assume billing, ads or affiliate tracking)
- Paper UI Kit adoption (the kit is absent)
- End-to-end tests

## Unverified / needs the owner

- A Supabase project with all migrations applied, email confirmation on, and the site URL plus `/auth/callback` and `/reset-password` in the redirect allow-list.
- The first admin, set directly in the database.
- A deployed worker with `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, and real source URLs.
- Confirmation that the previously exposed Supabase secret was revoked and the frontend uses the publishable/anon key.
- Install, icon and update behaviour on real iOS and Android devices.
- Deployment checks: free-tier fit, email delivery, secrets, health and rollback.

## Next actions

1. Apply the migrations to the intended Supabase project and create the first admin.
2. Sign up, confirm, approve and reset a password end to end against it.
3. Deploy the worker and run the first real source through `/admin/sources`.
