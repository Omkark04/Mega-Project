# 08 – Delivery Plan

Core product first; realtime and AI follow once the foundation is stable.

## 1. Phases (approx. 10–12 weeks, team of 3–4; compress with more people)

| Phase | Weeks | Scope | Exit criteria |
|---|---|---|---|
| 0 – Foundation | 1 | Repo/monorepo, CI, lint, env validation, design system & UX wireframes, Mongo models, error/logging middleware | CI green, skeleton deployed to staging |
| 1 – Identity & Tenancy | 2–3 | Auth (register, verify, login, refresh, reset), RBAC, tenant scoping layer, company, departments, invitations, employees, R2 logo upload | Isolation tests pass; invite → join flow works |
| 2 – Core Work Management | 4–6 | Projects, members, tasks, Kanban, subtasks, comments + mentions, attachments (R2), activity history | Full PM→employee workflow on staging |
| 3 – Realtime & Notifications | 7–8 | Socket.IO infra, chat (DM/group/project), presence, typing, receipts, live board, notification center, email via Resend, reminder jobs | Realtime acceptance criteria met |
| 4 – Analytics & Platform Admin | 9 | Role dashboards, Recharts, aggregates, super-admin console | Dashboards correct vs seeded data |
| 5 – AI Assistant | 10 | Task generator, task description, project summary, quotas | AI outputs validated, rate-limited |
| 6 – Hardening & Launch | 11–12 | Security review, load/E2E tests, a11y audit, backups/alerts, docs, production rollout | Production checklist complete |

Post-MVP backlog: Google OAuth, notification preferences, global search, CSV export, billing/plans, calendar view, integrations (GitHub, Slack), custom workflows/statuses, time tracking, mobile app.

## 2. Testing Strategy
| Level | Tooling | Focus |
|---|---|---|
| Unit | Vitest/Jest | services, permission map, validators, progress calculation |
| Integration | Supertest + mongodb-memory-server | every endpoint × role × tenant |
| Tenant isolation | dedicated suite | two companies; every route and socket event must deny cross access |
| Socket | socket.io-client in tests | auth, room authorization, ordering, reconnect |
| Component | React Testing Library | forms, guards, board interactions |
| E2E | Playwright | register→invite→project→task→drag→chat |
| Security | CodeQL, npm audit, OWASP ZAP baseline, manual RBAC review | |
| Performance | k6/Artillery | REST mix and 200–500 sockets |
| Accessibility | axe, keyboard walkthrough | |

Definition of Done: code reviewed, tests added, permissions + tenancy verified, docs/OpenAPI updated, no new lint/audit criticals, deployed to staging and demoed.

## 3. Risk Register
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Cross-tenant leak | Low | Critical | Scoped query layer, isolation tests, code review checklist |
| Realtime inconsistency | Med | Med | Persist-then-emit, cursor resync on reconnect |
| WebSocket scale limits | Med | Med | Redis adapter, load tests, sticky sessions |
| Upload abuse / malware | Med | High | Allow-list, size limits, quotas, optional AV scan |
| AI cost spikes / bad output | Med | Low | Quotas, rate limits, human confirmation |
| Email deliverability | Med | Med | Domain auth, bounce handling |
| Scope creep | High | Med | Phase gates, backlog triage |

## 4. Open Questions
1. **Self-hosted vs. SaaS billing:** will plans/subscriptions (Stripe) be needed at launch?
2. **Employee edit rights:** may employees edit any field of tasks they're assigned to, or only status/comments? (Default: status + subtasks + comments.)
3. **Multiple companies per user:** is one email allowed in several workspaces? (Default: no, one company per user.)
4. **Data residency / compliance** (GDPR, SOC 2) requirements?
5. **Team size & timeline** to finalize the phase schedule.
6. **Brand/design assets:** logo, colors, existing Figma?
7. **Retention policies** for chat and files.
8. **Email domain** available for Resend verification?
9. **Custom task statuses** per project in future, or fixed four columns?
10. **Google OAuth** needed in v1?
