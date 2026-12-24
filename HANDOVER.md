# Handover: front end

## The design
The full Stitch export is in `design/`: 100 screens (each with `code.html` and `screen.png`), `vantage_news_design_system.md` and the phase 6.1-6.4 specs.
Read a screen's `screen.png` and `code.html` before building it.

## What matches it today
| Screens | State |
|---|---|
| 99 analytics dashboard (desktop) | Built from it, adapted rather than pixel-exact. Some data is sample. |
| 100 analytics dashboard (mobile) | Responsive version of 99; not compared with screen 100. |
| 35, 37, 39, 41, 67 account screens | Layout and colours followed on `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/login`. No 2FA, remember me, show password, strength meter or terms checkbox. Reader accounts (33) do not exist. |
| 04-07 homepage | Partly built at `/news`: masthead, sections, lead story, top stories. Demo images (seed only; journalists can upload one photo per story) and a lower story grid when there are more than 5 stories. No ads or breaking bar. |
| 11-12 article detail | Partly built at `/news/:id`: headline, byline, body, most read. Hero image for seeded demo stories. Shows the story photo. No sharing or comments. |
| All other screens | Not built. 73-74 review has a plain working version on the sign-in page. |

## Build order
1. Shared tokens, header, footer and layout from screens 01-03 and 08.
2. Public homepage, section and article pages (04-14), fed by published articles; keep the view, click and read tracking.
3. Sign-in and account screens (33-42).
4. CMS shell, articles and review (67-74, 93-97).
5. Media, categories, tags, authors (75-80).
6. Search, hubs, archive (15-32).
7. Reader accounts, comments, notifications, newsletters (43-66).
8. Readers, moderation, ads, users, roles, settings (81-92, 98).

Many screens need new database tables and API endpoints, not only HTML. Stack and database decisions in AGENTS.md override the phase 6 specs.
The front end is currently static HTML served by NestJS; `public-web` and `worker` apps do not exist yet. Decide the front-end framework before step 1.

## First prompt
> Read AGENTS.md, HANDOVER.md and README.md, then run the tests. The design is in design/. Do step 1 of the build order only, show me how it compares with the screens, then commit and push.
