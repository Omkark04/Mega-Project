# 04 – Database Schema (MongoDB / Mongoose)

## 1. Conventions
- All documents: `_id: ObjectId`, `createdAt`, `updatedAt` (Mongoose `timestamps: true`).
- Tenant-owned collections carry `companyId` (required, indexed first in compound indexes).
- Soft delete where noted: `deletedAt: Date | null`.
- Dates stored in UTC.
- Embedded vs referenced: embed small, bounded, always-read-together data (checklists, labels); reference unbounded data (comments, messages, activity).

## 2. Entity Relationship Overview

```mermaid
erDiagram
  COMPANY ||--o{ USER : employs
  COMPANY ||--o{ DEPARTMENT : has
  COMPANY ||--o{ INVITATION : issues
  COMPANY ||--o{ PROJECT : owns
  DEPARTMENT ||--o{ USER : groups
  PROJECT ||--o{ PROJECT_MEMBER : has
  USER ||--o{ PROJECT_MEMBER : joins
  PROJECT ||--o{ TASK : contains
  TASK ||--o{ SUBTASK : has
  TASK ||--o{ COMMENT : has
  TASK ||--o{ ATTACHMENT : has
  USER ||--o{ TASK : assigned
  CONVERSATION ||--o{ MESSAGE : contains
  USER ||--o{ NOTIFICATION : receives
  COMPANY ||--o{ ACTIVITY_LOG : records
  PROJECT ||--o| CONVERSATION : "project room"
```

## 3. Collections

### 3.1 `companies`
| Field | Type | Notes |
|---|---|---|
| name | String, required | |
| slug | String, required, unique | lowercase url-safe |
| logo | { key, url } | R2 key |
| industry, website, size | String / enum(`1-10`,`11-50`,`51-200`,`201-500`,`500+`) | |
| timezone | String | default `UTC` |
| ownerId | ObjectId → users | creating admin |
| status | enum(`active`,`suspended`,`deleted`) | default `active` |
| plan | enum(`free`,`pro`,`enterprise`) | future billing |
| settings | { employeeCanEditTasks: Boolean, defaultTaskStatuses: [String] } | |
| storage | { usedBytes: Number, quotaBytes: Number } | |
| deletedAt | Date | |

Indexes: `{slug:1} unique`, `{status:1}`.

### 3.2 `users`
| Field | Type | Notes |
|---|---|---|
| name | String, required | |
| email | String, required, lowercase, **unique** | globally unique |
| password | String, `select:false` | bcrypt hash |
| role | enum(`super_admin`,`company_admin`,`project_manager`,`employee`) | default `employee` |
| companyId | ObjectId → companies | null only for `super_admin` |
| departmentId | ObjectId → departments | |
| jobTitle | String | e.g. Backend Developer |
| profileImage | { key, url } | |
| phone, timezone | String | |
| isActive | Boolean | default true |
| isEmailVerified | Boolean | default false |
| tokenVersion | Number | default 0, bump to invalidate JWTs |
| failedLoginCount, lockUntil | Number, Date | |
| lastLoginAt, lastSeenAt | Date | |
| googleId | String, sparse unique | optional OAuth |
| notificationPrefs | { email: {…}, inApp: {…} } | |
| deletedAt | Date | |

Indexes: `{email:1} unique`, `{companyId:1, role:1}`, `{companyId:1, departmentId:1}`, `{companyId:1, isActive:1}`, `{googleId:1} sparse unique`.

### 3.3 `authTokens` (verification / reset / refresh)
| Field | Type | Notes |
|---|---|---|
| userId | ObjectId | |
| type | enum(`email_verify`,`password_reset`,`refresh`) | |
| tokenHash | String | SHA-256 |
| familyId | String | refresh rotation family |
| expiresAt | Date | **TTL index** |
| usedAt / revokedAt | Date | |
| userAgent, ip | String | session list |

Indexes: `{tokenHash:1}`, `{userId:1,type:1}`, TTL on `expiresAt`.

### 3.4 `departments`
| Field | Type |
|---|---|
| companyId | ObjectId, required |
| name | String, required |
| description | String |
| headId | ObjectId → users |
| deletedAt | Date |

Indexes: `{companyId:1, name:1} unique (partial: deletedAt null)`.

### 3.5 `invitations`
| Field | Type | Notes |
|---|---|---|
| companyId | ObjectId | |
| email | String | lowercase |
| role | enum(`project_manager`,`employee`,`company_admin`) | |
| departmentId | ObjectId | |
| jobTitle | String | |
| invitedBy | ObjectId → users | |
| tokenHash | String | |
| status | enum(`pending`,`accepted`,`revoked`,`expired`) | |
| expiresAt | Date | 7 days; TTL cleanup after 30 d |
| acceptedAt | Date | |

Indexes: `{companyId:1, email:1, status:1}`, `{tokenHash:1} unique`, `{expiresAt:1}`.

