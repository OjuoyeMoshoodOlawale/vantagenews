# VANTAGE NEWS: agent handover
Read this first in every new session. Update "Status" before you finish.

Design 01-03 are brand rules, not screens: use `apps/api/public/brand.css` on every page. Front-end gaps: HANDOVER.md. Screen-by-screen status: PROGRESS.md (update it with every UI change).

## Status
- Done: MySQL schema and seed, sign-up/login/approval API and screens, admin-only analytics page (static sample data), one end-to-end test; article lists read from MySQL via `/api/v1/admin/analytics/articles`. Setup is in README.md.
- Also done: article submit, return and publish (`articles.ts`, `002_review.sql`).
- Also done: email verification and password reset (`mail.ts`, `004_email.sql`); not yet tried against a real SMTP server.
- Also done: 5-failure lockout and CSRF header guard (send `X-Requested-With: vantage` on every API write; this replaces a CSRF token, so never enable CORS without revisiting it).
- Also done: photo upload (`uploads.ts`, re-encoded with sharp); no media library yet.
- Also done: admin-managed sections (`sections.ts`, `007_sections.sql`); admin posts publish directly.
- Also done: placeholder `/news` pages and event tracking (`public.ts`, `003_events.sql`).
- Next: (done: date-ranged totals and engagement from `article_events`); date ranges for article lists, unique visitors, other dashboard sections; public pages from the approved Stitch design; email verification and password reset; event collection and date-ranged analytics endpoints.
- Database is **MySQL/MariaDB** (phpMyAdmin), overriding PostgreSQL in the phase 6 specs. Raw SQL via `mysql2`, UUIDs made in the app.
- Also differs from spec: 8-hour session cookie, single `role` column, no Redis or worker yet.

## Git (do this after every completed feature)
- Repo: https://github.com/OjuoyeMoshoodOlawale/vantagenews (public), branch `main`.
- Start with `git pull --rebase`. Finish: run `npm test`, update Status above, commit, `git push origin main`. Never force-push.
- The repo is public: never commit `.env`, tokens, passwords or real user data. Ask the owner for access; do not store a token in the remote URL or any file.

## Database compatibility
Tables must not set their own charset or collation: they inherit the database default, or foreign keys fail on MySQL. Test on MySQL 8 as well as MariaDB.

## Source of truth
The Stitch export in `design/`: `vantage_news_design_system.md`, screens 99/100, and `phase_6.1` to `6.4` specs.
Do not redesign the public newspaper. Keep diffs small and match existing conventions.

## Layout (one repo, modular monolith)
`apps/api` (NestJS), `apps/worker`, `apps/public-web`, `apps/cms-web`, `packages/shared`; MySQL.

## Journalist approval (required)
- Sign-up creates `status=PENDING` with no staff role. Email verification does not approve.
- Only a user with `users:manage` can approve or reject. No self-approval.
- The API checks `status=APPROVED` and permission on every CMS request; hiding UI is not enough.
- Rejecting or suspending revokes sessions at once. Every decision goes to `audit_logs`.

## Security
Argon2id hashes; HttpOnly, Secure, SameSite cookies; CSRF header guard; rate-limit sign-up and login;
validate input server-side; escape all article/user text (the prototype's innerHTML is safe only for its fixed data);
neutralise CSV formulas; no secrets in git; aggregate analytics, no raw IP storage; follow the Nigeria Data Protection Act.

## Testing
- API: pending, rejected and suspended users get 403; only `users:manage` can approve; approval is audited.
- Analytics: filters, totals, empty states, timezone Africa/Lagos.
- UI: 360, 768 and 1440 px; keyboard only; CSV export.

## SEO
CMS: `noindex` plus `X-Robots-Tag`, behind auth, excluded from sitemap.
Public site: canonical URLs, NewsArticle JSON-LD, news sitemap, Open Graph, fast mobile pages.

## UI/UX
Playfair Display headings, Inter interface. Ink #111827, red #B4232D (sparingly), gold #D6A84B,
off-white #F7F7F5, 1px #E5E7EB rules. Visible focus, labelled controls, tables scroll on mobile.
Label sample data. Define every metric (completion = reached 90% scroll depth).
