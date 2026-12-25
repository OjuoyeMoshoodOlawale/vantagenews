# VANTAGE NEWS

Newspaper website and editorial CMS in one repository: NestJS (`apps/api`), CMS pages (`apps/cms-web`), MySQL, approved design in `design/`.

## Progress
63 of 97 design screens started, none signed off. Details: [PROGRESS.md](PROGRESS.md).

**Working:** news homepage, sections, articles, search, archive and author pages; journalist sign-up, email verification and admin approval; password reset and lockout; article submit, review, publish and admin editing (admins can publish their own); photo upload and media library; moderated reader comments; article topics and topic pages; advertisements with view and click counts; admin-managed sections; user management and activity log; website and SEO settings with sitemap; newsletter signup and subscriber export (sending not built); view, click and reading tracking; CMS dashboard and analytics (some figures are samples).

**Not built:** reader accounts, newsletter sending, roles.

## First setup
1. Install Node.js 22+ and MySQL 8+ (Docker, XAMPP or a server with phpMyAdmin).
2. Create a database: `vantage`, `utf8mb4`.
   Docker: `docker run --name my-mysql -e MYSQL_ALLOW_EMPTY_PASSWORD=yes -p 3306:3306 -d mysql:latest`, then
   `docker exec my-mysql mysql -uroot -e "CREATE DATABASE vantage CHARACTER SET utf8mb4"` (local use only).
3. Copy `.env.example` to `.env` and set `DATABASE_URL`.
4. `npm install`, `npm run build`, `npm run seed`.

## Daily development (two terminals)
Terminal 1: `npm run dev`, left running. Terminal 2: `git pull`, then refresh the browser. Run `npm install` only when `package.json` changed.

## Pages and demo accounts
`http://localhost:3000` opens the news. Staff sign in at `/login`; new journalists use `/register`.
Password for all demo accounts: `Demo-Pass-2026!` (local only). `admin@demo.test` (admin), `editor@demo.test` (editor), `chidi@demo.test` (journalist), `amina@demo.test` (waiting for approval).

## Roles
Journalists write and submit. Editors also review, publish, edit, moderate comments and see analytics. Admins also manage accounts, sections, ads, subscribers and settings. Change a role under **Users**.

## Formatting
Use the toolbar when writing: `## Subheading`, `> Quote`, `- List item`, `**bold**`, `[text](https://...)`. Leave a blank line between blocks. Insert library photos from **Media Library**, then check with **Preview**.

## Drafts and scheduling
**Save draft** keeps an unfinished story private to its author. Editors can set **Publish later**; the running app publishes it within 30 seconds of that time.

## Tests
The test **deletes all rows**. Use a separate database ending in `_test`:

    $env:DATABASE_URL="mysql://root@localhost:3306/vantage_test"; npm test

## Production
Never seed. Set `NODE_ENV=production`, `PUBLIC_URL`, `SMTP_URL`, `MAIL_FROM`; use HTTPS and a non-root database user. Create the first admin from `apps/api` with `ADMIN_EMAIL` and `ADMIN_PASSWORD` set: `npm run create-admin`. Back up the database and `apps/api/public/img`.

API writes need the header `X-Requested-With: vantage` (except reader tracking). Tracking stores no cookies or IP addresses and is not bot-filtered.
