# 05 – API Specification

Base URL: `/api/v1` · JSON · Auth: `Authorization: Bearer <accessToken>` unless "Public".
Roles: SA = super_admin, CA = company_admin, PM = project_manager, EMP = employee. Conventions (envelopes, pagination, errors) in [TRD §11](03-technical-requirements.md).
"Scope" notes resource-level checks beyond role.

## 1. Auth
| Method | Path | Access | Description |
|---|---|---|---|
| POST | /auth/register | Public | Create company + admin (name, email, password, companyName); sends verification email |
| POST | /auth/verify-email | Public | `{token}` |
| POST | /auth/resend-verification | Public | Rate-limited, generic response |
| POST | /auth/login | Public | Returns `accessToken` + sets refresh cookie |
| POST | /auth/refresh | Cookie | Rotate refresh, return new access token |
| POST | /auth/logout | Auth | Revoke current refresh token |
| POST | /auth/logout-all | Auth | Revoke all sessions |
| POST | /auth/forgot-password | Public | Generic response |
| POST | /auth/reset-password | Public | `{token, password}` |
| POST | /auth/change-password | Auth | `{currentPassword, newPassword}` |
| POST | /auth/accept-invite | Public | `{token, name, password}` |
| GET | /auth/invite/:token | Public | Validate invite, return company/email |
| GET | /auth/me | Auth | Current user + permissions |
| PATCH | /auth/me | Auth | Update own profile |
| GET | /auth/google, /auth/google/callback | Public | P2 |

## 2. Platform (Super Admin)
| Method | Path | Description |
|---|---|---|
| GET | /admin/companies | List/search/paginate |
| GET | /admin/companies/:id | Details + usage |
| PATCH | /admin/companies/:id/status | `{status: active|suspended}` |
| DELETE | /admin/companies/:id | Soft delete |
| GET | /admin/stats | Platform metrics |

## 3. Company & Workspace
| Method | Path | Access | Description |
|---|---|---|---|
| GET | /company | All | Own company |
| PATCH | /company | CA | Update info/settings |
| POST | /company/logo/presign, /company/logo/confirm | CA | Logo upload |
| GET | /company/activity | CA | Workspace activity feed (cursor) |
| GET | /departments | All | List |
| POST | /departments | CA | Create |
| PATCH | /departments/:id | CA | Update |
| DELETE | /departments/:id | CA | Only if no employees or reassign target given |
| GET | /employees | CA, PM | List with filters (`role`, `departmentId`, `isActive`, `q`); EMP gets limited directory fields |
| GET | /employees/:id | All | Profile |
| PATCH | /employees/:id | CA | Role, department, title, isActive |
| DELETE | /employees/:id | CA | Remove (`?reassignTo=userId`) |
| GET | /invitations | CA | List |
| POST | /invitations | CA | `{email, role, departmentId, jobTitle}` |
| POST | /invitations/:id/resend | CA | |
| DELETE | /invitations/:id | CA | Revoke |

## 4. Projects
| Method | Path | Access | Scope |
|---|---|---|---|
| GET | /projects | All | CA: all; PM: managed + member; EMP: member of |
| POST | /projects | CA, PM | |
| GET | /projects/:id | Members, CA | |
| PATCH | /projects/:id | CA, PM | PM only if manager |
| PATCH | /projects/:id/manager | CA | Assign manager |
| PATCH | /projects/:id/status | CA, PM | |
| DELETE | /projects/:id | CA, PM(manager) | Soft delete |
| GET | /projects/:id/members | Members | |
| POST | /projects/:id/members | CA, PM(manager) | `{userId, projectRole}` |
| DELETE | /projects/:id/members/:userId | CA, PM(manager) | |
| GET | /projects/:id/activity | Members | |
| GET | /projects/:id/summary-stats | Members | Counts and progress |

## 5. Tasks
| Method | Path | Access | Description |
|---|---|---|---|
| GET | /projects/:projectId/tasks | Members | Filters: `status, assignee, priority, label, overdue, q` |
| POST | /projects/:projectId/tasks | CA, PM | |
| POST | /projects/:projectId/tasks/bulk | CA, PM | Bulk create (AI flow) |
| GET | /tasks/mine | All | My tasks across projects |
| GET | /tasks/:id | Members | |
| PATCH | /tasks/:id | CA, PM; EMP limited | EMP: only status, subtasks, comments if allowed |
| PATCH | /tasks/:id/move | Members (per rule) | `{status, beforeId?, afterId?}` – reorder/move |
| PATCH | /tasks/:id/assign | CA, PM | `{assignees: []}` |
| DELETE | /tasks/:id | CA, PM | |
| GET | /tasks/:id/activity | Members | History |
| GET/POST | /tasks/:id/subtasks | Members | |
| PATCH/DELETE | /subtasks/:id | Members | Toggle/edit |
| GET/POST | /tasks/:id/comments | Members | `{body, mentions[]}` |
| PATCH/DELETE | /comments/:id | Author (CA/PM may delete) | |

