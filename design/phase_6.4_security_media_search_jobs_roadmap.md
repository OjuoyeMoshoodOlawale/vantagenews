# VANTAGE NEWS — Backend Architecture & System Specification
## Part 4: Security, Media Processing, Search, Background Jobs, Caching & Implementation Roadmap

---

## 1. Authentication & Security Architecture

### Cryptographic & Session Controls
- **Password Hashing:** `Argon2id` (`memoryCost: 65536` KiB, `timeCost: 3`, `parallelism: 1`) with per-user random salt.
- **Dual-Audience Tokens:**
  - **Access Token (JWT, EdDSA/RS256):** 15-minute TTL for Readers, 10-minute TTL for CMS Staff; carries `sub`, `aud` (`vantage-reader` | `vantage-cms`), `accountType`, `sessionId`. Stored in memory only (never `localStorage`).
  - **Refresh Token:** Opaque 256-bit random secret stored in `HttpOnly; Secure; SameSite=Lax` cookie (`Path=/api/v1/auth`). SHA-256 hash stored in `user_sessions`.
- **Refresh Token Rotation & Reuse Detection:** Every `POST /auth/refresh` issues a new refresh token in the same `token_family_id` and marks the old token revoked. If a revoked token is presented again (replay attack), the entire `token_family_id` is immediately revoked and the user must re-authenticate.
- **Brute-Force & Lockout:** Redis sliding window rate limit (`5 req/min` per IP on `/auth/login`). After 5 consecutive failed attempts on an account, `users.locked_until = NOW() + 15 minutes` and an alert is logged.
- **CMS Stricter Controls:** CMS login enforces `account_type = 'STAFF'`, optional IP allowlisting / MFA TOTP readiness, shorter access TTL (10m), and explicit `PermissionsGuard` checks on every route.
- **Web Hardening:** Strict `CORS` allowlist (`vantagenews.cda.com.ng`, `cms.vantagenews.cda.com.ng`), `Helmet` security headers (`CSP`, `HSTS`, `X-Frame-Options: DENY`), double-submit/Origin check for cookie-backed refresh endpoints, parameterized queries via Prisma (SQLi prevention), and `DOMPurify` server-side sanitization on article/comment HTML (XSS prevention).

### Authentication Flow Diagram
```text
Client (Reader/CMS)              API (/auth/login)               PostgreSQL + Redis
        |                                |                                |
        |-- POST email + password ------>|                                |
        |                                |-- Check IP rate limit (Redis)->|
        |                                |-- Fetch user + Argon2id verify>|
        |                                |-- Verify portal == accountType |
        |                                |-- Insert user_sessions row --->|
        |<-- 200 {accessToken} + --------|                                |
        |    Set-Cookie: vn_refresh      |                                |
```

---

## 2. Media Storage & Image Processing Architecture

- **No Binary Blobs in PostgreSQL:** All images and documents are stored in S3/R2; PostgreSQL stores only metadata and variant keys in `media_assets`.
- **Upload Validation:** Streams are checked for max size (10 MB images, 25 MB PDFs) and **magic-byte signature** (`file-type` library)—never trusting `Content-Type` or file extension alone. Allowed image types: `image/jpeg`, `image/png`, `image/webp`, `image/avif`.
- **Processing Pipeline (BullMQ + Sharp):**
  1. API uploads raw validated file to S3 (`originals/{yyyy}/{mm}/{uuid}.{ext}`), inserts `media_assets`, and enqueues `media.process` job.
  2. Worker downloads original, strips EXIF/GPS metadata (journalist source safety!), and generates responsive variants: `thumb` (320w), `card` (640w), `feature` (1280w), and `hero` (1920w) in **WebP** and **AVIF** (plus JPEG fallback).
  3. Worker updates `media_assets.variants` JSONB and dimensions (`width`, `height`).
  4. Public delivery via `https://media.vantagenews.cda.com.ng/{key}` behind Cloudflare CDN with `Cache-Control: public, max-age=31536000, immutable`.

### Media Upload Flow
```text
CMS Editor -> POST /admin/media -> Validate Magic Bytes -> Put S3 (originals/)
   -> Insert media_assets -> Enqueue media.process -> Return 201
Worker -> Fetch Original -> Strip EXIF -> Sharp Resize (WebP/AVIF) -> Put S3 (variants/) -> Update media_assets
```

---

## 3. Search & Content Discovery

- **Initial Scale Engine:** **PostgreSQL 16 Full-Text Search (`tsvector` + GIN index) + `pg_trgm`**. Zero extra infrastructure to operate, transactional consistency on publish/unpublish, and <30ms latency for 100k+ articles.
- **Weighted Ranking:** Database trigger maintains `articles.search_vector`:
  - Weight `A`: `title` (headline)
  - Weight `B`: `excerpt` + `categories.name` + `topics.name` + `authors.full_name`
  - Weight `C`: `body` (stripped of HTML tags)
- **Ranking Formula:** `ts_rank_cd(search_vector, websearch_to_tsquery('english', $q))` combined with recency decay so breaking/recent stories rank above stale matches.
- **Filters & Pagination:** Category slug, `article_type`, author slug, date range (`published_at`), sorted by `relevance` or `latest`, keyset/page pagination.
- **Suggestions & Popular Searches:** `GET /search/suggestions` uses `pg_trgm` similarity on `articles.title`, `topics.name`, and `authors.full_name`, cached in Redis for 5 minutes. Popular searches aggregated nightly from `search_logs`.
- *(Future Upgrade Path: Extract `SearchModule` behind `SearchProvider` interface to Meilisearch/Typesense if corpus exceeds 500k+ articles or requires typo-tolerant multi-language stemming.)*

