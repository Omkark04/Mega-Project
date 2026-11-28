# 01 – Project Overview

## 1. Summary
WorkSync is a multi-tenant SaaS platform that unifies project management, task tracking (Kanban), team chat, notifications and analytics in one workspace per company. It replaces the common fragmented stack of chat apps, spreadsheets and email threads.

Positioning: *Trello (boards) + Jira (task depth, roles) + Slack (realtime chat)* for small and mid-size companies (10–500 employees).

## 2. Problem Statement
Teams run work across WhatsApp (communication), Excel (tracking) and email (documents). Consequences:
- No single source of truth for task status and deadlines.
- Context is lost between chat and work items.
- Managers lack live visibility into progress, risk and workload.
- Access control over documents and data is weak and unauditable.

## 3. Goals
1. One workspace per company with strict data isolation.
2. Role-based control over people, projects and tasks.
3. Real-time collaboration (chat, presence, notifications, live board updates).
4. Actionable analytics for admins and managers.
5. AI assistance to reduce planning and writing overhead.
6. Production-grade: deployed, secured, observable.

### Non-goals (MVP)
Billing, time tracking, Gantt charts, native mobile apps, third-party integrations (Slack/GitHub), voice/video calls, SSO/SAML.

## 4. Personas

| Persona | Description | Primary needs |
|---------|-------------|---------------|
| Super Admin | Platform operator (WorkSync staff) | Manage companies, suspend tenants, platform-wide metrics |
| Company Admin | Owner of a workspace | Invite/remove employees, departments, oversight analytics, workspace settings |
| Project Manager | Leads one or more projects | Create projects, plan and assign tasks, track risk |
| Employee | Developer, designer, etc. | See my tasks, update status, collaborate, meet deadlines |

Reference tenant: 1 admin, 3 PMs, 15 developers, 5 designers, several concurrent projects.

## 5. Core Workflow
1. Company Admin registers → verifies email → creates workspace.
2. Admin invites employees by email (role + department).
3. Admin creates departments.
4. Project Manager creates a project, adds members.
5. PM creates/assigns tasks (optionally AI-generated).
6. Employees move tasks across the Kanban board, comment, attach files.
7. Team communicates in direct, group and project chat rooms.
8. Users receive in-app/real-time/email notifications.
9. Admin and PMs monitor dashboards and AI project summaries.

## 6. Module Map

| Module | Description | Phase |
|--------|-------------|-------|
| M1 Auth & Authorization | Register, login, verification, reset, JWT, RBAC | MVP |
| M2 Company & Workspace | Workspace, logo, invites, departments, activity | MVP |
| M3 Projects | CRUD, members, dates, budget, status, progress | MVP |
| M4 Tasks | Kanban, subtasks, comments, attachments, history | MVP |
| M5 Realtime Chat | DM, group, project rooms, presence, typing, read receipts, files | Phase 2 |
| M6 Notifications | In-app, realtime, email | Phase 2 |
| M7 Dashboards & Analytics | Role-based dashboards, charts | Phase 2 |
| M8 AI Assistant | Task generator, project summary, task description | Phase 3 |
| M9 Platform Admin | Super-admin company management | Phase 2 |

## 7. Success Metrics
- Zero cross-tenant data leaks (verified by automated isolation tests).
- API p95 latency < 300 ms for standard reads; chat message delivery p95 < 500 ms.
- Kanban status change reflected for other viewers < 1 s.
- Task creation to assignment flow ≤ 3 clicks / under 30 s.
- 99.5% monthly uptime target.
- ≥ 80% backend unit/integration coverage on auth, RBAC, tenancy code.

## 8. Key Risks
| Risk | Mitigation |
|------|-----------|
| Tenant data leakage | Central tenant-scoped query layer + isolation tests |
| WebSocket scaling | Socket.IO Redis adapter when running >1 instance |
| Malicious uploads | Type/size allow-list, presigned URLs, private bucket |
| AI cost/abuse | Per-user rate limits, quotas, input length caps |
| Scope creep | Phase gating: core → realtime → AI |
