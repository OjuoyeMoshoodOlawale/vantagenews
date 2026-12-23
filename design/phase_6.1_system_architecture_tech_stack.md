# VANTAGE NEWS — Backend Architecture & System Specification
## Part 1: System Architecture, Technology Stack, Module Boundaries & Deployment Topology

**Website:** `https://vantagenews.cda.com.ng/`  
**Brand:** VANTAGE NEWS — *INDEPENDENT JOURNALISM. CLEAR PERSPECTIVES.*  
**Coverage:** NIGERIA. AFRICA. THE WORLD.  
**Phase:** 6 (Architecture & Technical Specification)

---

## 1. Architecture Objectives & Guiding Principles

This specification defines a single, cohesive, production-grade backend architecture supporting all five completed frontend phases:
- **Phase 1–3 (Public Newspaper):** Homepage, breaking news ticker, category/section fronts, article detail, opinion/editorial, investigations, special reports, explainers, author profiles/directory, topic hubs, archives, and search.
- **Phase 4 (Reader Experience):** Registration, email verification, password reset, saved articles, reading history, threaded comments & reactions, notifications, newsletter preferences, security & privacy controls.
- **Phase 5 (Editorial CMS & Admin):** Staff login, newsroom dashboard, multi-stage editorial workflow, article versioning, media library, taxonomy management, author management, comment moderation, reader management, newsletter campaigns, ad campaigns, RBAC, immutable audit logs, website & SEO settings.

### Core Architectural Decisions
1. **Modular Monolith First:** Deployed as one NestJS/TypeScript API binary + one background Worker binary sharing a single codebase and PostgreSQL database. Module boundaries are strictly enforced via NestJS modules and public service interfaces so high-throughput domains (e.g., Search, Media Processing, Analytics) can be extracted later without rewriting business logic.
2. **Read-Heavy Public Optimization:** Newspaper traffic is >95% anonymous reads with sudden spikes on breaking news. Public endpoints are backed by Redis response caching + CDN edge caching, while editorial writes and reader mutations hit PostgreSQL with strict ACID guarantees.
3. **Zero Unnecessary Complexity:** No premature microservices, no distributed message brokers beyond Redis/BullMQ, no separate search cluster at MVP (PostgreSQL Full-Text Search + `pg_trgm` handles 100k+ articles cleanly).

---

## 2. Technology Stack Evaluation & Rationale

| Layer | Selected Technology | Purpose & Rationale |
| :--- | :--- | :--- |
| **Runtime** | **Node.js 22 LTS** | Non-blocking I/O ideal for REST APIs, SSR/frontend BFF calls, and streaming uploads; unified TypeScript across frontend & backend. |
| **Language** | **TypeScript 5.x (strict)** | Compile-time type safety across DTOs, Prisma models, RBAC guards, and API contracts. |
| **Framework** | **NestJS 10.x (Fastify adapter)** | Enforces modular monolith boundaries (`@Module`), dependency injection, declarative Guards/Interceptors, OpenAPI generation, and high throughput via Fastify. |
| **Validation** | **Zod + `nestjs-zod`** | Single schema source of truth for runtime request validation, TypeScript inference, and OpenAPI schema generation. |
| **Database** | **PostgreSQL 16** | ACID transactions for editorial workflows & RBAC, native `tsvector` + GIN full-text search, JSONB for flexible settings/audit diffs, partial indexes for soft deletes. |
| **ORM & Migrations** | **Prisma ORM 6.x** | Type-safe queries, declarative schema, deterministic SQL migrations (`prisma migrate deploy`), and clean transaction API (`$transaction`). |
| **Cache & Queue** | **Redis 7.x + BullMQ** | Dual-purpose: sub-millisecond public page/article caching + reliable background job queues (scheduled publishing, image processing, emails, newsletters) with retries & dead-letter queues. |
| **Object Storage** | **S3-Compatible Storage (e.g., AWS S3 / Cloudflare R2)** | Stores original uploads and generated WebP/AVIF variants outside PostgreSQL; zero database bloat. |
| **Image Processing** | **Sharp (libvips)** | Fast in-worker resizing, EXIF stripping, WebP/AVIF transcoding, and responsive srcset generation. |
| **CDN** | **Cloudflare (or CloudFront)** | Edge caching for public media assets and cacheable `GET /api/v1/articles/*` responses; DDoS protection and TLS termination. |
| **Email Delivery** | **Postmark / Amazon SES / Resend (abstracted via `EmailProvider`)** | Transactional emails (verification, password reset, editorial alerts) separated from bulk newsletter campaigns for sender reputation isolation. |
| **Observability** | **Pino (structured JSON logs) + OpenTelemetry + Sentry + Prometheus/Grafana** | Request-ID correlation, slow query tracking, error alerting, and queue depth monitoring. |