---

## 4. Background Jobs & Automation (BullMQ on Redis)

| Queue / Job | Trigger | Retry & Failure Handling |
| :--- | :--- | :--- |
| **`editorial.publish-scheduled`** | Delayed job at `scheduled_at` + 1-min cron sweep fallback | 5 retries, exponential backoff (10s -> 160s); alerts `#ops-alerts` on DLQ. |
| **`media.process`** | On `POST /admin/media` | 3 retries (5s, 30s, 120s); marks asset `processing_failed` on DLQ. |
| **`email.transactional`** | Verify email, password reset, review alerts | 5 retries, exponential backoff; provider webhook tracks bounces. |
| **`newsletter.dispatch`** | Campaign send; fans out batches of 100 verified subscribers | Per-batch idempotency key (`campaign_id + subscriber_id` in `newsletter_delivery_logs`); 3 retries per batch. |
| **`notifications.fanout`** | Breaking news or followed-author publish | Batched cursor insert into `notifications`; 3 retries. |
| **`analytics.aggregate`** | Every 5 minutes (flushes Redis `article_views` & `ad_metrics` to Postgres) | Idempotent `UPSERT` by `(article_id, view_date)`. |
| **`maintenance.cleanup`** | Daily 03:00 WAT cron | Purges expired `user_sessions`, `password_reset_tokens`, `email_verification_tokens` > 30 days old. |
| **`seo.sitemap-rebuild`** | On `PUBLISHED` / `ARCHIVED` transition | Rebuilds `sitemap-news.xml` (last 48h) & `sitemap.xml`, uploads to S3/CDN, pings Google News. |

### Newsletter Delivery Flow
```text
Editor Schedules Campaign -> BullMQ Dispatcher -> Queries VERIFIED Subscribers (chunked 100)
   -> Enqueues Batch Jobs -> Email Provider (SES/Postmark) -> Records newsletter_delivery_logs
```

---

## 5. Caching & Performance Strategy

- **L1 — CDN Edge (Cloudflare):** Caches public `GET /articles/*`, `GET /categories/*`, `GET /topics/*` with `Cache-Control: public, s-maxage=120, stale-while-revalidate=600` and `Surrogate-Key` headers (e.g., `article:slug`, `category:politics`, `home`).
- **L2 — Redis Response Cache:** Caches homepage payload (`60s`), section fronts (`120s`), article detail (`120s`), most-read (`300s`), and search results (`60s`).
- **Event-Driven Invalidation:** When `WorkflowModule` publishes, updates, or archives an article, it emits `ArticlePublishedEvent` -> `CacheInvalidationListener` deletes matching Redis keys (`home`, `category:{slug}`, `article:{slug}`) and issues a Cloudflare Purge-by-Tag API call.
- **Database Performance:** Partial indexes on `WHERE status = 'PUBLISHED' AND deleted_at IS NULL`, `PgBouncer` connection pooling in production, and read-replica routing for heavy CMS reporting/analytics queries.

---

## 6. Implementation Roadmap & Scope Boundaries

### Essential MVP (Weeks 1–6)
1. **Milestone 1 (Weeks 1–2):** Project scaffold, Prisma schema & migrations, `AuthModule` (Argon2id, JWT + refresh rotation), `RbacModule` (roles & permissions seed).
2. **Milestone 2 (Weeks 3–4):** `ArticlesModule`, `WorkflowModule` (all 8 states + `article_versions`), `TaxonomyModule`, `AuthorsModule`, `MediaModule` (S3 + Sharp worker).
3. **Milestone 3 (Week 5):** `ReaderModule` (bookmarks, history, notifications), `CommentsModule` (threads + moderation), `SearchModule` (Postgres FTS).
4. **Milestone 4 (Week 6):** `NewsletterModule`, `AdsModule`, `AuditAnalyticsModule`, Redis caching + CDN invalidation, E2E test suite & Staging deployment.

### Later Enhancements (Post-MVP)
- Multi-factor authentication (TOTP) enforced for `Editor-in-Chief` and `Super Admin` roles.
- Dedicated Meilisearch/Typesense cluster if search volume or corpus size demands it.
- Real-time collaborative locking / presence indicators in the CMS article editor via WebSockets.
- Automated AI-assisted tag/related-story suggestions.

### High-Risk Technical Decisions & Mitigations
| Decision | Risk | Mitigation |
| :--- | :--- | :--- |
| **PostgreSQL FTS instead of Elasticsearch** | Lower typo tolerance on complex queries at very large scale. | `pg_trgm` handles title/author fuzzy matching; `SearchProvider` interface allows clean swap later. |
| **Modular Monolith vs Microservices** | Unintended cross-module coupling over time. | Enforce strict NestJS module exports + ESLint boundary rules; never import another module's Prisma repository directly. |
| **Cookie-based Refresh + Memory Access Token** | Requires careful CORS & `SameSite` config across `cms.` and `www.` subdomains. | Serve API under `api.vantagenews.cda.com.ng` or `/api/v1` same-site proxy; explicit `CORS` allowlist. |
