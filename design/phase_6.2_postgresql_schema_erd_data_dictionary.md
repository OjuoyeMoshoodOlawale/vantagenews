# VANTAGE NEWS — Backend Architecture & System Specification
## Part 2: PostgreSQL Database Schema, ERD, Editorial Workflow & Data Dictionary

**Database Engine:** PostgreSQL 16  
**Extensions Required:** `pgcrypto` (`gen_random_uuid()`), `pg_trgm` (fuzzy search & suggestions), `citext` (case-insensitive emails)

---

## 1. Authentication vs. Authorisation (Design Distinction)

- **Authentication (Who are you?):** Verifies identity via credentials (email + Argon2id password hash) and issues short-lived JWT access tokens + rotating refresh tokens tracked in `user_sessions`. **CMS Staff** and **Readers** are further separated by `account_type` (`READER` vs `STAFF`) and distinct token audiences (`aud: "vantage-reader"` vs `aud: "vantage-cms"`).
- **Authorisation (What can you do?):** Evaluated on every protected endpoint via `roles`, `permissions`, `user_roles`, and `role_permissions`. Readers have implicit reader-scoped capabilities; CMS Staff require explicit RBAC permissions (e.g., `articles:approve`, `comments:moderate`, `users:manage`).

---

## 2. Entity Relationship Diagram (ERD)

```text
+---------------+       1:N       +------------------+       N:1       +---------------+
|     users     |<--------------->|    user_roles    |<--------------->|     roles     |
+-------+-------+                 +------------------+                 +-------+-------+
        | 1:1 (if staff)                                                       | 1:N
        v                                                                      v
+---------------+       M:N       +------------------+                 +---------------+
|    authors    |<--------------->| article_authors  |                 |role_permission|
+---------------+                 +--------+---------+                 +-------+-------+
                                           | N:1                               | N:1
                                           v                                   v
+---------------+       1:N       +------------------+       N:1       +---------------+
|  categories   |<----------------+     articles     +---------------->|  permissions  |
+---------------+                 +---+----+----+----+                 +---------------+
                                      |    |    |
           +--------------------------+    |    +--------------------------+
           | 1:N                           | 1:N                           | M:N
           v                               v                               v
+---------------------+       +------------------------+       +-----------------------+
|  article_versions   |       |   editorial_reviews    |       |  article_tags         |
+---------------------+       |   editorial_comments   |       |  article_topics       |
                              | article_status_history |       |  related_articles     |
                              +------------------------+       +-----------------------+
                                                                           |
+---------------+       1:N       +------------------+                     |
| media_folders |<----------------+   media_assets   |<--------------------+ (media_usage)
+---------------+                 +------------------+

+---------------+       1:N       +------------------+       N:1       +---------------+
| reader_profile|---------------->|  saved_articles  |<----------------|   articles    |
| (1:1 users)   |                 | reading_history  |                 +-------+-------+
+-------+-------+                 +------------------+                         | 1:N
        | 1:N                                                                  v
        +-------------------------> notifications / comments <-----------------+
                                              |
                                  +-----------+-----------+
                                  |                       |
                                  v                       v
                         comment_reactions         comment_reports -> moderation_actions

+---------------+       1:N       +----------------------+       1:N       +-------------------+
|  newsletters  |<----------------+ newsletter_campaigns +---------------->| newsletter_logs   |
+---------------+                 +----------------------+                 +-------------------+

+---------------+       1:N       +------------------+       1:N       +---------------+
|  advertisers  |<----------------+   ad_campaigns   |<----------------+ advertisements|
+---------------+                 +------------------+                 +-------+-------+
                                                                               | N:1
                                                                       +---------------+
                                                                       | ad_placements |
                                                                       +---------------+
```

### Key Normalisation & Relationship Decisions
- **Junction Tables (M:N):** `user_roles`, `role_permissions`, `article_authors`, `article_tags`, `article_topics`, `related_articles`, `media_usage`, `saved_articles`, `followed_topics`, `followed_authors`.
- **1:1 Extensions:** `reader_profiles` (1:1 `users`), `notification_preferences` (1:1 `users`), `authors` (optional 1:1 `users` when a journalist also has a CMS login).
- **Soft Deletion (`deleted_at`):** Used on `users`, `articles`, `authors`, `media_assets`, `comments` to preserve audit trails, foreign keys, and legal compliance. Never used on immutable logs (`audit_logs`, `article_status_history`).

---

## 3. Complete PostgreSQL Schema (Modules A–J)

