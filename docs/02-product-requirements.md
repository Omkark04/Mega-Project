# 02 – Product Requirements Document (PRD)

Priority: **P0** = MVP must-have, **P1** = Phase 2, **P2** = Phase 3/optional.

## 1. Roles & Permission Matrix

Roles: `super_admin` (SA), `company_admin` (CA), `project_manager` (PM), `employee` (EMP).
All non-SA permissions are limited to the user's own company (tenant).

| Capability | SA | CA | PM | EMP |
|---|---|---|---|---|
| Manage companies (list, suspend, delete) | ✔ | ✘ | ✘ | ✘ |
| Manage workspace settings / logo | ✔ | ✔ | ✘ | ✘ |
| Manage employees (invite, change role, deactivate, remove) | ✔ | ✔ | ✘ | ✘ |
| Manage departments | ✔ | ✔ | ✘ | ✘ |
| Create projects | ✘ | ✔ | ✔ | ✘ |
| Edit / delete project | ✘ | ✔ | ✔ (own/managed) | ✘ |
| Assign project manager | ✘ | ✔ | ✘ | ✘ |
| Add/remove project members | ✘ | ✔ | ✔ (own) | ✘ |
| Create & assign tasks | ✘ | ✔ | ✔ (own projects) | ✘ |
| Update tasks (status, comment, attach, subtasks) | ✘ | ✔ | ✔ | ✔ (assigned or project member*) |
| Delete tasks | ✘ | ✔ | ✔ | ✘ |
| View analytics | ✔ (platform) | ✔ (company) | ✔ (own projects) | Limited (personal) |
| Team chat | ✔ | ✔ | ✔ | ✔ |
| Use AI features | ✘ | ✔ | ✔ | ✔ (description generator only) |

\* Default: employees may update status/comments on tasks within projects they belong to; field edits (priority, assignee, deadline) are PM/CA only. Configurable setting in a later release.

Notes:
- Super Admin is a platform-level role with no `companyId`; it does not read tenant project/task content by default (privacy). Support access, if needed, must be explicit and audited.
- Enforcement is **server-side** on every endpoint and socket event; UI hiding is cosmetic only.

## 2. Functional Requirements

### M1 – Authentication & Authorization
| ID | Requirement | Pri |
|---|---|---|
| AUTH-1 | Register company admin (name, email, password, company name) creating company + workspace | P0 |
| AUTH-2 | Email verification via tokenized link; unverified users cannot log in to protected areas | P0 |
| AUTH-3 | Login with email/password; returns short-lived access token + rotating refresh token (httpOnly cookie) | P0 |
| AUTH-4 | Logout revokes refresh token | P0 |
| AUTH-5 | Forgot/reset password with single-use, expiring token (30 min) | P0 |
| AUTH-6 | Invited employees accept invite and set password (no open self-signup into a company) | P0 |
| AUTH-7 | Password policy: ≥ 8 chars, mixed complexity; bcrypt hashing | P0 |
| AUTH-8 | Account lockout / throttling after repeated failed logins | P0 |
| AUTH-9 | RBAC and tenant-check middleware on all protected routes | P0 |
| AUTH-10 | Protected frontend routes by auth state and role | P0 |
| AUTH-11 | Google OAuth login | P2 |
| AUTH-12 | Session list / revoke all sessions | P1 |

### M2 – Company & Workspace
| ID | Requirement | Pri |
|---|---|---|
| WS-1 | Workspace created at registration with unique slug | P0 |
| WS-2 | Update company info (name, industry, size, timezone, website) | P0 |
| WS-3 | Upload/replace company logo (image, ≤ 2 MB) to R2 | P0 |
| WS-4 | Invite employees by email with role, department; resend/revoke; 7-day expiry | P0 |
| WS-5 | Change employee role, department; deactivate/reactivate; remove | P0 |
| WS-6 | Departments CRUD (name, head, description); assign employees | P0 |
| WS-7 | Workspace activity feed (who did what, filterable, paginated) | P1 |
| WS-8 | Removing an employee reassigns/unassigns their open tasks (admin chooses) | P0 |

### M3 – Project Management
| ID | Requirement | Pri |
|---|---|---|
| PRJ-1 | Create/edit/archive/delete project: name, description, key, start date, deadline, optional budget + currency | P0 |
| PRJ-2 | Status: `planning`, `active`, `on_hold`, `completed`, `archived` | P0 |
| PRJ-3 | Assign project manager (CA) and add members with project-specific title | P0 |
| PRJ-4 | Progress auto-calculated = completed tasks / total tasks (subtasks weighted optionally) | P0 |
| PRJ-5 | Validation: deadline ≥ start date; PM must hold PM or CA role | P0 |
| PRJ-6 | Project list with filters (status, manager, department, search) and pagination | P0 |
| PRJ-7 | Project detail page: overview, board, members, files, chat, activity | P0 |
| PRJ-8 | Deadline change notifies all members | P1 |

