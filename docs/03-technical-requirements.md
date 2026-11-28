# 03 – Technical Requirements Document (TRD)

## 1. Architecture

```mermaid
flowchart LR
  U[Browser] -->|HTTPS| FE[React SPA - Vercel]
  FE -->|REST /api/v1| API[Express API - Railway]
  FE -->|WSS| IO[Socket.IO - same Node service]
  API --> DB[(MongoDB Atlas)]
  IO --> DB
  API -->|S3 API| R2[(Cloudflare R2)]
  FE -->|PUT presigned URL| R2
  API --> GEM[Gemini API]
  API --> RES[Resend Email]
  IO <-->|adapter, when scaled| RD[(Redis)]
  API --> RD
```

Style: client–server, modular monolith backend (feature modules with clear boundaries), stateless API behind a load balancer, Socket.IO co-hosted. Redis is optional at MVP (single instance) and required once horizontally scaled (Socket.IO adapter, rate limiting, caching, job queue).

## 2. Technology Stack

| Layer | Choice | Notes |
|---|---|---|
| Frontend | React 18+, Vite, React Router v6, Tailwind CSS | |
| State/data | TanStack Query (server state), Context/Zustand (auth, UI) | |
| Forms/validation | React Hook Form + Zod | |
| Kanban | `@hello-pangea/dnd` | maintained fork of react-beautiful-dnd |
| Charts | Recharts | |
| Realtime client | `socket.io-client` | |
| Backend | Node.js LTS (≥ 20), Express 4/5 | |
| ODM | Mongoose | |
| Validation | Zod (or Joi) request schemas | shared rules with client where possible |
| Auth | JWT (jsonwebtoken), bcrypt (cost 12) | |
| Realtime server | Socket.IO | |
| File storage | Cloudflare R2 via `@aws-sdk/client-s3` + `s3-request-presigner` | S3-compatible |
| Email | Resend SDK + React-Email/HTML templates | |
| AI | `@google/genai` (Gemini) | model configurable via env |
| Background jobs | BullMQ + Redis (Phase 2) or `node-cron` interim | deadline reminders, email retries |
| Security libs | helmet, cors, express-rate-limit, express-mongo-sanitize, hpp | |
| Logging | pino + pino-http | JSON logs |
| Testing | Vitest/Jest, Supertest, mongodb-memory-server, Playwright (E2E), React Testing Library | |
| Tooling | ESLint, Prettier, Husky, lint-staged, GitHub Actions | |

## 3. Repository Structure (monorepo)

```
worksync/
├── client/
│   └── src/
│       ├── components/{common,dashboard,projects,tasks,chat}/
│       ├── pages/ (Login, Register, VerifyEmail, AcceptInvite, Dashboard, Projects,
│       │          ProjectDetail, Tasks, Team, Messages, Notifications, Settings, Admin)
│       ├── context/  hooks/  services/ (api client, per-module)  routes/  layouts/  utils/
│       └── App.jsx
├── server/
│   ├── config/        (env validation, db, r2, mail, gemini)
│   ├── controllers/   models/   routes/   services/
│   ├── middleware/    (auth, rbac, tenant, validate, error, rateLimit, upload)
│   ├── sockets/       (auth, presence, chat, notifications, board)
│   ├── jobs/          (reminders, cleanup)
│   ├── utils/         validators/   tests/
│   └── server.js  app.js
├── docs/
└── .github/workflows/
```
`app.js` exports the Express app (testable); `server.js` creates the HTTP server, attaches Socket.IO and connects DB.

## 4. Multi-Tenancy & Authorization

**Model:** shared database, shared collections, tenant discriminator `companyId` on every tenant-owned document.

Rules:
1. `companyId` is **never** taken from request body/params; it is derived from the authenticated user (`req.user.companyId`).
2. All tenant queries go through a tenant-scoped helper (e.g. `scoped(Model, req).find(...)`) or Mongoose plugin that injects `{ companyId }`. Direct `Model.findById` on tenant data is lint-banned.
3. Cross-tenant lookups return `404`.
4. Referenced IDs in payloads (assignee, member, department, project) are verified to belong to the same company before saving.
5. Every tenant collection has a compound index starting with `companyId`.
6. Automated test suite creates two tenants and asserts isolation for every endpoint and socket event.
7. R2 object keys are prefixed `companies/{companyId}/…` and access is only via server-issued signed URLs after authorization.

**Middleware chain:** `requestId → helmet/cors → rateLimit → authenticate → loadUser/checkActive/checkTenantActive → authorize(roles|permissions) → resourceGuard (project membership etc.) → validate(schema) → controller`.

**RBAC:** centralized permission map (`role → permissions[]`), e.g. `project:create`, `task:assign`, `employee:manage`. Endpoints declare required permissions; resource-level guards add ownership/membership checks (PM only for managed projects, employee only for member projects).