### A. User & Access Management
```sql
CREATE TYPE account_type AS ENUM ('READER', 'STAFF');
CREATE TYPE user_status AS ENUM ('PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'DEACTIVATED');

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email CITEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  account_type account_type NOT NULL DEFAULT 'READER',
  status user_status NOT NULL DEFAULT 'PENDING_VERIFICATION',
  email_verified_at TIMESTAMPTZ,
  failed_login_attempts SMALLINT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(64) NOT NULL UNIQUE, -- e.g. 'super_admin', 'editor_in_chief', 'senior_editor', 'journalist', 'moderator', 'ad_manager'
  display_name VARCHAR(100) NOT NULL,
  description TEXT,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(100) NOT NULL UNIQUE, -- e.g. 'articles:publish', 'comments:moderate'
  module VARCHAR(50) NOT NULL,
  description TEXT NOT NULL
);

CREATE TABLE user_roles (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  assigned_by UUID REFERENCES users(id),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, role_id)
);

CREATE TABLE role_permissions (
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash TEXT NOT NULL UNIQUE,
  token_family_id UUID NOT NULL,
  ip_address INET,
  user_agent TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_user_sessions_user_active ON user_sessions(user_id) WHERE revoked_at IS NULL;

CREATE TABLE password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE email_verification_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### B. Editorial Content
```sql
CREATE TYPE article_status AS ENUM (
  'DRAFT', 'SUBMITTED_FOR_REVIEW', 'UNDER_REVIEW',
  'CHANGES_REQUESTED', 'APPROVED', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED'
);
CREATE TYPE article_type AS ENUM (
  'NEWS', 'OPINION', 'EDITORIAL', 'INVESTIGATION', 'SPECIAL_REPORT', 'EXPLAINER'
);

CREATE TABLE categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(80) NOT NULL UNIQUE,
  slug VARCHAR(100) NOT NULL UNIQUE,
  description TEXT,
  parent_id UUID REFERENCES categories(id),
  display_order SMALLINT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE editorial_series (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(160) NOT NULL,
  slug VARCHAR(180) NOT NULL UNIQUE,
  description TEXT,
  cover_image_id UUID, -- FK added after media_assets
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE articles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(240) NOT NULL,
  slug VARCHAR(260) NOT NULL UNIQUE,
  excerpt TEXT NOT NULL,
  body TEXT NOT NULL,
  featured_image_id UUID, -- FK to media_assets(id)
  category_id UUID NOT NULL REFERENCES categories(id),
  series_id UUID REFERENCES editorial_series(id),
  status article_status NOT NULL DEFAULT 'DRAFT',
  article_type article_type NOT NULL DEFAULT 'NEWS',
  is_breaking BOOLEAN NOT NULL DEFAULT FALSE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  allow_comments BOOLEAN NOT NULL DEFAULT TRUE,
  seo_title VARCHAR(160),
  meta_description VARCHAR(320),
  canonical_url TEXT,
  reading_time_minutes SMALLINT NOT NULL DEFAULT 1,
  search_vector TSVECTOR,
  created_by UUID NOT NULL REFERENCES users(id),
  updated_by UUID REFERENCES users(id),
  published_at TIMESTAMPTZ,
  scheduled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_articles_public_feed ON articles(published_at DESC) WHERE status = 'PUBLISHED' AND deleted_at IS NULL;
CREATE INDEX idx_articles_category_pub ON articles(category_id, published_at DESC) WHERE status = 'PUBLISHED' AND deleted_at IS NULL;
CREATE INDEX idx_articles_scheduled ON articles(scheduled_at) WHERE status = 'SCHEDULED' AND deleted_at IS NULL;
CREATE INDEX idx_articles_search_gin ON articles USING GIN(search_vector);
CREATE INDEX idx_articles_title_trgm ON articles USING GIN(title gin_trgm_ops);

CREATE TABLE article_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  title VARCHAR(240) NOT NULL,
  excerpt TEXT NOT NULL,
  body TEXT NOT NULL,
  change_summary VARCHAR(255),
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (article_id, version_number)
);
```
**Version Preservation Rule:** Every manual save in CMS (`PATCH /admin/articles/:id`) or workflow submission (`POST /admin/articles/:id/submit`) writes an immutable snapshot into `article_versions` inside the same database transaction, incrementing `version_number`.

```sql
CREATE TABLE tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(80) NOT NULL UNIQUE,
  slug VARCHAR(100) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE article_tags (
  article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (article_id, tag_id)
);

CREATE TABLE topics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL UNIQUE,
  slug VARCHAR(120) NOT NULL UNIQUE,
  description TEXT,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE article_topics (
  article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  topic_id UUID NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  PRIMARY KEY (article_id, topic_id)
);

