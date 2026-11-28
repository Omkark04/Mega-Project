# WorkSync Documentation

Real-time project management and team collaboration SaaS (multi-tenant).

| # | Document | Purpose |
|---|----------|---------|
| 01 | [Project Overview](01-project-overview.md) | Vision, problem, personas, scope, success metrics |
| 02 | [Product Requirements (PRD)](02-product-requirements.md) | Functional requirements per module, RBAC matrix, user stories, acceptance criteria |
| 03 | [Technical Requirements (TRD)](03-technical-requirements.md) | Architecture, stack, security, tenancy, file storage, realtime, AI, NFRs |
| 04 | [Database Schema](04-database-schema.md) | All MongoDB collections, fields, indexes, relationships |
| 05 | [API Specification](05-api-specification.md) | REST endpoints, auth, permissions, conventions |
| 06 | [Realtime Events](06-realtime-events.md) | Socket.IO namespaces, rooms, events, payloads |
| 07 | [Deployment & DevOps](07-deployment-devops.md) | Environments, CI/CD, env vars, monitoring, backups |
| 08 | [Delivery Plan](08-delivery-plan.md) | Phases, milestones, testing strategy, risks, open questions |

## Confirmed Decisions

| Area | Decision |
|------|----------|
| Frontend | React (Vite), React Router, Tailwind CSS, Recharts, `@hello-pangea/dnd` |
| Backend | Node.js (LTS) + Express |
| Database | MongoDB (Atlas) + Mongoose |
| Realtime | Socket.IO |
| File storage | Cloudflare R2 (S3-compatible, presigned URLs) |
| Email | Resend |
| AI | Google Gemini API |
| Hosting | Vercel (client), Railway (server), MongoDB Atlas, Cloudflare R2 |
| Tenancy | Shared database, `companyId` on every tenant-owned document |

## Assumptions (change if wrong)
- JavaScript (not TypeScript) on client and server, per the original brief.
- Roles: `super_admin` (platform operator), `company_admin`, `project_manager`, `employee`.
- Google OAuth is a post-MVP item.
- Billing/subscriptions are out of MVP scope but the data model leaves room for plans.