### 3.6 `projects`
| Field | Type | Notes |
|---|---|---|
| companyId | ObjectId, required | |
| name | String, required | |
| key | String | short code e.g. `ECOM`, unique per company |
| description | String | |
| managerId | ObjectId → users | |
| departmentId | ObjectId | optional |
| startDate, deadline | Date | validate deadline ≥ start |
| budget | { amount: Number, currency: String } | optional |
| status | enum(`planning`,`active`,`on_hold`,`completed`,`archived`) | |
| progress | Number 0–100 | denormalized, recalculated on task change |
| taskCounts | { total, todo, inProgress, inReview, completed, overdue } | denormalized |
| conversationId | ObjectId → conversations | project room |
| createdBy | ObjectId | |
| completedAt, deletedAt | Date | |

Indexes: `{companyId:1,status:1}`, `{companyId:1,managerId:1}`, `{companyId:1,key:1} unique`, `{companyId:1,deadline:1}`, text index on `name, description`.

### 3.7 `projectMembers`
| Field | Type |
|---|---|
| companyId | ObjectId |
| projectId | ObjectId |
| userId | ObjectId |
| projectRole | String (e.g. "Frontend Developer") |
| addedBy | ObjectId |
| joinedAt | Date |

Indexes: `{projectId:1,userId:1} unique`, `{companyId:1,userId:1}`.
Membership is the single source of truth (no duplicated `members[]` array on projects).

### 3.8 `tasks`
| Field | Type | Notes |
|---|---|---|
| companyId | ObjectId, required | |
| projectId | ObjectId, required | |
| number | Number | sequential per project → `ECOM-12` |
| title | String, required | ≤ 200 |
| description | String | markdown, sanitized |
| status | enum(`todo`,`in_progress`,`in_review`,`completed`) | default `todo` |
| position | Number | ordering within column |
| priority | enum(`low`,`medium`,`high`,`urgent`) | default `medium` |
| assignees | [ObjectId → users] | |
| reporterId | ObjectId | |
| dueDate, startDate | Date | |
| estimateHours | Number | |
| labels | [String] | |
| checklistCount | { total, done } | denormalized from subtasks |
| commentCount, attachmentCount | Number | denormalized |
| completedAt | Date | set when status → completed |
| aiGenerated | Boolean | |
| deletedAt | Date | |

Indexes: `{companyId:1,projectId:1,status:1,position:1}`, `{companyId:1,assignees:1,status:1}`, `{companyId:1,dueDate:1,status:1}`, `{projectId:1,number:1} unique`, text on `title, description`.

### 3.9 `subtasks`
`companyId, taskId, title, isDone, assigneeId?, order, completedAt`. Index: `{taskId:1,order:1}`.

### 3.10 `comments`
| Field | Type |
|---|---|
| companyId, projectId, taskId | ObjectId |
| authorId | ObjectId |
| body | String (markdown, sanitized) |
| mentions | [ObjectId] |
| attachments | [ObjectId → attachments] |
| editedAt, deletedAt | Date |

Index: `{taskId:1,createdAt:1}`.

### 3.11 `attachments`
| Field | Type | Notes |
|---|---|---|
| companyId | ObjectId | |
| uploaderId | ObjectId | |
| context | { type: enum(`task`,`comment`,`message`,`project`,`company`,`user`), id: ObjectId } | |
| key | String | R2 object key |
| originalName, mimeType | String | |
| size | Number | bytes |
| checksum | String | optional |
| status | enum(`pending`,`ready`,`deleted`) | |
| deletedAt | Date | |

Indexes: `{companyId:1,'context.type':1,'context.id':1}`, `{status:1,createdAt:1}` (cleanup).

### 3.12 `conversations`
| Field | Type | Notes |
|---|---|---|
| companyId | ObjectId | |
| type | enum(`direct`,`group`,`project`) | |
| name | String | group/project |
| projectId | ObjectId | for `project` |
| participants | [{ userId, role: enum(`admin`,`member`), joinedAt, lastReadMessageId, lastReadAt, muted }] | bounded (≤ 200) |
| directKey | String | sorted `userA_userB`, unique for direct |
| lastMessage | { messageId, senderId, preview, at } | denormalized |
| createdBy | ObjectId | |

Indexes: `{companyId:1,'participants.userId':1,'lastMessage.at':-1}`, `{directKey:1} unique sparse`, `{projectId:1} unique sparse`.

### 3.13 `messages`
| Field | Type |
|---|---|
| companyId, conversationId | ObjectId |
| senderId | ObjectId |
| type | enum(`text`,`file`,`system`) |
| body | String (≤ 4000) |
| attachments | [ObjectId] |
| replyTo | ObjectId |
| deliveredTo | [ObjectId] |
| readBy | [{ userId, at }] |
| editedAt, deletedAt | Date |
| clientMessageId | String (idempotency, unique per conversation+sender) |