## 5. Authentication Design

- **Access token:** JWT, 15 min, payload `{ sub, role, companyId, tokenVersion }`, sent as `Authorization: Bearer`; stored in memory on client.
- **Refresh token:** opaque random (256-bit), stored hashed in DB (`refreshTokens` embedded/collection), 7-day, rotated on each use with reuse detection (reuse ⇒ revoke family). Sent as `httpOnly; Secure; SameSite=None/Lax` cookie scoped to `/api/v1/auth`. (Vercel and Railway are different origins ⇒ use a shared custom domain, e.g. `app.example.com` / `api.example.com`, so `SameSite=Lax` works and CSRF risk is minimized.)
- **CSRF:** refresh endpoint requires custom header + SameSite cookie + Origin check.
- Email verification, reset and invite tokens: random 32-byte, stored as SHA-256 hash, single-use, with expiry.
- Password hashing: bcrypt cost 12. Breached-password check optional.
- Login throttling: per IP and per account (e.g. 5 attempts / 15 min → temporary lock).
- Password change/reset increments `tokenVersion` and revokes refresh tokens.
- Google OAuth (P2) via `passport-google-oauth20` or Google Identity Services; links by verified email.

## 6. File Storage – Cloudflare R2

- Private bucket (`worksync-files-<env>`), no public access. Optional separate public bucket/custom domain only for company logos and avatars (or serve via signed URLs).
- **Upload flow (direct-to-R2):**
  1. Client → `POST /files/presign` with `{ filename, mimeType, size, context: {type, id} }`.
  2. Server authorizes against the context (task/project/chat/company), validates allow-list & size, creates an `attachments` doc with `status: pending`, returns a presigned `PUT` URL (5 min) with key `companies/{companyId}/{context}/{uuid}-{sanitizedName}`.
  3. Client PUTs file directly to R2.
  4. Client → `POST /files/:id/confirm`; server `HEAD`s the object, verifies size/content-type, sets `status: ready`.
  5. Unconfirmed pending uploads are purged by a cleanup job after 1 h.
- **Download:** `GET /files/:id/download` authorizes then returns a presigned GET URL (≤ 5 min) with `Content-Disposition`.
- **Limits:** 25 MB per file (images/logo 2–5 MB); allow-list: images (png, jpg, webp), pdf, docx/xlsx/pptx, txt/csv, zip. Extension and MIME validated; magic-byte sniffing on confirm for images/pdf. Optional AV scan (ClamAV) as a later hardening step.
- **Per-company storage quota** tracked on `companies.storage.usedBytes`.
- R2 bucket CORS: allow `PUT/GET/HEAD` from the client origin only.
- Lifecycle: deleted attachments soft-deleted then removed by job; abort incomplete multipart uploads after 1 day.
- Client config via S3-compatible endpoint `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`, region `auto`.

## 7. Realtime (Socket.IO)

- Connection authenticated with the access token in `auth.token` handshake; verified on connect and re-verified on token refresh (client re-emits `auth:refresh`). Deactivated user ⇒ forced disconnect.
- Namespace: single default namespace `/` with room naming:
  - `company:{companyId}` – company-wide presence/broadcasts
  - `user:{userId}` – personal notifications
  - `project:{projectId}` – board updates
  - `conversation:{conversationId}` – chat
- Join authorization is checked server-side per room on every join.
- Presence: connections tracked per user in memory (Redis when scaled); user is "online" if ≥ 1 socket; `lastSeenAt` persisted on last disconnect.
- Delivery guarantee: messages persisted **before** emit; clients ack; on reconnect they fetch missed messages by cursor (`after=lastMessageId`).
- Scaling: `@socket.io/redis-adapter`, sticky sessions at Railway load balancer or WebSocket-only transport.
- Per-socket event rate limiting (e.g. 20 msgs / 10 s) and payload size cap (e.g. 64 KB).
Event catalogue: [06-realtime-events.md](06-realtime-events.md).

## 8. AI Integration (Gemini)

- Server-side only; API key never exposed to the client.
- `services/ai.service.js` wraps Gemini with: model from env (`GEMINI_MODEL`), timeouts (30 s), retries with backoff, structured output (JSON schema/`responseMimeType: application/json`) validated with Zod before returning.
- Prompts are templated and versioned; user input is delimited and length-capped (e.g. 2,000 chars) to reduce prompt injection; AI output treated as untrusted (sanitized, never executed, never auto-persisted).
- **Project Summary** feeds only computed aggregates + sanitized task titles for that project (no PII beyond names needed); numbers (progress, counts) are computed by backend, the LLM adds risks/recommendations only.
- Rate limits: e.g. 20 AI calls/user/hour, company daily quota; usage logged in `aiUsageLogs` (tokens, feature, latency).
- Graceful degradation: AI failure never blocks core flows; return `503` with friendly message.

