# VANTAGE NEWS: agent handover
Setup, structure, routes and database rules are in README.md.
Read this first in every new session. Update "Status" before you finish.

Design 01-03 are brand rules, not screens: use `apps/api/public/brand.css` on every page. Front-end gaps: HANDOVER.md. Screen-by-screen status: PROGRESS.md (update it with every UI change).

## Status
- Last checked 26 December 2026: all 5 tests pass on MySQL 8.0. 84 of 97 screens started, none signed off (PROGRESS.md). Update PROGRESS.md, README.md and this file with every feature.
- Newsroom done: sign-up with approval, verification, reset, lockout, optional 2FA; articles (visual editor, drafts, scheduling, review with claim, hide, restore, delete); media, sections, topics, comments, ads, subscribers, readers, users and roles, activity log, website and SEO settings; analytics (part sample).
- Public done: homepage, sections, hubs, articles, topics, authors, archive, typo-tolerant search, comments, newsletter signup, privacy page.
- Reader accounts done (`readers.ts`, own tables and cookie): sign-up, saved articles, opt-in history, newsletter choices, account deletion.
- Not started: 08 components, 51-54 notifications, 59-60 reader profile, 65-66 reader preferences, 77 category management (a basic Sections page exists), 80 author edit, 93 tablet dashboard, 98 CMS states. Newsletters are collected but never sent.
- Next: the owner picks. Suggested: author profiles (17-18, 79-80), then reader profile and preferences (59-60, 65-66), then notifications (51-54).
- Known bugs (from reading the code): the CMS shows admins an Edit button on other people's `SUBMITTED` articles, but `PUT /articles/:id` answers 404; a main photo cannot be removed, because the update keeps the old one when none is sent.
- Known gaps: no edit history, SMTP untried with a real provider, never deployed, open items in SECURITY.md. HANDOVER.md is an early note and out of date: trust PROGRESS.md.
- Stack as built: NestJS + raw SQL (`mysql2`), static HTML in `apps/cms-web`, server-rendered news in `public.ts`, session cookie, `journalist`/`editor`/`admin` roles (`Editor` and `Admin` guards in `auth.ts`). No worker, Redis or separate public app.

## Git (do this after every completed feature)
- Repo: https://github.com/OjuoyeMoshoodOlawale/vantagenews (public), branch `main`.
- Start with `git pull --rebase`. Finish: run `npm test`, update Status above, commit, `git push origin main`. Never force-push.
- The repo is public: never commit `.env`, tokens, passwords or real user data. Ask the owner for access; do not store a token in the remote URL or any file.

## Privacy
If you change what personal data is stored, update the policy text in `browse.ts`.

## Database compatibility
Tables must not set their own charset or collation: they inherit the database default, or foreign keys fail on MySQL. Test on MySQL 8 as well as MariaDB.

## Source of truth
The Stitch export in `design/`: `vantage_news_design_system.md`, screens 99/100, and `phase_6.1` to `6.4` specs.
Do not redesign the public newspaper. Keep diffs small and match existing conventions.

## Layout
One repo: `apps/api` (NestJS, `sql/` migrations, `public/` assets), `apps/cms-web` (HTML pages), `design/` (Stitch export), `scripts/dev.js`.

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