## 6. Files
| Method | Path | Description |
|---|---|---|
| POST | /files/presign | `{filename, mimeType, size, context:{type,id}}` → `{fileId, uploadUrl, headers}` |
| POST | /files/:id/confirm | Verify upload, mark ready |
| GET | /files/:id/download | Signed GET URL after authorization |
| DELETE | /files/:id | Uploader, PM(manager), CA |
| GET | /tasks/:id/attachments | List |

## 7. Chat
| Method | Path | Description |
|---|---|---|
| GET | /conversations | My conversations with unread counts |
| POST | /conversations | `{type: direct|group, participantIds, name?}` (direct is idempotent) |
| GET | /conversations/:id | Details |
| PATCH | /conversations/:id | Rename (group admins) |
| POST/DELETE | /conversations/:id/participants(/:userId) | Manage group members |
| GET | /conversations/:id/messages | Cursor: `before`, `limit` |
| POST | /conversations/:id/messages | REST fallback; primary path is socket |
| POST | /conversations/:id/read | `{lastReadMessageId}` |
| PATCH/DELETE | /messages/:id | Edit/delete own |
| GET | /presence | Online users in company |

## 8. Notifications
| Method | Path | Description |
|---|---|---|
| GET | /notifications | Cursor, `unread=true` filter |
| GET | /notifications/unread-count | |
| PATCH | /notifications/:id/read | |
| POST | /notifications/read-all | |
| GET/PATCH | /notifications/preferences | |

## 9. Analytics
| Method | Path | Access | Description |
|---|---|---|---|
| GET | /analytics/company/overview | CA | KPIs |
| GET | /analytics/company/projects-by-status | CA | |
| GET | /analytics/company/tasks-by-priority | CA | |
| GET | /analytics/company/employee-productivity | CA | `from,to` |
| GET | /analytics/company/monthly-completion | CA | |
| GET | /analytics/company/department-performance | CA | |
| GET | /analytics/manager/overview | PM | Own projects |
| GET | /analytics/me | All | Employee dashboard data |
| GET | /analytics/platform | SA | |

## 10. AI
| Method | Path | Access | Body |
|---|---|---|---|
| POST | /ai/generate-tasks | CA, PM | `{projectId, prompt}` → proposed tasks (not saved) |
| POST | /ai/task-description | All members | `{title, projectId?}` → description, requirements, acceptanceCriteria, complexity |
| POST | /ai/project-summary/:projectId | CA, PM | Summary with risks/recommendations |

## 11. System
`GET /health` (liveness), `GET /ready` (DB check), `GET /api/docs` (OpenAPI; restricted).

## 12. Example Payloads

**POST /auth/register**
```json
{ "name": "Asha Rao", "email": "asha@acme.com", "password": "S3cure!Pass", "companyName": "Acme Software" }
```
**POST /projects/:id/tasks**
```json
{ "title": "Develop Login Page", "description": "…", "priority": "high",
  "assignees": ["665f…"], "dueDate": "2026-12-10T00:00:00.000Z", "labels": ["frontend"] }
```
**PATCH /tasks/:id/move**
```json
{ "status": "in_review", "afterId": "665f…", "beforeId": null }
```
**AI task generation response**
```json
{ "success": true, "data": { "tasks": [
  { "title": "Design database schema", "description": "…", "priority": "high", "estimateHours": 8 } ] } }
```
**Error**
```json
{ "success": false, "error": { "code": "FORBIDDEN", "message": "Insufficient permissions", "requestId": "a1b2c3" } }
```

## 13. Error Codes
`VALIDATION_ERROR, UNAUTHENTICATED, TOKEN_EXPIRED, FORBIDDEN, NOT_FOUND, CONFLICT, EMAIL_NOT_VERIFIED, ACCOUNT_LOCKED, ACCOUNT_DEACTIVATED, COMPANY_SUSPENDED, FILE_TOO_LARGE, FILE_TYPE_NOT_ALLOWED, QUOTA_EXCEEDED, RATE_LIMITED, AI_UNAVAILABLE, INTERNAL_ERROR`.