## 9. Non-Functional Requirements

| Category | Requirement |
|---|---|
| Performance | API p95 < 300 ms (reads), < 500 ms (writes); dashboards < 1.5 s; chat delivery p95 < 500 ms |
| Scalability | Stateless API; horizontal scale; target 500 concurrent sockets per instance baseline |
| Availability | 99.5% monthly; graceful shutdown; health/readiness endpoints |
| Security | OWASP Top 10 and ASVS L2 alignment (see §10) |
| Privacy | Data export and account deletion; PII minimized in logs; retention policy |
| Reliability | Atlas daily backups + point-in-time recovery; R2 object versioning optional |
| Observability | Structured logs with request IDs, Sentry (client+server), uptime checks, metrics |
| Accessibility | WCAG 2.1 AA |
| Browser support | Latest 2 versions of Chrome, Edge, Firefox, Safari |
| Maintainability | ESLint/Prettier, PR reviews, conventional commits, ≥ 80% coverage on critical modules |
| i18n | English first; strings externalized for future localization; timestamps stored UTC |

## 10. Security Controls

- HTTPS only, HSTS; `helmet` with strict CSP on the client (Vercel headers).
- CORS allow-list of exact origins with credentials.
- Input validation on every route (Zod); reject unknown fields; `express-mongo-sanitize` to prevent NoSQL operator injection; `hpp`.
- Output encoding: React escapes by default; rich text/markdown sanitized (DOMPurify) – never `dangerouslySetInnerHTML` unsanitized.
- Rate limiting: global (e.g. 300/15 min/IP), auth routes strict, AI and upload routes stricter.
- Secrets in platform env vars only; `.env` git-ignored; rotation procedure documented.
- Dependency scanning (Dependabot, `npm audit` in CI); lockfiles committed.
- Audit log for security-relevant events (login, role change, removal, file download of sensitive types).
- Mass-assignment prevention: explicit DTO whitelists; `role`, `companyId` never writable via generic update.
- Enumeration resistance: generic messages on login/forgot-password.
- Request body limit 1 MB (files bypass API via presigned uploads).
- Soft-delete + `isActive` checks; suspended company ⇒ `403 COMPANY_SUSPENDED`.

## 11. API Conventions
- Base `/api/v1`; JSON; ISO-8601 UTC dates; IDs as strings.
- Success envelope: `{ "success": true, "data": …, "meta": { page, limit, total, nextCursor } }`.
- Error envelope: `{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "…", "details": [ … ], "requestId": "…" } }`.
- Pagination: offset (`page`,`limit ≤ 100`) for admin lists; cursor for chat/activity/notifications.
- Sorting `sort=-createdAt`; filtering via query params.
- Status codes: 200/201/204, 400, 401, 403, 404, 409, 413, 422, 429, 500, 503.
- Idempotency for invitation resend and file confirm.
- Versioned; OpenAPI 3 spec generated/maintained and served at `/api/docs` (non-prod or admin only).

## 12. Frontend Technical Notes
- Route guards: `<ProtectedRoute roles={[…]}>`; unauthorized ⇒ redirect/403 page.
- Axios instance with interceptor: attach access token; on 401 attempt single-flight refresh then retry.
- TanStack Query caches; socket events invalidate/patch relevant queries (e.g. `task:updated` patches board cache).
- Kanban: column order via fractional `position` (float/LexoRank-like) to avoid reindexing; optimistic move then `PATCH /tasks/:id/move`.
- Code-splitting per route; Recharts lazy-loaded; image lazy loading.
- Env: `VITE_API_URL`, `VITE_SOCKET_URL`.

## 13. Background Jobs
| Job | Schedule | Action |
|---|---|---|
| Deadline reminder | hourly | tasks due within 24 h → notification (+ email), deduped |
| Overdue sweep | hourly | notify assignee + PM once |
| Pending upload cleanup | every 30 min | delete unconfirmed uploads |
| Invitation expiry | daily | mark expired |
| Soft-deleted purge | daily | hard-delete after retention (30 days) |
| Analytics snapshots (optional) | daily | store daily company metrics for trends |

## 14. Environment Variables

**Server**
```
NODE_ENV, PORT, CLIENT_URL, API_URL, COOKIE_DOMAIN
MONGODB_URI
JWT_ACCESS_SECRET, JWT_ACCESS_EXPIRES=15m, REFRESH_TOKEN_EXPIRES_DAYS=7
R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_BASE_URL (optional)
RESEND_API_KEY, MAIL_FROM
GEMINI_API_KEY, GEMINI_MODEL
REDIS_URL (when scaled)
SENTRY_DSN
GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET (optional)
```
**Client:** `VITE_API_URL`, `VITE_SOCKET_URL`, `VITE_SENTRY_DSN`.
Server validates env at startup (fail fast).