CREATE TABLE related_articles (
  article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  related_article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  display_order SMALLINT NOT NULL DEFAULT 0,
  PRIMARY KEY (article_id, related_article_id),
  CHECK (article_id <> related_article_id)
);
```

### C. Authors
```sql
CREATE TYPE author_type AS ENUM ('STAFF_JOURNALIST', 'EDITOR', 'COLUMNIST', 'GUEST_CONTRIBUTOR');
CREATE TYPE author_status AS ENUM ('ACTIVE', 'INACTIVE');

CREATE TABLE authors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES users(id),
  full_name VARCHAR(150) NOT NULL,
  slug VARCHAR(160) NOT NULL UNIQUE,
  professional_title VARCHAR(120) NOT NULL,
  author_type author_type NOT NULL DEFAULT 'STAFF_JOURNALIST',
  bio TEXT NOT NULL,
  avatar_media_id UUID, -- FK to media_assets(id)
  status author_status NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE author_social_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES authors(id) ON DELETE CASCADE,
  platform VARCHAR(40) NOT NULL, -- 'x', 'linkedin', 'email', 'website'
  url TEXT NOT NULL,
  UNIQUE (author_id, platform)
);

CREATE TABLE author_expertise (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES authors(id) ON DELETE CASCADE,
  area VARCHAR(80) NOT NULL,
  UNIQUE (author_id, area)
);

CREATE TABLE article_authors (
  article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES authors(id) ON DELETE RESTRICT,
  byline_order SMALLINT NOT NULL DEFAULT 1,
  PRIMARY KEY (article_id, author_id)
);
```

### D. Editorial Workflow & Transition Matrix
```sql
CREATE TYPE review_decision AS ENUM ('PENDING', 'APPROVED', 'CHANGES_REQUESTED', 'REJECTED');

CREATE TABLE editorial_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES users(id),
  assigned_by UUID NOT NULL REFERENCES users(id),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE editorial_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES users(id),
  version_id UUID REFERENCES article_versions(id),
  decision review_decision NOT NULL DEFAULT 'PENDING',
  summary_note TEXT,
  legal_clearance BOOLEAN NOT NULL DEFAULT FALSE,
  right_of_reply_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE editorial_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  author_user_id UUID NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  section_ref VARCHAR(80),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE article_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  from_status article_status,
  to_status article_status NOT NULL,
  changed_by UUID NOT NULL REFERENCES users(id),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

| Transition | Permitted Roles |
| :--- | :--- |
| `DRAFT -> SUBMITTED_FOR_REVIEW` | Journalist, Columnist, Senior Editor, Editor-in-Chief, Super Admin |
| `SUBMITTED_FOR_REVIEW -> UNDER_REVIEW` | Senior Editor, Managing Editor, Editor-in-Chief, Super Admin |
| `UNDER_REVIEW -> CHANGES_REQUESTED` | Senior Editor, Managing Editor, Editor-in-Chief, Super Admin |
| `CHANGES_REQUESTED -> SUBMITTED_FOR_REVIEW` | Journalist, Columnist, Senior Editor, Editor-in-Chief |
| `UNDER_REVIEW -> APPROVED` | Senior Editor, Managing Editor, Editor-in-Chief, Super Admin |
| `APPROVED -> SCHEDULED` / `PUBLISHED` | Managing Editor, Editor-in-Chief, Super Admin (or Senior Editor if `articles:publish` granted) |
| `PUBLISHED -> ARCHIVED` | Managing Editor, Editor-in-Chief, Super Admin |

### E. Media Management
```sql
CREATE TABLE media_folders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  parent_id UUID REFERENCES media_folders(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE media_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  folder_id UUID REFERENCES media_folders(id),
  file_name VARCHAR(255) NOT NULL,
  storage_key TEXT NOT NULL UNIQUE,
  mime_type VARCHAR(100) NOT NULL,
  file_size_bytes BIGINT NOT NULL,
  width INTEGER,
  height INTEGER,
  alt_text VARCHAR(255) NOT NULL DEFAULT '',
  caption TEXT,
  credit VARCHAR(180),
  variants JSONB NOT NULL DEFAULT '{}'::JSONB, -- {"thumb": "...", "medium": "...", "large": "...", "webp": "..."}
  uploaded_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE media_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id UUID NOT NULL REFERENCES media_assets(id) ON DELETE CASCADE,
  entity_type VARCHAR(40) NOT NULL, -- 'ARTICLE_FEATURED', 'ARTICLE_INLINE', 'AUTHOR_AVATAR', 'AD_CREATIVE'
  entity_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (media_id, entity_type, entity_id)
);
```

