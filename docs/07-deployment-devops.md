# 07 – Deployment & DevOps

## 1. Environments
| Env | Client | API | DB | Storage |
|---|---|---|---|---|
| Local | Vite dev | Node (nodemon) | Docker Mongo (replica set) or Atlas dev | R2 dev bucket |
| Staging | Vercel preview/staging | Railway staging | Atlas (separate cluster/db) | `worksync-files-staging` |
| Production | Vercel prod | Railway prod | Atlas M10+ (replica set, backups) | `worksync-files-prod` |

## 2. Platform Setup
**Frontend – Vercel:** build `vite build`, output `dist`, SPA rewrite to `index.html`, security headers (CSP, X-Frame-Options, Referrer-Policy), env `VITE_*`. Custom domain `app.<domain>`.

**Backend – Railway:** Node service, start `node server.js`, health check `/health`, custom domain `api.<domain>`. Railway supports persistent WebSockets. Set `trust proxy`. Configure graceful shutdown (SIGTERM: stop accepting, close sockets, flush, close DB). Single instance at launch; for >1 add Redis (Railway plugin) with Socket.IO adapter and sticky sessions (or WebSocket-only transport).

**Database – MongoDB Atlas:** dedicated cluster (M10+ for production, PITR backups), IP access list (Railway egress/static IP or private networking), least-privilege DB user per environment, TLS, alerts (connections, slow queries, disk). Create indexes via migration scripts, not auto-index in production (`autoIndex: false`).

**Storage – Cloudflare R2:** private buckets per env, API token scoped to bucket (Object Read & Write), CORS rule limited to client origin (`PUT, GET, HEAD`; headers `Content-Type`), lifecycle rule to abort incomplete multipart uploads. Optional custom domain for public assets (logos).

**Email – Resend:** verify sending domain (SPF, DKIM, DMARC), `MAIL_FROM=no-reply@<domain>`, webhook for bounces/complaints (suppress list).

**AI – Gemini:** production API key restricted and with budget alerts; model pinned via env.

**DNS:** `app.<domain>` → Vercel, `api.<domain>` → Railway. Same registrable domain keeps refresh cookie first-party (`SameSite=Lax`, `Domain=.<domain>`).

## 3. CI/CD (GitHub Actions)
```
on: pull_request, push(main)
jobs:
  lint-test-server : npm ci → eslint → vitest (mongodb-memory-server) → coverage gate
  lint-test-client : npm ci → eslint → vitest/RTL → vite build
  security         : npm audit --omit=dev, CodeQL, secret scan
  e2e (staging)    : Playwright against preview deploy
  deploy           : main → Railway (auto) + Vercel (auto); tag → production promotion
```
- Branching: trunk-based with short-lived feature branches; PRs require 1 review + green checks; conventional commits.
- Database migrations (`migrate-mongo`) run as a release step before the new API version starts; migrations are backward-compatible (expand/contract).
- Rollback: Railway/Vercel instant redeploy of previous build; forward-fix migrations.

## 4. Observability
- Logs: pino JSON with `requestId`, user/company ids (no PII/tokens), shipped via Railway log drain (e.g. Better Stack/Datadog).
- Errors: Sentry for React and Node (release tagging, source maps).
- Uptime: external monitor on `/health` and a WebSocket probe.
- Metrics: request latency, error rate, active sockets, Mongo ops, AI latency/cost; alerts on error rate > 2%, p95 > 1 s, socket count drop.

## 5. Backup & DR
- Atlas continuous backup, PITR 7 days minimum; monthly restore drill.
- R2: optional object versioning/replication of critical buckets.
- RPO ≤ 15 min, RTO ≤ 4 h targets.
- Secrets inventory and rotation schedule (JWT secret, R2 keys, API keys: every 90 days). Support multiple JWT secrets (key id) for rotation.

## 6. Production Checklist
- [ ] All env vars set, validated at boot
- [ ] CORS allow-list = exact client origins
- [ ] HTTPS/HSTS enforced; cookies `Secure; HttpOnly`
- [ ] Rate limits and body limits active
- [ ] `autoIndex` off; indexes migrated
- [ ] Super admin seeded via secure script (no public route)
- [ ] R2 bucket private + CORS tested
- [ ] Resend domain verified; test invites/reset emails
- [ ] Sentry and uptime alerts working
- [ ] Tenant isolation tests green in CI
- [ ] Load test: 200 concurrent sockets + typical REST mix
- [ ] Privacy policy, terms, data export/deletion procedure

## 7. Local Development
`docker compose up` for MongoDB (single-node replica set for transactions) and Redis; `.env.example` for server and client; seed script creating a demo company (1 admin, 3 PMs, 15 developers, 5 designers, sample projects/tasks) and a super admin.