---

## 3. System Architecture Diagram

```text
+-----------------------------------------------------------------------------------+
|                                  CLIENT LAYER                                     |
|  +---------------------------+  +----------------------+  +--------------------+  |
|  | Public Newspaper Website  |  | Reader Account UI    |  | Editorial CMS      |  |
|  | (vantagenews.cda.com.ng)  |  | (Profile/Bookmarks)  |  | (Newsroom Admin)   |  |
|  +-------------+-------------+  +----------+-----------+  +---------+----------+  |
+----------------|---------------------------|------------------------|-------------+
                 | HTTPS                     | HTTPS                  | HTTPS
                 v                           v                        v
+-----------------------------------------------------------------------------------+
|                          EDGE & CDN (Cloudflare / WAF)                            |
|   - TLS Termination, DDoS Mitigation, Rate Limiting (IP/Edge)                     |
|   - Static Media Caching (media.vantagenews.cda.com.ng)                           |
|   - Public GET API Edge Cache (Cache-Control + Surrogate-Key invalidation)        |
+----------------+----------------------------------------------------+-------------+
                 |                                                    |
                 v                                                    v
+-----------------------------------------------------------------------------------+
|                     NESTJS MODULAR MONOLITH API (/api/v1)                         |
|                                                                                   |
|  [Auth & RBAC Guard] -> [Validation Pipe (Zod)] -> [Domain Modules]               |
|   - AuthModule        - ArticlesModule       - WorkflowModule   - MediaModule     |
|   - AuthorsModule     - TaxonomyModule       - ReaderModule     - CommentsModule  |
|   - SearchModule      - NewsletterModule     - AdsModule        - AdminAuditModule|
+---+--------------------+--------------------+--------------------+----------------+
    |                    |                    |                    |
    v                    v                    v                    v
+-----------+    +---------------+    +---------------+    +-----------------------+
|PostgreSQL |    | Redis 7       |    | S3 / R2       |    | BullMQ Worker Process |
| 16        |    | - Response    |    | Object Storage|    | - Scheduled Publish   |
| - Primary |    |   Cache       |    | - Originals   |    | - Sharp Image Jobs    |
| - FTS GIN |    | - Rate Limits |    | - WebP/AVIF   |    | - Newsletter Batches  |
| - Read    |    | - BullMQ      |    | - Documents   |    | - Email Verification  |
|   Replica |    |   Queues      |    +---------------+    | - Sitemap & Analytics |
+-----------+    +---------------+                         +-----------+-----------+
                                                                       |
                                                                       v
                                                           +-----------------------+
                                                           | External Integrations |
                                                           | - Transactional Email |
                                                           | - Bulk Newsletter SMTP|
                                                           | - Sentry / Metrics    |
                                                           +-----------------------+
```

---

## 4. Backend Module Architecture & Responsibilities

| Module | Primary Responsibilities | Key Dependencies |
| :--- | :--- | :--- |
| **`AuthModule`** | Reader & CMS registration/login, Argon2id hashing, JWT access + rotating refresh tokens, session management, email verification, password reset, login lockout. | `UsersModule`, `Redis`, `QueueModule` |
| **`RbacModule`** | Role & permission resolution, `@RequirePermissions(...)` guard, separation of Reader vs CMS Staff scopes. | `PostgreSQL`, `Redis` (permission cache) |
| **`ArticlesModule`** | Public article retrieval, homepage/section feeds, article CRUD, `article_versions` snapshots, related stories, soft delete. | `TaxonomyModule`, `AuthorsModule`, `MediaModule`, `CacheModule` |
| **`WorkflowModule`** | State machine (`Draft -> Submitted -> Under Review -> Changes Requested -> Approved -> Scheduled -> Published -> Archived`), review notes, assignments, history. | `ArticlesModule`, `RbacModule`, `AuditModule`, `QueueModule` |
| **`TaxonomyModule`** | Categories, Tags, Topics, Editorial Series, slug uniqueness, canonical hierarchy. | `PostgreSQL`, `CacheModule` |
| **`AuthorsModule`** | Staff journalists, editors, guest contributors, bios, social links, expertise, author article listings. | `MediaModule`, `PostgreSQL` |
| **`MediaModule`** | Pre-signed or streamed upload validation (magic bytes), `media_assets`, folders, usage tracking, Sharp worker dispatch. | `ObjectStorage`, `QueueModule` |
| **`ReaderModule`** | Reader profiles, saved bookmarks, reading history, followed topics/authors, in-app notifications & preferences. | `ArticlesModule`, `PostgreSQL` |
| **`CommentsModule`** | Threaded comments (parent/child), reactions, reader reporting, moderator review queue, ban/hide actions. | `ArticlesModule`, `RbacModule`, `AuditModule` |
| **`SearchModule`** | PostgreSQL `tsvector` + `pg_trgm` full-text search, weighted ranking (headline > excerpt > body), suggestions, search logs. | `PostgreSQL`, `Redis` |
| **`NewsletterModule`** | Double opt-in subscriptions, topic preferences, unsubscribe tokens, campaign creation, batched BullMQ delivery & logs. | `QueueModule`, `EmailProvider` |
| **`AdsModule`** | Advertisers, campaigns, placement slots (Leaderboard, Sidebar, In-Article), active date scheduling, impression/click counters. | `MediaModule`, `Redis` (fast counters) |
| **`AuditAnalyticsModule`** | Immutable `audit_logs` & `admin_activity_logs`, privacy-safe `article_views` (hashed IP/session, no PII), SEO/site settings. | `PostgreSQL`, `QueueModule` |

