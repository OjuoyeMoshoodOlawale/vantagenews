# VANTAGE NEWS

A newspaper website and its newsroom CMS in one repository.

- [1. What works today](#1-what-works-today)
- [2. Before you start](#2-before-you-start)
- [3. First-time setup](#3-first-time-setup-step-by-step)
- [4. Daily development](#4-daily-development)
- [5. Project structure](#5-project-structure)
- [6. Backend and frontend](#6-backend-and-frontend)
- [7. Pages](#7-pages)
- [8. Roles and workflow](#8-roles-and-workflow)
- [9. API](#9-api)
- [10. Database](#10-database)
- [11. Adding a feature](#11-adding-a-feature-step-by-step)
- [12. Testing](#12-testing)
- [13. Security rules](#13-security-rules)
- [14. Going live](#14-going-live)
- [15. Troubleshooting](#15-troubleshooting)
- [16. Working with Claude](#16-working-with-claude)

## 1. What works today
77 of 97 design screens are started and **none are signed off**. See [PROGRESS.md](PROGRESS.md) for each screen.

- **Readers:** homepage, sections, hubs, articles, topics, authors, search, archive, comments, newsletter signup.
- **Newsroom:** sign-up with email verification and admin approval, drafts, review, publishing, scheduling, photos, analytics.
- **Admin:** users and roles, sections, ads, comments, subscribers, activity log, website and SEO settings.
- **Not built:** notifications and reader display preferences, newsletter sending.

Some analytics figures are samples, and are labelled on screen.

## 2. Before you start
| You need | Version | Check with |
|---|---|---|
| Git | any recent | `git --version` |
| Node.js | 22 or newer | `node -v` |
| MySQL | 8 or newer (MariaDB also works) | Docker, XAMPP or a server with phpMyAdmin |

Know these first:
- The stack is **TypeScript, NestJS and MySQL**. There is no ORM: queries are plain SQL.
- There is **no frontend framework**. News pages are HTML built on the server; CMS pages are static HTML with plain JavaScript.
- The approved design is in `design/`. It is large (about 265 MB), so the first clone takes a while.
- This repository is **public**. Never commit `.env`, passwords, tokens or real people's data.
- The phase documents in `design/` mention PostgreSQL. **We use MySQL.** Where they differ from the code, follow the code and `AGENTS.md`.

## 3. First-time setup, step by step
Commands are for Windows PowerShell. On macOS or Linux use `cp` instead of `copy`.

**Step 1. Get the code**

    git clone https://github.com/OjuoyeMoshoodOlawale/vantagenews.git
    cd vantagenews

**Step 2. Start MySQL.** With Docker (keep it on one line):

    docker run --name my-mysql -e MYSQL_ALLOW_EMPTY_PASSWORD=yes -p 127.0.0.1:3306:3306 -v mysql_data:/var/lib/mysql -d mysql:latest

Or start MySQL in XAMPP. Run only one, because both use port 3306. An empty password is for your own computer only.

**Step 3. Create the database** (wait about 30 seconds after starting Docker):

    docker exec my-mysql mysql -uroot -e "CREATE DATABASE vantage CHARACTER SET utf8mb4"

In phpMyAdmin instead: **New**, name `vantage`, collation `utf8mb4_unicode_ci`.

**Step 4. Settings**

    copy .env.example .env

| Setting | Meaning |
|---|---|
| `DATABASE_URL` | `mysql://user:password@host:3306/vantage`. URL-encode special characters in the password. |
| `PORT` | Web port, 3000 by default |
| `PUBLIC_URL` | Site address used in email links and the sitemap |
| `SMTP_URL`, `MAIL_FROM` | Email. Leave `SMTP_URL` empty locally and links are printed in the terminal. |

**Step 5. Install, build, add demo data**

    npm install
    npm run build
    npm run seed

**Step 6. Run**

    npm run dev

Open http://localhost:3000 for the news and http://localhost:3000/login for the newsroom.

**Demo accounts** (password `Demo-Pass-2026!`, local use only):

| Email | Role |
|---|---|
| `admin@demo.test` | Admin |
| `editor@demo.test` | Editor |
| `chidi@demo.test` | Journalist |
| `amina@demo.test` | Waiting for approval |

Staff accounts sign in at `/login`. The demo reader, `reader@demo.test` (same password), signs in at `/news/account`.

### Demo data
`npm run seed` adds the demo accounts above and at least five fictional stories in every section, with photos, topics and 30 days of random readership. It is safe to run again: existing items are skipped. Run `npm run build` first if the code changed. To start over, drop and recreate the database (this deletes everything), then seed. Never seed a live site.

## 4. Daily development
Use two terminals.

- **Terminal 1:** `npm run dev`, left running. It recompiles and restarts when code changes, including after a pull.
- **Terminal 2:** `git pull` before you start, then your Git commands.

Refresh the browser to see changes. Run `npm install` only when a `package.json` changed. Run `npm run seed` when you want new demo data.

| Command | Does |
|---|---|
| `npm run dev` | Build, watch and run |
| `npm run build` | Compile TypeScript |
| `npm start` | Run the compiled app |
| `npm run seed` | Demo accounts, stories and readership |
| `npm test` | End-to-end tests (deletes data, see Testing) |

## Two-factor sign-in
Admins and editors turn it on under **My Security**, using an authenticator app. If someone loses their phone, set `TWO_FA_EMAIL` on the server and run `npm run disable-2fa`. The server clock must be accurate.

## Backups
`npm run backup` saves the database and photos in `backups/<time>/` (ignored by Git). It needs `mysqldump`, or `BACKUP_DOCKER=my-mysql` in `.env` when MySQL runs in Docker. Backups contain personal data: keep them private and copy them off the server. Schedule it daily with Task Scheduler or cron.

To restore into an empty database (this example is for Docker), then copy `img` back into `apps/api/public/img`:

    docker cp backups/<time>/db.sql my-mysql:/tmp/db.sql
    docker exec my-mysql mysql -uroot -e "source /tmp/db.sql" vantage

## 5. Project structure

    vantagenews/
    ├── apps/
    │   ├── api/                  BACKEND (NestJS)
    │   │   ├── src/              TypeScript source
    │   │   ├── sql/              database migrations, 001 onwards
    │   │   ├── public/           files served as-is: brand.css, favicon.svg, img/
    │   │   ├── test/             approval.test.js
    │   │   └── dist/             build output (not in Git)
    │   └── cms-web/              FRONTEND for staff
    │       ├── index.html        sign-in pages and the whole CMS
    │       └── analytics.html    analytics dashboard
    ├── design/                   approved screens and specs (reference only)
    ├── scripts/dev.js            the `npm run dev` watcher
    ├── .env.example              copy to .env
    ├── AGENTS.md                 rules for AI assistants
    ├── PROGRESS.md               screen-by-screen status
    └── HANDOVER.md               early handover notes (PROGRESS.md is newer)

Backend source, in `apps/api/src`:

| File | Responsibility |
|---|---|
| `main.ts` | Starts the app, runs migrations, page routes, headers |
| `app.ts` | Module list; sign-up, login, users, analytics controllers |
| `auth.ts` | Sessions and guards: `Staff`, `Editor`, `Admin`, `Csrf` |
| `db.ts` | MySQL connection, `all()`, `run()`, migration list |
| `articles.ts` | Drafts, review, publishing, scheduling |
| `public.ts` | **Public homepage and article pages**, reader tracking |
| `browse.ts` | Search, archive, authors, topics, newsletter page |
| `format.ts` | Turns article markup into safe HTML |
| `uploads.ts`, `media.ts` | Photo upload and library |
| `sections.ts`, `hubs.ts`, `tags.ts` | Sections, hub pages, topics |
| `comments.ts`, `newsletter.ts`, `ads.ts` | Comments, subscribers, advertisements |
| `settings.ts` | Website settings, `robots.txt`, sitemap |
| `activity.ts`, `mail.ts` | Activity log, email |
| `seed.ts`, `demo.ts`, `create-admin.ts` | Demo data and first admin |

## 6. Backend and frontend
Both run as **one app on one port**. There is no separate frontend server.

| Part | Where | How it is built |
|---|---|---|
| API | `apps/api/src` | JSON under `/api/v1` |
| Public website | `apps/api/src/public.ts`, `browse.ts` | HTML and CSS written inside TypeScript, rendered on the server for search engines |
| Staff pages | `apps/cms-web/*.html` | Static HTML, CSS and JavaScript calling the API |
| Shared brand | `apps/api/public/brand.css`, `favicon.svg` | Colours, fonts and logo from design screens 01-03 |

Editing a CMS page needs only a browser refresh. Editing TypeScript is rebuilt by `npm run dev`.

In the CMS, each screen is a `<div data-p="name">` shown at `/login#name`. `data-editor` and `data-admin` hide items by role. Hiding is only cosmetic: the API must enforce access.

## 7. Pages
**Public**

| Address | Page |
|---|---|
| `/` | Redirects to `/news` |
| `/news`, `/news?desk=Business` | Homepage, section or hub |
| `/news/:id` | Article and comments |
| `/news/topic/:tag` | Stories on a topic |
| `/news/authors`, `/news/authors/:id` | Journalists |
| `/news/search`, `/news/archive` | Search and archive |
| `/news/account` | Reader sign-up, sign-in, saved articles |
| `/news/newsletter` | Subscribe, confirm, unsubscribe |
| `/sitemap.xml`, `/robots.txt` | For search engines |

**Staff**

| Address | Page |
|---|---|
| `/login`, `/register` | Sign in, request a journalist account |
| `/verify-email`, `/forgot-password`, `/reset-password` | Account emails |
| `/login#dashboard` | CMS home |
| `/login#articles`, `#write`, `#media` | Everyone signed in |
| `/login#review`, `#comments`, `#tags` and `/cms/analytics` | Editors and admins |
| `/login#users`, `#journalists`, `#sections`, `#ads`, `#subscribers`, `#activity`, `#settings` | Admins |

## 8. Roles and workflow
| Role | Can do |
|---|---|
| Journalist | Write, save drafts, submit, fix returned articles, manage own photos |
| Editor | Also publish, schedule, return and edit articles, moderate comments and topics, see analytics |
| Admin | Also approve accounts, change roles, manage sections, ads, subscribers and settings |

A journalist joins in this order: registers, verifies their email, is approved by an admin, then can sign in.

An article moves like this: `DRAFT` → `SUBMITTED` → `PUBLISHED`, or back as `RETURNED`. Editors may publish directly or set it as `SCHEDULED`.

When writing, leave a blank line between blocks:

    ## Subheading
    > A quote
    - A list item
    **bold** and [a link](https://example.com)

**Readers** are separate from staff: own tables, own cookie, no access to the newsroom.

**Taking stories down.** Editors can **Hide** a published article and **Restore** it. Admins can **Delete** it permanently, with its comments and statistics. Each needs a reason, recorded in the activity log. Copies may remain in search engines, social media and backups.

## 9. API
All paths start with `/api/v1`. Every `POST`, `PUT` and `DELETE` needs the header `X-Requested-With: vantage`, except `/track`. Sign-in uses a cookie that lasts 8 hours.

| Area | Paths |
|---|---|
| Account | `/auth/register`, `login`, `logout`, `me`, `verify`, `resend`, `forgot`, `reset` |
| Articles | `/articles` (create), `/articles/:id` (edit, delete draft), `mine`, `all`, `submitted`, `preview`, `:id/claim`, `:id/publish`, `:id/return` |
| Content | `/uploads`, `/media`, `/sections`, `/tags`, `/comments/:articleId`, `/newsletter` |
| Readership | `/track/:articleId` |
| Admin | `/admin/users`, `analytics`, `ads`, `comments`, `subscribers`, `activity`, `settings` |

The exact methods and guards are the decorators at the top of each controller.

## 10. Database
Migrations are the numbered files in `apps/api/sql`. They run automatically when the app starts, and on seed.

Main tables: `users`, `user_sessions`, `email_tokens`, `audit_logs`, `articles`, `article_events`, `article_tags`, `sections`, `media`, `comments`, `subscribers`, `ads`, `settings`.

To change the database:
1. Add the next numbered file, such as `018_name.sql`.
2. Add its name to the list in `db.ts`.
3. Make it **safe to run on every start**, because every file runs each time. Use `IF NOT EXISTS`, `INSERT IGNORE` or `ADD COLUMN`.
4. Do not set a table charset or collation, or foreign keys can fail.
5. Do not put `;` inside a text value, because files are split on it.
6. Never edit a column that exists only by changing an old `CREATE TABLE`. Old databases will not get it.

## 11. Adding a feature, step by step
1. `git pull`, and read `PROGRESS.md`.
2. Open the screen in `design/<number>_<name>/`: `screen.png` shows it and `code.html` has the markup.
3. Add a migration if you need new data (section 10).
4. Add a controller, and register it in the module in `app.ts`.
5. Protect it: `@UseGuards(Staff)`, or `Staff, Editor`, or `Staff, Admin`.
6. Validate input, and use `?` placeholders in SQL. Never join user text into a query.
7. Add the page or CMS panel. Escape text with `esc()` in server HTML, and use `textContent` in the CMS.
8. Add a check to `apps/api/test/approval.test.js`, including that the wrong role is refused.
9. Run `npm test`, then try it in the browser at phone and desktop widths.
10. Update `PROGRESS.md`, this file and `AGENTS.md`, then commit and push.

With more than one developer, work on a branch and open a pull request into `main`. Never force-push.

## 12. Testing
Tests **delete all data** in the database they use, so they need their own, with a name ending in `_test`.

    docker exec my-mysql mysql -uroot -e "CREATE DATABASE vantage_test CHARACTER SET utf8mb4"
    $env:DATABASE_URL="mysql://root@localhost:3306/vantage_test"
    npm test
    Remove-Item Env:DATABASE_URL

Run the last line, or later commands in that terminal keep using the test database.

The tests cover the API and server pages. They do not click through the CMS, so check screens by hand.

## 13. Security rules
- Every new API route needs the right guard, and a test proving others are refused.
- Passwords are hashed with Argon2. Never log passwords or tokens.
- Do not enable CORS without revisiting the request-header protection.
- Uploads must go through `uploads.ts`, which re-encodes images and removes location data.
- Reader tracking stores no IP addresses or cookies. Keep it that way.
- Admin accounts are created only from the server, not from the website.

## 14. Going live
This has not been deployed or security-reviewed yet. Before launch:

- [ ] Set `NODE_ENV=production`, `PUBLIC_URL`, `SMTP_URL` and `MAIL_FROM`, and serve over HTTPS.
- [ ] Use a database user with a password, not `root`. Never run the seed.
- [ ] Create the first admin. In `apps/api`, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (12+ characters), then run `npm run create-admin` after building.
- [ ] Back up the database **and** `apps/api/public/img`, and test a restore.
- [ ] Behind a reverse proxy such as Nginx, set `TRUST_PROXY=1`, or all visitors share one rate limit. Set it only when a proxy is really there.
- [ ] Run a single app process. Settings are cached in memory.
- [ ] Test real email delivery.
- [ ] Set `CONTACT_EMAIL`, and have a lawyer check `/news/privacy` against the Nigeria Data Protection Act.

Ad and view counts include bots, so do not bill advertisers from them.

## 15. Troubleshooting
| Problem | Fix |
|---|---|
| `Unknown database 'vantage'` | Create it (step 3). Check you don't have two MySQL servers on port 3306. |
| `ECONNREFUSED ...3306` | Start MySQL: `docker start my-mysql` or XAMPP. |
| Foreign key "incompatible" | From an old version. Pull, then drop and recreate the database. This deletes its data. |
| Blank or old page after `git pull` | Restart `npm run dev`, then press `Ctrl+F5`. |
| `Cannot find module` after a pull | Stop `npm run dev` with `Ctrl+C`, run `npm install`, then start it again. |
| Port 3000 in use | Stop the other app, or set `PORT` in `.env`. |
| Account locked | Wait 15 minutes, or reset the password. |
| No email arrives locally | Look for the link in the `npm run dev` terminal. |

## 16. Working with Claude
In Claude Code, on your computer or at claude.ai/code, open this repository and start with:

> Read AGENTS.md, README.md and PROGRESS.md. Run the tests, then tell me your plan for: (your task).

Ask for one feature at a time, review the changes, and never paste tokens or passwords into a chat.
