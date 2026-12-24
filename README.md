# VANTAGE NEWS CMS

One repository: NestJS API (`apps/api`), CMS pages (`apps/cms-web`), MySQL.

## Setup, step by step
1. Install Node.js 22 and XAMPP (or any MySQL 8 / MariaDB server with phpMyAdmin).
2. Start MySQL, open phpMyAdmin, create a database `vantage` with collation `utf8mb4_unicode_ci`.
3. Copy `.env.example` to `.env` and set your database user and password (URL-encode special characters).
4. `npm install`
5. `npm run build`
6. `npm run seed` creates the tables, demo accounts and sample articles.
7. `npm start`, then open http://localhost:3000 (staff sign in at /login)

## Demo accounts (local only), password `Demo-Pass-2026!`
| Email | Role | State |
|---|---|---|
| admin@demo.test | admin | approved |
| chidi@demo.test | journalist | approved |
| amina@demo.test, emeka@demo.test | journalist | waiting for approval |

Try it: sign in as amina (refused), sign in as admin and approve her, sign out, sign in as amina again.

## Articles
A journalist signs in, writes and submits. An admin opens it under "Articles to review", then publishes it or returns it with a note. A returned article can be edited and resubmitted. Published articles appear at http://localhost:3000/news.

## Readership tracking
The news pages record views, headline clicks, visible reading time and scroll depth, with no cookies or IP addresses. Seeded figures are demo starting values; views and clicks add to them, and the first tracked read replaces the demo reading time and completion. The figures are not bot-filtered and can be inflated by anyone calling the tracking endpoint, so do not bill advertisers on them.

## Email verification and password reset
New journalists must open the emailed link before an admin can approve them. "Forgot password" sends a 30-minute link. Without `SMTP_URL` the links are printed in the terminal (development only). In production set `SMTP_URL`, `MAIL_FROM` and `PUBLIC_URL`.

## Login protection
Five wrong passwords lock an account for 15 minutes; a password reset unlocks it. Every POST or PUT to the API (except tracking) must send `X-Requested-With: vantage`, so add it in Postman or any new client.

## Sections and admin posts
Sign in at `/login` as an admin. Under **Sections** add a section (it appears in the site menu) or hide one. Under **Publish an article** choose the section and publish; admin posts skip review.

## Photos
Journalists can attach one JPEG, PNG or WebP (up to 5 MB) to an article. Uploads are saved in `apps/api/public/img`, which git ignores except the demo files, so back that folder up on your server.

## Pages
`/` opens the newspaper (`/news`). Staff pages: `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`.

## Daily development (two terminals)
Terminal 1: `npm run dev` and leave it running. Terminal 2: `git pull`. The app rebuilds and restarts itself; refresh the browser. Run `npm install` only when `package.json` changed, and `npm run seed` for new demo data.

## Tests
Create a second database `vantage_test`. The test **deletes all rows**.

    DATABASE_URL=mysql://root@localhost:3306/vantage_test npm test

PowerShell: `$env:DATABASE_URL="mysql://root@localhost:3306/vantage_test"; npm test`

## Production
Do not seed. Set `NODE_ENV=production`, use HTTPS and a non-root database user. Create the first admin from `apps/api` with `ADMIN_EMAIL` and `ADMIN_PASSWORD` (12+ characters) set: `npm run create-admin`.

## Working with Claude
1. Open this folder in Claude Code (or attach the repo to a chat).
2. Start with: "Read AGENTS.md and README.md, run the tests, then tell me the next task."
3. Ask for one feature at a time, with a test.
4. Review the diff, then ask Claude to update the Status section of AGENTS.md and push to `main`.

## Not built yet
the rest of the public website design (see HANDOVER.md), date ranges for article lists, and the other dashboard figures (marked "sample") from real data, bot filtering.
