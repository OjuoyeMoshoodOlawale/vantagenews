# VANTAGE NEWS — Backend Architecture & System Specification
## Part 3: REST API v1 Specification & Developer Experience

**Base URL:** `https://vantagenews.cda.com.ng/api/v1`  
**OpenAPI / Swagger:** Auto-generated from Zod DTOs via `@nestjs/swagger` + `nestjs-zod` at `/api/docs` (disabled in Production or gated behind VPN/Staff auth).

---

## 1. API Conventions & Standard Envelopes

### Standard Success Envelope
```json
{
  "success": true,
  "data": { },
  "meta": {
    "requestId": "req_01JFK8Z9W2",
    "timestamp": "2026-12-21T23:15:00.000Z",
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 184,
      "totalPages": 10
    }
  }
}
```

### Standard Error Envelope
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": [
      { "field": "title", "issue": "Headline must be between 10 and 240 characters." }
    ]
  },
  "meta": {
    "requestId": "req_01JFK8Z9W2",
    "timestamp": "2026-12-21T23:15:00.000Z"
  }
}
```

### Standard HTTP Status Codes
`200 OK`, `201 Created`, `204 No Content`, `400 Bad Request` (validation), `401 Unauthorized` (missing/invalid JWT), `403 Forbidden` (missing RBAC permission or unverified email), `404 Not Found`, `409 Conflict` (duplicate slug/email or invalid workflow state transition), `422 Unprocessable Entity`, `429 Too Many Requests`, `500 Internal Server Error`.

---

## 2. Authentication (`/api/v1/auth`)

| Method & Path | Auth / Permission | Request Body / Query | Response (`2xx`) & Validation / Errors |
| :--- | :--- | :--- | :--- |
| `POST /auth/register` | Public | `{ fullName, email, password, acceptTerms: true }` | `201`: `{ userId, email, status: "PENDING_VERIFICATION" }`. Val: strong password >=10 chars; `409` if email exists. |
| `POST /auth/login` | Public (Rate-limited: 5/min/IP) | `{ email, password, rememberMe?: boolean, portal: "reader" \| "cms" }` | `200`: `{ accessToken, user }` + `HttpOnly` refresh cookie. `401` invalid credentials; `423` account locked after 5 failures; `403` if `portal=cms` and `accountType=READER`. |
| `POST /auth/logout` | Authenticated | Cookie `vn_refresh` | `204`: Revokes `user_sessions` row & clears cookie. |
| `POST /auth/refresh` | Refresh Cookie | Cookie `vn_refresh` | `200`: `{ accessToken }` + rotated `vn_refresh` cookie. `401` + revokes entire `token_family_id` on token reuse! |
| `POST /auth/verify-email` | Public | `{ token }` | `200`: `{ verified: true }`. `400` expired or already-used token. |
| `POST /auth/forgot-password` | Public (Rate-limited: 3/15m) | `{ email }` | `200`: Always returns generic `{ message: "If the email exists, reset instructions were sent." }` (prevents enumeration). |
| `POST /auth/reset-password` | Public | `{ token, newPassword }` | `200`: `{ reset: true }`. Revokes all active `user_sessions` for user. `400` invalid/expired token. |

---

## 3. Public Articles (`/api/v1/articles`)

| Method & Path | Auth / Permission | Query / Params | Response & Rules |
| :--- | :--- | :--- | :--- |
| `GET /articles` | Public (Cached) | `?page=1&limit=20&category=politics&type=INVESTIGATION&tag=&sort=latest` | `200`: Paginated array of published article cards (`id, title, slug, excerpt, articleType, category, authors, featuredImage, publishedAt, readingTimeMinutes`). |
| `GET /articles/featured` | Public (Cached 60s) | `?limit=5` | `200`: `{ breakingTicker, leadStory, secondaryFeatured[] }`. |
| `GET /articles/latest` | Public (Cached 60s) | `?limit=12&excludeId=` | `200`: Chronological published stories (`published_at DESC`). |
| `GET /articles/most-read` | Public (Cached 5m) | `?window=24h\|7d&limit=8` | `200`: Ranked by aggregated `article_views` within window. |
| `GET /articles/:slug` | Public (Cached 2m) | `:slug` (kebab-case) | `200`: Full article (`body`, `authors` with bios, `category`, `tags`, `topics`, `series`, `seo`, `allowComments`). `404` if not `PUBLISHED`. |
| `GET /articles/:id/related` | Public (Cached 5m) | `:id` (UUID) | `200`: Up to 4 curated `related_articles` falling back to same category/topic. |

---

## 4. Categories, Topics, Authors & Search

| Method & Path | Auth / Permission | Query / Params | Response & Rules |
| :--- | :--- | :--- | :--- |
| `GET /categories` | Public (Cached 10m) | — | `200`: Active categories ordered by `display_order` with article counts. |
| `GET /categories/:slug` | Public (Cached 2m) | `?page=1&limit=20` | `200`: `{ category, featuredStory, articles[] }`. `404` if inactive/missing. |
| `GET /topics` | Public (Cached 10m) | `?featured=true` | `200`: Topic hubs with descriptions and story counts. |
| `GET /topics/:slug` | Public (Cached 2m) | `?page=1&limit=20` | `200`: `{ topic, articles[] }`. |
| `GET /authors` | Public (Cached 10m) | `?type=STAFF_JOURNALIST\|COLUMNIST&page=1` | `200`: Active authors with title, avatar, expertise, published count. |
| `GET /authors/:slug` | Public (Cached 5m) | `:slug` | `200`: Full author bio, `author_social_links`, `author_expertise`, `totalArticles`. |
| `GET /authors/:slug/articles` | Public (Cached 2m) | `?page=1&limit=20` | `200`: Paginated published articles by this author. |
| `GET /search` | Public (Cached 60s) | `?q=&category=&author=&type=&from=&to=&sort=relevance\|latest&page=1` | `200`: `{ items[], facets: { categories, types }, total }`. Val: `q` 2–120 chars. Logs normalized query asynchronously to `search_logs`. |
| `GET /search/suggestions` | Public (Cached 5m) | `?q=` (min 2 chars) | `200`: `{ headlines[], topics[], authors[] }` (max 8 items via `pg_trgm`). |

---

## 5. Reader Features (`/api/v1/reader`) & Comments

All `/reader/*` routes require `JwtAuthGuard` (verified `READER` or `STAFF` account).

| Method & Path | Permission | Request / Query | Response & Rules |
| :--- | :--- | :--- | :--- |
| `GET /reader/profile` | Authenticated | — | `200`: `{ id, email, fullName, profile, followedTopics[], followedAuthors[] }`. |
| `PATCH /reader/profile` | Authenticated | `{ fullName?, displayName?, location?, bio?, readingFontSize? }` | `200`: Updated profile. Val: `bio <= 300` chars. |
| `GET /reader/bookmarks` | Authenticated | `?page=1&limit=20` | `200`: Paginated `saved_articles` with article card summary. |
| `POST /reader/bookmarks/:articleId` | Authenticated | `:articleId` (UUID) | `201`: Idempotent save. `404` if article not `PUBLISHED`. |
| `DELETE /reader/bookmarks/:articleId` | Authenticated | `:articleId` (UUID) | `204`: Removes bookmark. |
| `GET /reader/history` | Authenticated | `?page=1&limit=20` | `200`: Chronological `reading_history` ordered by `last_read_at DESC`. |
| `GET /reader/notifications` | Authenticated | `?unreadOnly=true&page=1` | `200`: `{ unreadCount, items[] }`. |
| `GET /articles/:articleId/comments` | Public | `?page=1&limit=20&sort=newest\|top` | `200`: Threaded `APPROVED` comments (top-level + nested `replies[]` + reaction counts). |
| `POST /articles/:articleId/comments` | Authenticated + Verified | `{ body }` (3–1500 chars) | `201`: Created comment (`APPROVED` or `PENDING` if pre-moderation enabled). `403` if `allow_comments=false` or user suspended. |
| `POST /comments/:id/replies` | Authenticated + Verified | `{ body }` | `201`: Nested reply (`parent_id = :id`). Enforces max depth = 2. |
| `POST /comments/:id/reactions` | Authenticated | `{ reactionType: "LIKE" \| "INSIGHTFUL" }` | `200`: Toggles reaction and returns updated counts. |
| `POST /comments/:id/report` | Authenticated | `{ reason, details? }` | `201`: Inserts `comment_reports` (1 report per user per comment). |

---

## 6. CMS Editorial, Media & Administration (`/api/v1/admin/*`)

All `/admin/*` routes require `CmsOnlyGuard` (`account_type = 'STAFF'`) **and** `PermissionsGuard`.

| Method & Path | Required Permission | Request / Query | Response & Rules |
| :--- | :--- | :--- | :--- |
| `GET /admin/articles` | `articles:read` | `?status=&categoryId=&authorId=&q=&page=1` | `200`: Paginated CMS article table rows. |
| `POST /admin/articles` | `articles:create` | `{ title, slug?, excerpt, body, categoryId, articleType, authorIds[], ... }` | `201`: Creates `DRAFT` + version `1` + `article_status_history` in `$transaction`. |
| `GET /admin/articles/:id` | `articles:read` | `:id` | `200`: Full article + `versions[]` + `reviews[]` + `editorialComments[]`. |
| `PATCH /admin/articles/:id` | `articles:update` | Partial article fields + `changeSummary?` | `200`: Updates article + appends new `article_versions` snapshot. `403` if journalist edits another's `PUBLISHED` story without `articles:update_any`. |
| `DELETE /admin/articles/:id` | `articles:delete` | `:id` | `204`: Sets `deleted_at = NOW()` + writes `audit_logs`. |
| `POST /admin/articles/:id/submit` | `articles:submit` | `{ note? }` | `200`: Transitions `DRAFT/CHANGES_REQUESTED -> SUBMITTED_FOR_REVIEW`. |
| `POST /admin/articles/:id/approve` | `articles:approve` | `{ summaryNote?, legalClearance: true, rightOfReplyVerified: true }` | `200`: Transitions `UNDER_REVIEW -> APPROVED`. `409` if invalid state. |
| `POST /admin/articles/:id/request-changes` | `articles:approve` | `{ summaryNote }` (required) | `200`: Transitions `UNDER_REVIEW -> CHANGES_REQUESTED` + notifies author. |
| `POST /admin/articles/:id/schedule` | `articles:publish` | `{ scheduledAt }` (ISO8601 future) | `200`: Sets `SCHEDULED` + enqueues delayed BullMQ publish job. |
| `POST /admin/articles/:id/publish` | `articles:publish` | `{ notifySubscribers?: boolean }` | `200`: Sets `PUBLISHED`, `published_at = NOW()`, invalidates Redis/CDN caches, triggers sitemap ping. |
| `GET /admin/media` | `media:read` | `?folderId=&mimeType=&q=&page=1` | `200`: Paginated `media_assets` with variant URLs. |
| `POST /admin/media` | `media:upload` | `multipart/form-data` (`file`, `altText`, `caption`, `credit`, `folderId`) | `201`: Validates magic bytes, uploads original to S3, dispatches Sharp job, returns `media_assets` record. |
| `GET /admin/media/:id` | `media:read` | `:id` | `200`: Asset metadata + `usage[]`. |
| `PATCH /admin/media/:id` | `media:update` | `{ altText?, caption?, credit?, folderId? }` | `200`: Updated metadata. |
| `DELETE /admin/media/:id` | `media:delete` | `:id` | `204` or `409` if referenced in active `media_usage`. |
| `GET /admin/users` | `users:read` | `?accountType=&status=&role=&page=1` | `200`: Paginated staff/reader accounts. |
| `POST /admin/users` | `users:manage` | `{ fullName, email, accountType: "STAFF", roleIds[] }` | `201`: Creates staff account & sends invite/reset link. |
| `PATCH /admin/users/:id` | `users:manage` | `{ status?, roleIds[]? }` | `200`: Updates user status/roles + writes `audit_logs` diff. |
| `GET /admin/roles` | `roles:read` | — | `200`: All roles with assigned permission codes. |
| `GET /admin/permissions` | `roles:read` | — | `200`: Full permission catalog grouped by module. |
| `GET /admin/audit-logs` | `audit:read` | `?actorId=&resourceType=&from=&to=&page=1` | `200`: Immutable chronological audit trail. |

---

## 7. Newsletter (`/api/v1/newsletter`)

| Method & Path | Auth | Request / Query | Response & Rules |
| :--- | :--- | :--- | :--- |
| `POST /newsletter/subscribe` | Public (Rate-limited) | `{ email, newsletterSlugs[] }` | `202`: Creates `PENDING` subscriber + sends double opt-in verification email. |
| `POST /newsletter/verify` | Public | `{ token }` | `200`: Sets subscriber `VERIFIED`, activates `newsletter_preferences`. |
| `GET /newsletter/preferences` | Auth OR Signed Token | `?token=` (for email links) | `200`: Current subscriptions & cadences. |
| `PATCH /newsletter/preferences` | Auth OR Signed Token | `{ token?, subscriptions: [{ newsletterId, isSubscribed }] }` | `200`: Updated preferences. |
| `POST /newsletter/unsubscribe` | Public (Signed Token) | `{ token, reason? }` | `200`: Immediately sets `UNSUBSCRIBED` across all lists (RFC 8058 one-click compliant). |