### M4 – Task Management
| ID | Requirement | Pri |
|---|---|---|
| TSK-1 | Create task: title, description (rich text/markdown), assignee(s), priority (`low/medium/high/urgent`), due date, labels, estimate | P0 |
| TSK-2 | Kanban columns: To Do, In Progress, In Review, Completed; drag & drop persists order and status | P0 |
| TSK-3 | Optimistic UI with rollback on server rejection; live sync to other viewers | P0/P1 |
| TSK-4 | Subtasks with checkbox completion; parent shows completion ratio | P0 |
| TSK-5 | Comments with `@mentions` (triggers notification), edit/delete own | P0 |
| TSK-6 | Attachments (upload to R2, list, download via signed URL, delete) | P0 |
| TSK-7 | Immutable activity history per task (status, assignee, priority, due-date changes) | P0 |
| TSK-8 | Filters: assignee, priority, label, due date, overdue; search | P0 |
| TSK-9 | Overdue computed when `dueDate < now` and status ≠ completed | P0 |
| TSK-10 | "My Tasks" view across projects | P0 |

### M5 – Realtime Communication
| ID | Requirement | Pri |
|---|---|---|
| CHT-1 | Direct (1:1) chat between users of the same company | P1 |
| CHT-2 | Group chat (named, members managed by creator/admin) | P1 |
| CHT-3 | Project room auto-created; membership synced with project members | P1 |
| CHT-4 | Online/offline presence and last seen | P1 |
| CHT-5 | Typing indicator | P1 |
| CHT-6 | Delivered/read receipts, unread counts | P1 |
| CHT-7 | File sharing in chat (same upload pipeline as attachments) | P1 |
| CHT-8 | Message history with cursor pagination; edit/delete own messages | P1 |
| CHT-9 | Message search | P2 |

### M6 – Notifications
| ID | Requirement | Pri |
|---|---|---|
| NTF-1 | In-app notification center with unread badge, mark read/all read | P1 |
| NTF-2 | Realtime push through Socket.IO | P1 |
| NTF-3 | Triggers: task assigned, status changed on my task, mention, comment on my task, deadline approaching (24 h), task overdue, added to project, project deadline changed, invite accepted, new chat message when offline | P1 |
| NTF-4 | Email (Resend) for assignments, mentions, deadline reminders, invites | P1 |
| NTF-5 | User notification preferences per channel/type | P2 |

### M7 – Dashboards & Analytics
**Company Admin dashboard** – KPIs: total employees, active projects, completed projects, pending tasks, overdue tasks. Charts (Recharts): projects by status, tasks by priority, employee productivity (tasks completed per user), monthly project completion, department performance.
**Project Manager dashboard** – same KPIs scoped to managed projects, workload per member, upcoming deadlines.
**Employee dashboard** – my assigned, completed, pending, overdue tasks, upcoming deadlines, recent notifications.
**Super Admin dashboard** – companies count, active users, growth, storage used.

| ID | Requirement | Pri |
|---|---|---|
| DSH-1 | Role-specific dashboards as above, computed server-side via aggregation | P1 |
| DSH-2 | Date-range filter; CSV export of reports | P2 |
| DSH-3 | Cached aggregates (≤ 60 s staleness) | P1 |

### M8 – AI Assistant (Gemini)
| ID | Requirement | Pri |
|---|---|---|
| AI-1 | **Task Generator**: prompt → structured list of tasks (title, description, priority, estimate); user reviews/edits before bulk-creating | P2 |
| AI-2 | **Project Summary**: progress, completed/pending/overdue counts, risks, recommendations, derived from real project data | P2 |
| AI-3 | **Task Description Generator**: title → description, requirements, acceptance criteria, complexity | P2 |
| AI-4 | AI output is never auto-saved; always user-confirmed | P2 |
| AI-5 | Per-user/company rate limits and usage logging | P2 |

### M9 – Platform Administration (Super Admin)
List/search companies, view usage, suspend/reactivate, delete (soft delete with retention), platform metrics. **P1**

## 3. User Stories (representative)
- As a **Company Admin**, I invite a developer by email and assign them to Engineering, so they can join the workspace securely.
- As a **PM**, I generate tasks from a short brief, edit them and create them in bulk, so planning takes minutes.
- As an **Employee**, I drag a task to "In Review" and my PM is notified immediately.
- As an **Employee**, I get notified when mentioned and jump directly to the comment.
- As an **Admin**, I see which departments have overdue work and which projects are at risk.
- As a **Super Admin**, I suspend a company and all its users lose access.

## 4. Acceptance Criteria (key examples)
1. A user from Company A requesting a Company B resource ID receives `404` (not `403`, to avoid existence leaks).
2. Employee calling `POST /projects` receives `403`.
3. Dragging a task to a new column persists after refresh and appears on a second client within 1 s.
4. An expired/used reset token is rejected; a successful reset revokes all refresh tokens.
5. Uploading a disallowed file type or oversize file is rejected before reaching storage.
6. Removed/deactivated users cannot connect to sockets and receive no further events.
7. `@mention` of a user not in the project creates no notification and is shown as plain text.

## 5. UX Requirements
- Responsive (desktop first, usable at ≥ 360 px).
- Light/dark theme; WCAG 2.1 AA contrast and keyboard-operable board.
- Skeleton loaders, empty states, error toasts, optimistic updates.
- Global search (projects, tasks, people) – P2.
- Key screens: Login/Register, Verify, Accept Invite, Dashboard, Projects list, Project detail (Board/List/Members/Files/Activity), Task drawer, Team & Departments, Messages, Notifications, Settings (profile, workspace), Platform Admin.

## 6. Non-Functional Summary
See [TRD](03-technical-requirements.md) §9. Highlights: tenant isolation, OWASP ASVS L2 alignment, p95 < 300 ms, 99.5% uptime, audit trail, GDPR-style data export/deletion.