### F–J. Reader, Comments, Newsletter, Advertising & Audit/Analytics
- **F. Reader Management:** `reader_profiles` (`user_id` PK/FK, `display_name`, `avatar_url`, `location`, `bio`, `preferred_language`, `reading_font_size`), `saved_articles` (`user_id`, `article_id`, `created_at`), `reading_history` (`id`, `user_id`, `article_id`, `last_read_at`, `progress_percent`), `followed_topics` (`user_id`, `topic_id`), `followed_authors` (`user_id`, `author_id`), `notifications` (`id`, `user_id`, `type`, `title`, `body`, `target_url`, `read_at`, `created_at`), `notification_preferences` (`user_id` PK/FK, `breaking_news`, `comment_replies`, `followed_authors`, `newsletter_digest`).
- **G. Comments & Moderation:** `comments` (`id`, `article_id`, `user_id`, `parent_id` self-FK for threads, `body`, `status`: `PENDING|APPROVED|HIDDEN|REJECTED`, `created_at`, `deleted_at`), `comment_reactions` (`comment_id`, `user_id`, `reaction_type`, PK `(comment_id, user_id)`), `comment_reports` (`id`, `comment_id`, `reported_by`, `reason`, `details`, `status`, `created_at`), `moderation_actions` (`id`, `comment_id`, `moderator_id`, `action`: `APPROVE|HIDE|REJECT|WARN_USER|SUSPEND_USER`, `note`, `created_at`).
- **H. Newsletter:** `newsletter_subscribers` (`id`, `email` CITEXT UNIQUE, `user_id` nullable FK, `status`: `PENDING|VERIFIED|UNSUBSCRIBED`, `verify_token_hash`, `unsubscribe_token_hash`, `verified_at`, `unsubscribed_at`), `newsletter_preferences` (`subscriber_id`, `newsletter_id`, `is_subscribed`), `newsletters` (`id`, `slug`, `name`, `cadence`, `description`), `newsletter_campaigns` (`id`, `newsletter_id`, `subject`, `body_html`, `status`: `DRAFT|SCHEDULED|SENDING|SENT`, `scheduled_at`, `sent_at`, `created_by`), `newsletter_delivery_logs` (`id`, `campaign_id`, `subscriber_id`, `status`, `provider_message_id`, `sent_at`, `error_message`).
- **I. Advertising:** `advertisers` (`id`, `name`, `contact_email`, `status`), `ad_placements` (`id`, `code` UNIQUE e.g. `HOME_LEADERBOARD`, `name`, `dimensions`), `ad_campaigns` (`id`, `advertiser_id`, `name`, `start_at`, `end_at`, `status`: `DRAFT|ACTIVE|PAUSED|COMPLETED`), `advertisements` (`id`, `campaign_id`, `placement_id`, `creative_media_id`, `target_url`, `is_sponsored`, `status`), `ad_metrics` (`id`, `advertisement_id`, `metric_date` DATE, `impressions` BIGINT, `clicks` BIGINT, UNIQUE `(advertisement_id, metric_date)`).
- **J. Audit & Analytics (No PII in Analytics):** `audit_logs` (`id`, `actor_user_id`, `action`, `resource_type`, `resource_id`, `before_state` JSONB, `after_state` JSONB, `ip_hash` CHAR(64), `created_at`), `admin_activity_logs` (`id`, `user_id`, `action`, `summary`, `created_at`), `article_views` (`id`, `article_id`, `view_date` DATE, `session_hash` CHAR(64), `referrer_domain`, `country_code` CHAR(2), `view_count` INT — aggregated, no raw IP/email), `search_logs` (`id`, `query_normalized`, `result_count`, `searched_at`).

---

## 4. Data Dictionary (Key Business Rules)

- **Slug Uniqueness:** `articles.slug`, `categories.slug`, `topics.slug`, `tags.slug`, `authors.slug` are lowercase kebab-case (`^[a-z0-9]+(?:-[a-z0-9]+)*$`) enforced at validation + DB `UNIQUE` constraint.
- **Immutability:** `audit_logs`, `article_status_history`, and `article_versions` are append-only (`INSERT` only; application DB role has no `UPDATE`/`DELETE` privilege on `audit_logs`).
- **Privacy in Analytics:** `article_views` stores a daily salted SHA-256 `session_hash` instead of raw IP addresses or `user_id`, ensuring GDPR/NDPR compliance.