Indexes: `{conversationId:1,_id:-1}`, `{conversationId:1,senderId:1,clientMessageId:1} unique sparse`.
Read state is primarily derived from participant `lastReadMessageId`; `readBy` is kept for small groups only (≤ 20 participants) to bound doc size.

### 3.14 `notifications`
| Field | Type |
|---|---|
| companyId, userId | ObjectId (recipient) |
| type | enum(`task_assigned`,`task_status_changed`,`task_comment`,`mention`,`deadline_approaching`,`task_overdue`,`project_member_added`,`project_deadline_changed`,`invite_accepted`,`chat_message`,`system`) |
| title, body | String |
| entity | { type, id, projectId? } (deep link) |
| actorId | ObjectId |
| isRead, readAt | Boolean, Date |
| dedupeKey | String (e.g. `deadline:{taskId}:{date}`) unique sparse per user |
| emailSent | Boolean |

Indexes: `{userId:1,isRead:1,createdAt:-1}`, TTL on `createdAt` (e.g. 180 days).

### 3.15 `activityLogs`
| Field | Type |
|---|---|
| companyId | ObjectId |
| actorId | ObjectId |
| action | String (`task.status_changed`, `member.invited`, `project.created`, …) |
| entity | { type, id, projectId? } |
| changes | [{ field, from, to }] |
| metadata | Mixed (ip, userAgent for security events) |
| createdAt | Date (append-only; no updates) |

Indexes: `{companyId:1,createdAt:-1}`, `{companyId:1,'entity.type':1,'entity.id':1,createdAt:-1}`, `{companyId:1,actorId:1,createdAt:-1}`. Task history is a filtered view of this collection.

### 3.16 `aiUsageLogs`
`companyId, userId, feature (task_generator|project_summary|task_description), model, inputTokens, outputTokens, latencyMs, status, createdAt`. Index `{companyId:1,createdAt:-1}`, `{userId:1,createdAt:-1}`.

### 3.17 `analyticsSnapshots` (optional)
`companyId, date, metrics{ totalEmployees, activeProjects, completedProjects, pendingTasks, overdueTasks, completedToday }`. Index `{companyId:1,date:-1} unique`.

## 4. Sample Mongoose Schemas

```js
// models/User.js
const userSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['super_admin','company_admin','project_manager','employee'], default: 'employee' },
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', index: true },
  departmentId: { type: Schema.Types.ObjectId, ref: 'Department' },
  jobTitle: String,
  profileImage: { key: String, url: String },
  isActive: { type: Boolean, default: true },
  isEmailVerified: { type: Boolean, default: false },
  tokenVersion: { type: Number, default: 0 },
}, { timestamps: true });
userSchema.index({ companyId: 1, role: 1 });

// models/Project.js
const projectSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  name: { type: String, required: true, trim: true },
  key: { type: String, required: true, uppercase: true },
  description: String,
  managerId: { type: Schema.Types.ObjectId, ref: 'User' },
  startDate: Date, deadline: Date,
  budget: { amount: Number, currency: { type: String, default: 'USD' } },
  status: { type: String, enum: ['planning','active','on_hold','completed','archived'], default: 'planning' },
  progress: { type: Number, min: 0, max: 100, default: 0 },
}, { timestamps: true });
projectSchema.index({ companyId: 1, status: 1 });
projectSchema.index({ companyId: 1, key: 1 }, { unique: true });
```

## 5. Key Queries & Aggregations
- **Kanban board:** `tasks.find({companyId, projectId, deletedAt:null}).sort({status:1, position:1})` grouped client-side.
- **My tasks:** `{companyId, assignees: userId, status: {$ne:'completed'}}` sorted by `dueDate`.
- **Overdue:** `{companyId, dueDate:{$lt:now}, status:{$ne:'completed'}}`.
- **Projects by status:** `$match companyId → $group by status`.
- **Employee productivity:** `$match completedAt in range → $unwind assignees → $group {assignee, count}`.
- **Monthly completion:** `$match projects completedAt → $group by {year, month}`.
- **Department performance:** `tasks → $lookup users → $group by departmentId` (completed vs total, overdue rate).

## 6. Data Integrity Rules
- Transactions (replica set on Atlas) for: company+admin registration, invitation acceptance, member removal with task reassignment, project creation with project conversation.
- Task status → `completed` sets `completedAt`; moving back clears it; both recalculate project `progress`/`taskCounts` in the same operation.
- Deleting a project soft-deletes tasks; hard purge after retention.
- Removing a user: deactivate, revoke tokens, remove from `projectMembers` and conversations (history retained, author shown as "Former member").
- Referential checks done in the service layer (MongoDB has no FK); every referenced id validated with `companyId`.

## 7. Retention & Backup
Atlas continuous backup; notifications TTL 180 d; expired invitations/tokens via TTL; soft-deleted data purged after 30 d; activity logs retained 24 months (configurable).