---

## 5. Development Folder Structure

```text
vantage-backend/
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── src/
│   ├── main.ts                      # API bootstrap (Fastify, Helmet, CORS, Swagger)
│   ├── worker.ts                    # Standalone BullMQ worker entrypoint
│   ├── app.module.ts
│   ├── config/                      # Env validation (Zod), DB, Redis, S3, Mail configs
│   ├── common/
│   │   ├── decorators/              # @CurrentUser, @RequirePermissions, @Public
│   │   ├── filters/                 # Global HTTP & Prisma exception filter
│   │   ├── guards/                  # JwtAuthGuard, CmsOnlyGuard, PermissionsGuard
│   │   ├── interceptors/            # ResponseEnvelopeInterceptor, AuditInterceptor
│   │   ├── pipes/                   # ZodValidationPipe
│   │   └── utils/                   # Slugify, Argon2, pagination, IP-hash
│   ├── modules/
│   │   ├── auth/
│   │   ├── rbac/
│   │   ├── users/
│   │   ├── articles/
│   │   ├── workflow/
│   │   ├── taxonomy/
│   │   ├── authors/
│   │   ├── media/
│   │   ├── reader/
│   │   ├── comments/
│   │   ├── search/
│   │   ├── newsletter/
│   │   ├── ads/
│   │   ├── settings/
│   │   └── audit-analytics/
│   └── jobs/                        # BullMQ processors (publish, images, mail, cleanup)
├── test/
│   ├── unit/
│   └── e2e/
├── Dockerfile
├── docker-compose.yml               # Local Postgres 16 + Redis 7 + MinIO (S3)
└── package.json
```

---

## 6. Deployment Architecture & Environments

### Environments
1. **Development:** Local Docker Compose (`PostgreSQL 16`, `Redis 7`, `MinIO` for S3, `Mailpit` for email capture). Hot reload via `nest start --watch`.
2. **Staging:** Mirrors production topology at reduced scale; seeded with anonymized editorial data; runs automated E2E & migration dry-runs before production release.
3. **Production:** Stateless containerized API (2+ replicas behind Load Balancer) + Worker container (1+ replicas) + Managed PostgreSQL (Primary + Read Replica) + Managed Redis (HA) + S3/R2 + Cloudflare CDN.

### Deployment & Operations Strategy
- **CI/CD Pipeline:** `lint -> typecheck -> unit tests -> integration tests (Testcontainers) -> prisma migrate diff -> build Docker image -> deploy Staging -> run smoke tests -> manual/gated promote to Production -> prisma migrate deploy`.
- **Database Migrations:** Zero-downtime expand-and-contract pattern (`prisma migrate deploy` runs as a pre-deploy release job before rolling API pods).
- **Automated Backups & Restore:** Daily encrypted PostgreSQL snapshots + continuous WAL archiving (Point-in-Time Recovery up to 5 minutes). Monthly automated restore drill into Staging. S3 versioning enabled on `media_assets` bucket.
- **Health Checks:**
  - `GET /health/live` — Process up (200 OK).
  - `GET /health/ready` — Checks PostgreSQL `SELECT 1`, Redis `PING`, and S3 head bucket; returns 503 if any critical dependency is down.
- **Secrets Management:** Runtime injection via cloud Secrets Manager / Vault (never committed to Git). Separate signing keys for Reader JWTs vs CMS Staff JWTs.
