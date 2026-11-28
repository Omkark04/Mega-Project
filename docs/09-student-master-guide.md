# 09 – Student & Instructor Master Guide: Building WorkSync Step-by-Step

This guide explains **WorkSync** from the browser UI all the way down to MongoDB, Socket.IO, and third-party APIs (Cloudflare R2, Resend, Google Gemini). Use it as a lecture walkthrough or a self-paced engineering handbook.

---

## 1. The Big Picture: How a Real SaaS Differs from a Basic CRUD App

Most beginner MERN projects have a single `users` collection and a single `todos` collection where anyone can read or edit anything. A **production multi-tenant SaaS** solves four harder problems:

1. **Multi-Tenancy (Workspace Isolation):** Multiple companies share the same MongoDB database, yet Company A can never see or mutate Company B's data.
2. **Defense-in-Depth RBAC:** Permissions are enforced on the server (middleware + resource ownership checks), while the React UI hides or disables actions for a clean user experience.
3. **Hybrid Communication (REST + WebSockets):** Standard data mutations go through REST APIs (`/api/v1/...`), while live events (chat, typing, presence, Kanban moves, notifications) push immediately over Socket.IO.
4. **Direct-to-Cloud Storage:** Large files never pass through the Node.js process; the server issues short-lived **presigned URLs** so the browser uploads directly to Cloudflare R2.

```mermaid
sequenceDiagram
  autonumber
  participant UI as React UI (Vite)
  participant AX as Axios Interceptor
  participant MW as Express Middleware (Auth + RBAC + Zod)
  participant SVC as Service Layer (Tenant Scoped)
  participant DB as MongoDB
  participant IO as Socket.IO Room

  UI->>AX: Drag task card to "In Review" (Optimistic UI update)
  AX->>MW: PATCH /api/v1/tasks/:id/move (Bearer Access Token)
  MW->>MW: Verify JWT + Check 'task:update' + Validate body with Zod
  MW->>SVC: taskService.move(req, id, body)
  SVC->>DB: Update task status/position WHERE { _id, companyId }
  SVC->>DB: Recompute project progress % & write ActivityLog
  SVC->>IO: Emit 'task:moved' to room project:{projectId}
  SVC-->>UI: 200 OK (Updated task)
  IO-->>UI: Other teammates' browsers update board automatically
```

---

## 2. Backend Architecture & Clean Code Practices

Open the [backend](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/) folder and notice how responsibilities are separated so no file becomes a 1,000-line "god file":

```
backend/
├── config/       # Fail-fast environment validation & 3rd-party SDK clients (DB, R2, Resend, Gemini)
├── models/       # Mongoose schemas & compound indexes ONLY (no HTTP logic)
├── validators/   # Zod request schemas (body, query, params)
├── middleware/   # Auth (JWT), RBAC permissions, Zod runner, Rate limiters, Central error handler
├── routes/       # Declarative URL -> middleware chain -> controller mapping
├── controllers/  # Thin HTTP adapters (extract req data, call service, send response)
├── services/     # 100% of business logic, tenant scoping, DB queries, notifications
├── sockets/      # Socket.IO handshake auth, presence, chat rooms, live Kanban rooms
├── jobs/         # Cron background sweeps (approaching deadlines, overdue tasks, stale uploads)
└── utils/        # Pure helpers (ApiError, asyncHandler, tenant scoped(), permissions map, tokens)
```

### Practice 1: Fail-Fast Environment Validation ([config/env.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/config/env.js))
**Why:** Never let a server boot with a missing `JWT_ACCESS_SECRET` or `MONGODB_URI` only to crash 20 minutes later when a user logs in.
- We validate `process.env` with **Zod** at startup. If a required variable is missing, Node prints the exact field error and exits immediately (`process.exit(1)`).

### Practice 2: Thin Controllers + Fat Services
Compare [controllers/project.controller.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/controllers/project.controller.js) with [services/project.service.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/services/project.service.js):
```js
// Controller: 1 line per endpoint. Knows about req/res, knows nothing about Mongoose.
exports.create = asyncHandler(async (req, res) => created(res, await svc.create(req, req.body)));
```
**Why:**
- No repetitive `try / catch` blocks in every controller — [utils/asyncHandler.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/utils/asyncHandler.js) catches any rejected promise and forwards it to [middleware/error.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/middleware/error.js).
- Services can be called from HTTP controllers, Socket.IO handlers (see [sockets/chat.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/sockets/chat.js)), or background cron jobs (see [jobs/index.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/jobs/index.js)).

### Practice 3: Centralized Error Handling & Standard JSON Envelopes
- Every custom error uses [utils/ApiError.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/utils/ApiError.js): `throw ApiError.forbidden('Only the project manager can edit this project')`.
- [middleware/error.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/middleware/error.js) converts `ApiError`, `ZodError`, Mongoose `CastError`, and duplicate key (`11000`) errors into one consistent shape:
  ```json
  {
    "success": false,
    "error": {
      "code": "FORBIDDEN",
      "message": "Only the project manager can edit this project",
      "requestId": "69cd0bb7-29a5-46d9-900b-65c093a35238"
    }
  }
  ```

### Practice 4: Multi-Tenant Data Isolation ([utils/tenant.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/utils/tenant.js))
**Golden Rule:** Never trust `companyId` from `req.body` or `req.params`. Always derive `req.companyId` from the authenticated user's JWT/record in [middleware/auth.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/middleware/auth.js).
- `scoped(Model, req)` automatically injects `{ companyId: req.companyId }` into `find`, `findOne`, `findById`, `create`, `updateMany`, and `aggregate`.
- If User A requests a document ID belonging to Company B, `scoped(Project, req).findById(id)` queries `{ _id: id, companyId: companyA }` and returns `null` → **`404 Not Found`** (not `403`, so we never leak that the ID exists in another company).

### Practice 5: Two-Layer Authorization (Role Permission + Resource Guard)
1. **Role Permission ([utils/permissions.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/utils/permissions.js) & [middleware/rbac.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/middleware/rbac.js)):** Maps roles (`super_admin`, `company_admin`, `project_manager`, `employee`) to capabilities like `'project:create'` or `'employee:manage'`.
2. **Resource Guard ([utils/projectAccess.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/utils/projectAccess.js)):** Even if someone is an employee in the same company, `loadProjectForView(req, projectId)` checks `ProjectMember` to verify they were actually added to *that specific project*.

---

## 3. Authentication & Security Deep Dive

Teach students **why** we use two tokens instead of storing a 30-day JWT in `localStorage`:

| Token | Lifetime | Where Stored | Purpose |
|---|---|---|---|
| **Access Token (JWT)** | 15 minutes | React memory variable (`let accessToken` in [src/services/api.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/frontend/src/services/api.js)) | Sent in `Authorization: Bearer <token>` on API calls and Socket.IO handshake. Immune to XSS reading `localStorage`. |
| **Refresh Token (Opaque 256-bit)** | 7 days | `httpOnly; SameSite=Lax` cookie (`Path=/api/v1/auth`) + SHA-256 hash in `authTokens` collection | Used only to silently get a new Access Token when the page refreshes or the 15-min JWT expires. JavaScript cannot read `httpOnly` cookies. |

### Silent Refresh Interceptor ([frontend/src/services/api.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/frontend/src/services/api.js))
When any API call returns `401 TOKEN_EXPIRED`:
1. The Axios response interceptor pauses failed requests using a single shared promise (`refreshing`).
2. Calls `POST /api/v1/auth/refresh` (browser automatically sends the `httpOnly` cookie).
3. The backend rotates the refresh token in MongoDB, sets a fresh cookie, and returns a new `accessToken`.
4. Axios retries the original request transparently — the user never sees an error.

---

## 4. Frontend GUI Architecture & UX Patterns

Open [frontend/src](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/frontend/src/) to show students how the React app is organized:

```
frontend/src/
├── services/     # Axios instance + 1 file per backend module (auth, company, project, task, chat, file, analytics)
├── context/      # Global app providers: ThemeContext (Light/Dark), AuthContext (User/Permissions), SocketContext
├── hooks/        # useAuth(), usePermission(), useSocket(), useSocketEvent(), useTheme(), useDebounce()
├── routes/       # AppRoutes.jsx, ProtectedRoute.jsx (role guards), PublicRoute.jsx
├── layouts/      # AuthLayout.jsx (split hero + animated blobs), DashboardLayout.jsx (sidebar + header bell + theme toggle)
├── components/
│   ├── common/   # Reusable Design System: Button, Input, Select, Modal, ConfirmDialog, Tabs, Badge, Avatar, Skeleton
│   ├── team/     # EmployeesTab, DepartmentsTab, InvitationsTab, ActivityTab
│   ├── projects/ # ProjectCard, ProjectFormModal, ProjectMembersTab
│   ├── tasks/    # KanbanBoard (@hello-pangea/dnd), TaskCard, TaskFormModal, TaskDetailDrawer
│   ├── chat/     # ConversationList, ChatWindow, NewChatModal
│   ├── dashboard/# AdminDashboard, ManagerDashboard, EmployeeDashboard, PlatformDashboard (Recharts)
│   └── notifications/ # NotificationBell popover
└── pages/        # Top-level route views
```

### Key Frontend Patterns to Highlight in Class

1. **Server State vs. Client State:**
   - We do **not** put projects, tasks, or analytics inside `useState` + `useEffect` fetch boilerplate. We use **TanStack React Query** (`useQuery`, `useInfiniteQuery`, `useMutation`), which gives us caching, loading skeletons, pagination, and one-line cache invalidation (`qc.invalidateQueries({ queryKey: ['tasks', projectId] })`).
2. **Optimistic UI with Automatic Rollback ([src/pages/ProjectDetail.jsx](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/frontend/src/pages/ProjectDetail.jsx)):**
   - When a student drags a task card across columns on the Kanban board, we update the React Query cache **before** the HTTP request finishes so the card snaps into the new column in `0 ms`. If the server rejects the move, we restore `previous` from snapshot and show a toast error.
3. **Real-Time Socket-to-Cache Bridge ([src/hooks/useSocket.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/frontend/src/hooks/useSocket.js)):**
   - `useSocketEvent('task:moved', refreshBoard)` listens for Socket.IO events and invalidates/patches the React Query cache so every connected teammate sees cards move, comments appear, and unread badges increment live.
4. **Zero-Flash Light/Dark Theme ([index.html](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/frontend/index.html) & [src/index.css](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/frontend/src/index.css)):**
   - A tiny inline script in `index.html` checks `localStorage.getItem('worksync-theme')` *before* React mounts so dark-mode users never see a white flash.
   - In `src/index.css`, Tailwind v4 CSS variables (`--color-slate-50` through `--color-slate-900`) are remapped under `.dark`, so all components adapt automatically.

---

## 5. Step-by-Step: Integrating Third-Party APIs

Always teach this 4-step pattern for **any** external API:
> **Step 1:** Validate credentials in `config/env.js` → **Step 2:** Initialize the SDK client in `config/<provider>.js` → **Step 3:** Wrap all calls in `services/<provider>.service.js` with graceful fallback when keys are missing in local dev → **Step 4:** Call the service from domain logic (never import a 3rd-party SDK directly inside a route or controller).

### 5.1 Cloudflare R2 (S3-Compatible Object Storage for Logos, Task Files & Chat Files)
- **Files:** [config/r2.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/config/r2.js) → [services/storage.service.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/services/storage.service.js) → [services/file.service.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/services/file.service.js) → [frontend/src/services/file.service.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/frontend/src/services/file.service.js)
- **How the 3-Step Presigned Upload Works:**
  1. **Presign (`POST /api/v1/files/presign`):** Browser sends `{ filename, mimeType, size, context: { type: 'task', id } }`. Backend checks permissions, validates MIME type (`png/jpg/webp/pdf/docx/xlsx/zip`) and size (`≤ 25 MB`), checks company quota, creates an `Attachment` record with `status: 'pending'`, and returns a 5-minute presigned R2 `PUT` URL with key `companies/{companyId}/task/{uuid}-{filename}`.
  2. **Direct Upload (`axios.put(uploadUrl, file)`):** Browser uploads binary bytes straight to Cloudflare R2. Node.js memory and bandwidth are untouched.
  3. **Confirm (`POST /api/v1/files/:id/confirm`):** Backend sends a `HeadObjectCommand` to R2 to verify the file actually arrived and matches the declared size, flips `status: 'ready'`, and increments `company.storage.usedBytes`.

### 5.2 Resend (Transactional Emails for Verification, Password Reset, Invites & Alerts)
- **Files:** [config/mail.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/config/mail.js) → [services/mail.service.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/services/mail.service.js)
- **Design Rules:**
  - **Never block user requests on email failure:** `mail.service.js` catches errors and logs them so a temporary email outage never crashes registration or task assignment.
  - **Local Developer Experience:** When `RESEND_API_KEY` is not set, `mail.service.js` extracts the action URL from the HTML email and logs it to the terminal (and `invitation.service.js` returns `devInviteLink` so the frontend shows a one-click copy modal).

### 5.3 Socket.IO (Real-Time Presence, Chat, Live Kanban & Notifications)
- **Files:** [sockets/index.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/sockets/index.js), [sockets/presence.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/sockets/presence.js), [sockets/chat.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/sockets/chat.js), [sockets/board.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/sockets/board.js)
- **Design Rules:**
  - **Authenticate the Handshake:** `io.use(...)` verifies the JWT access token before allowing a connection and attaches `socket.data = { userId, companyId, role }`.
  - **Authorize Every Room Join:** Clients cannot join arbitrary rooms. `project:join` checks `ProjectMember`; `conversation:join` checks `Conversation.participants`.
  - **Persist-Then-Emit:** Messages and notifications are saved to MongoDB *before* `io.to(...).emit(...)` so a page refresh never loses data.

### 5.4 Google Gemini API (AI Task Generator, Description Writer & Project Summary)
- **Files:** [config/gemini.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/config/gemini.js) → [services/ai.service.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/services/ai.service.js)
- **Design Rules:**
  - Force structured JSON output (`responseMimeType: 'application/json'`) and validate the LLM response with Zod.
  - **Human-in-the-loop:** AI never writes directly to the database. It returns a draft to the React UI so the Project Manager can review, edit, and click "Confirm & Create Tasks".

---

## 6. Checklist of Details to Remember on Every Production MERN Project

Use this table as a final review checklist for students:

| Area | Common Beginner Mistake | Production Practice Used in WorkSync |
|---|---|---|
| **Database Indexes** | Querying unindexed fields (full collection scan) | Every tenant collection has compound indexes starting with `{ companyId: 1, ... }`. |
| **Kanban Ordering** | Re-indexing all 100 tasks (`0, 1, 2...`) on every drag | Fractional positioning (`1000, 2000, 1500...`) so moving a card updates **one** document (`O(1)`), rebalancing only if the gap `< 0.001`. |
| **Denormalized Counters** | Counting subtasks/comments in N+1 queries on every board load | Denormalize `task.checklistCount`, `task.commentCount`, `project.progress`, and `project.taskCounts`, recomputed inside the service when tasks change. |
| **Express 5 Pitfalls** | Mutating `req.query = ...` or using old `express-mongo-sanitize` | In Express 5 `req.query` is a getter; use `Object.defineProperty(req, 'query', ...)` in validation middleware and sanitize objects in place. |
| **Mongoose 9 Hooks** | Mixing `async function(next)` with `next()` | In Mongoose 9 async middleware returns a Promise directly (`async function()` without `next` callback). |
| **Security Headers & Limits** | Unrestricted JSON body size and no rate limits | `express.json({ limit: '1mb' })`, `helmet()`, strict `cors({ credentials: true })`, and separate rate limiters for global, auth, upload, and AI routes. |
| **Idempotency** | Double-clicking "Send" creates duplicate chat messages or duplicate notifications | Chat uses `clientMessageId` unique index; notifications use `dedupeKey` unique sparse index; 1:1 DMs use `directKey`. |
| **Soft Deletes** | `Model.deleteOne()` breaks historical chat/comment author references | Soft-delete with `deletedAt: new Date()` and `isActive: false` so historical audit logs and chat threads remain intact. |

---

## 7. Recommended Order to Demo the Project in Class

1. **Seed the Workspace:** Run `npm run seed` in `backend/` to load **WorkSync Labs** (*E-Commerce Website* + *Design System 2.0*).
2. **Role 1 — Company Admin (`admin@worksync.com` / `Password123`):**
   - Show the **5 KPI cards and 5 Recharts analytics charts** on `/dashboard`.
   - Toggle **Light / Dark mode** in the top navbar.
   - Open `/team` → inspect **Employees**, **Departments**, **Invitations**, and the **Activity** audit timeline.
   - Open `/settings` → show **Workspace** settings, storage quota bar, and Cloudflare R2 logo upload.
3. **Role 2 — Project Manager (`rahul@worksync.com` / `Password123`):**
   - Show the **Project Manager Dashboard** (team workload chart + upcoming deadlines).
   - Open `/projects` → click **E-Commerce Website (`ECOM`)**.
   - Show the **Kanban Board**, create a new task, open a task's slide-over drawer to show **Subtasks**, **Comments with `@mentions`**, **Cloudflare R2 Attachments**, and **Task History**.
   - Switch to the **Project Chat** tab inside the project.
4. **Role 3 — Live Real-Time Collaboration (`amit@worksync.com` in a second incognito window):**
   - Put Rahul's window and Amit's window side by side.
   - Drag a card on Amit's Kanban board → watch Rahul's board and progress bar update live in `< 1 second`.
   - Open `/messages` → type a message from Amit → show the **online green dot**, **live typing indicator**, **message delivery**, and **double-check (`✓✓`) read receipt**.
   - Click the **Notification Bell (`🔔`)** in the navbar to show real-time toast alerts and deep-linking.


---

## 8. Step-by-Step Production Deployment Guide (MongoDB Atlas + Cloudflare R2 + Resend + Railway + Vercel)

This section walks students through deploying **WorkSync** from `localhost` to a live production environment with persistent WebSockets, cloud object storage, custom domains, and zero cross-origin cookie failures.

```mermaid
flowchart TB
  Browser["User Browser (HTTPS / WSS)"]
  Vercel["Vercel (Frontend SPA)<br/>app.yourdomain.com OR worksync.vercel.app"]
  Railway["Railway (Express + Socket.IO)<br/>api.yourdomain.com OR worksync-api.up.railway.app"]
  Atlas[("MongoDB Atlas<br/>Cloud Database")]
  R2[("Cloudflare R2<br/>S3 Object Storage")]
  Resend["Resend<br/>Transactional Email"]
  Gemini["Google Gemini API<br/>AI Assistant"]

  Browser -->|1. Loads React App| Vercel
  Browser -->|2. REST /api/v1 + httpOnly Cookie| Railway
  Browser -->|3. WSS Socket.IO Realtime| Railway
  Browser -->|4. Direct Presigned PUT/GET| R2
  Railway --> Atlas
  Railway -->|Presign & HeadObject| R2
  Railway --> Resend
  Railway --> Gemini
```

---

### 8.1 Pre-Deployment Monorepo Checklist

Before pushing to GitHub, verify your repository structure:

1. **Two Root Folders in One Git Repo:**
   - `backend/` (has its own `package.json` with `"start": "node server.js"`)
   - `frontend/` (has its own `package.json` with `"build": "vite build"` and `vercel.json`)
2. **Never Commit `.env` Files:**
   - Check that `.env` is listed in `.gitignore`. Only commit `.env.example`.
3. **Verify `frontend/vercel.json` Exists:**
   ```json
   {
     "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
   }
   ```
   *(Without this file, refreshing `/projects` or `/dashboard` on Vercel returns a `404 NOT_FOUND` error because Vercel looks for a physical `projects.html` file instead of handing routing to React Router).*

---

### 8.2 Step 1 — Set Up MongoDB Atlas (Production Database)

1. Go to [cloud.mongodb.com](https://cloud.mongodb.com) → Create a project `WorkSync` → Create a cluster (M0 Free tier for student demos, or M10+ for production).
2. **Database Access (Create DB User):**
   - Go to **Security → Database Access → Add New Database User**.
   - Username: `worksync_app` | Password: generate a strong alphanumeric password (**avoid special characters like `@`, `:`, `/`, `%`, `#`** in the password, or URL-encode them, otherwise the connection string will fail to parse).
   - Built-in Role: **Read and write to any database**.
3. **Network Access (IP Whitelist):**
   - Go to **Security → Network Access → Add IP Address**.
   - Unless you are on a paid Railway plan with Static Outbound IPs, click **Allow Access from Anywhere (`0.0.0.0/0`)** so Railway containers can connect when they redeploy.
4. **Copy the Connection String:**
   - Click **Clusters → Connect → Drivers (Node.js)** and copy the URI.
   - **Important:** Insert the database name `worksync` right before `?retryWrites=true`:
     ```
     mongodb+srv://worksync_app:<PASSWORD>@cluster0.xxxxx.mongodb.net/worksync?retryWrites=true&w=majority
     ```

---

### 8.3 Step 2 — Configure Cloudflare R2 & CORS for Production

Because our frontend uploads files **directly from the browser** to Cloudflare R2 via presigned `PUT` URLs, Cloudflare R2 must allow browser requests from your Vercel domain:

1. In **Cloudflare Dashboard → R2 Object Storage**, select your bucket (e.g. `newsonpari` or `worksync-files-prod`).
2. Go to the **Settings** tab → scroll to **CORS Policy** → click **Edit CORS Policy** and paste:
   ```json
   [
     {
       "AllowedOrigins": [
         "http://localhost:5173",
         "https://your-frontend-name.vercel.app",
         "https://app.yourdomain.com"
       ],
       "AllowedMethods": ["GET", "PUT", "HEAD"],
       "AllowedHeaders": ["Content-Type", "Authorization", "x-amz-*"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```
   *(Replace `https://your-frontend-name.vercel.app` with your actual Vercel URL once deployed).*

---

### 8.4 Step 3 — Deploy Backend (Express + Socket.IO) on Railway

We use **Railway** (not Vercel Serverless Functions) for the backend because **Socket.IO requires a persistent, stateful TCP/WebSocket server**, which serverless functions terminate after a few seconds.

1. Push your project to a GitHub repository.
2. Log in to [railway.app](https://railway.app) → **New Project → Deploy from GitHub repo** → select your repository.
3. **Set Root Directory (Crucial for Monorepos):**
   - Click on your newly created service card → **Settings → Source → Root Directory** → set it to:
     ```
     /backend
     ```
4. **Configure Build & Start & Healthcheck (Settings → Deploy):**
   - **Start Command:** `npm run start` (which runs `node server.js`)
   - **Healthcheck Path:** `/health`
5. **Generate a Public Railway Domain:**
   - Go to **Settings → Networking → Public Networking → Generate Domain**.
   - Railway will assign a URL like `https://worksync-backend-production.up.railway.app`.
   - *(Notice you do **not** hardcode `PORT` on Railway — Railway injects `process.env.PORT` automatically and routes HTTPS/WSS traffic on port 443 to it).*
6. **Add Backend Environment Variables (Variables tab → Raw Editor):**

   ```env
   NODE_ENV=production
   CLIENT_URL=https://your-frontend-name.vercel.app
   COOKIE_DOMAIN=

   MONGODB_URI=mongodb+srv://worksync_app:<PASSWORD>@cluster0.xxxxx.mongodb.net/worksync?retryWrites=true&w=majority

   JWT_ACCESS_SECRET=generate-a-fresh-64-char-hex-secret-using-crypto-randomBytes
   JWT_ACCESS_EXPIRES=15m
   REFRESH_TOKEN_EXPIRES_DAYS=7

   SKIP_EMAIL_VERIFICATION=false

   R2_ACCOUNT_ID=your_r2_account_id
   R2_ACCESS_KEY_ID=your_r2_access_key_id
   R2_SECRET_ACCESS_KEY=your_r2_secret_access_key
   R2_BUCKET=your_bucket_name
   R2_PUBLIC_BASE_URL=https://pub-xxxxxxxxxxxx.r2.dev

   RESEND_API_KEY=re_xxxxxxxxxxxxxxxxxxxxxxxxx
   MAIL_FROM=WorkSync <contact@yourdomain.com>

   GEMINI_API_KEY=your_gemini_api_key
   GEMINI_MODEL=gemini-2.0-flash
   ```
   > **Note for Student Demo Projects without a Verified Email Domain:** If students do not own a custom domain verified in Resend yet, they can set `SKIP_EMAIL_VERIFICATION=true` temporarily so new accounts can sign in immediately without waiting for verification emails.

7. **Verify Backend Deployment:**
   - Open `https://worksync-backend-production.up.railway.app/health` in your browser → should return `{"status":"ok"}`.
   - Open `https://worksync-backend-production.up.railway.app/ready` → should return `{"status":"ready"}` (proves MongoDB Atlas is connected).

---

### 8.5 Step 4 — Deploy Frontend (React + Vite) on Vercel

1. Log in to [vercel.com](https://vercel.com) → **Add New… → Project** → Import your GitHub repository.
2. **Configure Project Settings:**
   - **Framework Preset:** `Vite`
   - **Root Directory:** click **Edit** and select `frontend`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. **Add Frontend Environment Variables:**
   | Name | Value (No trailing slash!) |
   |---|---|
   | `VITE_API_URL` | `https://worksync-backend-production.up.railway.app/api/v1` |
   | `VITE_SOCKET_URL` | `https://worksync-backend-production.up.railway.app` |
4. Click **Deploy**.
5. Once Vercel gives you your live URL (e.g. `https://worksync-app.vercel.app`), **go back to Railway → Variables** and make sure `CLIENT_URL` matches `https://worksync-app.vercel.app` (no trailing slash).

---

### 8.6 Step 5 — How to Set Up a Custom Domain (Vercel + Railway + Cookies + Resend)

Suppose you bought `worksync.in` (or `yourdomain.com`) on Namecheap, Cloudflare, or GoDaddy. The clean industry architecture is:
- **Frontend:** `app.worksync.in` → points to **Vercel**
- **Backend API & Socket.IO:** `api.worksync.in` → points to **Railway**

#### 1. Connect `app.worksync.in` to Vercel
- In **Vercel Project → Settings → Domains**, enter `app.worksync.in` and click **Add**.
- Vercel displays a `CNAME` record (`cname.vercel-dns.com`).
- In your DNS provider (Cloudflare / Namecheap / GoDaddy), add:
  | Type | Name / Host | Target / Value | Proxy Status (if Cloudflare) |
  |---|---|---|---|
  | `CNAME` | `app` | `cname.vercel-dns.com` | **DNS Only (Grey Cloud)** |

#### 2. Connect `api.worksync.in` to Railway
- In **Railway Service → Settings → Networking → Custom Domain**, enter `api.worksync.in`.
- Railway displays a CNAME target (e.g. `xxxx.up.railway.app`) and optional TXT verification record.
- In your DNS provider, add:
  | Type | Name / Host | Target / Value | Proxy Status (if Cloudflare) |
  |---|---|---|---|
  | `CNAME` | `api` | `<your-service>.up.railway.app` | **DNS Only (Grey Cloud)** |
- Wait 1–3 minutes for Railway and Vercel to automatically provision Let's Encrypt SSL certificates.

#### 3. Connect Your Domain to Resend (for Real Emails)
- In **Resend Dashboard → Domains → Add Domain**, enter `worksync.in`.
- Copy the **DKIM (`TXT`)**, **SPF (`TXT` + `MX`)**, and **DMARC (`TXT`)** records into your DNS provider.
- Once verified, set `MAIL_FROM=WorkSync <no-reply@worksync.in>` in Railway.

#### 4. Update Environment Variables for Custom Domains
- **In Railway:**
  ```env
  CLIENT_URL=https://app.worksync.in
  COOKIE_DOMAIN=.worksync.in
  ```
- **In Vercel:**
  ```env
  VITE_API_URL=https://api.worksync.in/api/v1
  VITE_SOCKET_URL=https://api.worksync.in
  ```
  *(Important: Vite embeds `VITE_*` variables at build time! After changing any `VITE_*` variable in Vercel, go to **Deployments → Redeploy** so Vite rebuilds the bundle).*

---

### 8.7 Understanding Cross-Domain Cookies (`SameSite=Lax` vs `SameSite=None`)

This is the **#1 reason student MERN deployments break in production** when using `httpOnly` refresh cookies:

| Deployment Scenario | Frontend URL | Backend URL | Are they "Same-Site"? | Required Cookie Config ([utils/cookies.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/utils/cookies.js)) |
|---|---|---|---|---|
| **Local Development** | `http://localhost:5173` | `http://localhost:5000` | **Yes** (both `localhost`) | `sameSite: 'lax'`, `secure: false`, `COOKIE_DOMAIN=` |
| **Free Default Domains** | `https://worksync.vercel.app` | `https://worksync.up.railway.app` | **No** (`vercel.app` ≠ `railway.app`) | `sameSite: 'none'`, `secure: true`, `COOKIE_DOMAIN=` *(WorkSync auto-selects this when `NODE_ENV=production` and `COOKIE_DOMAIN` is empty!)* |
| **Custom Subdomains** | `https://app.worksync.in` | `https://api.worksync.in` | **Yes** (both share `.worksync.in`) | `sameSite: 'lax'`, `secure: true`, `COOKIE_DOMAIN=.worksync.in` |

---

### 8.8 Top 10 Common Deployment Mistakes & How to Fix Them

| # | Symptom / Error | Root Cause | Exact Fix |
|---|---|---|---|
| **1** | **CORS Error** on Login (`Access-Control-Allow-Origin` mismatch) | `CLIENT_URL` in Railway has a trailing slash (`https://app.vercel.app/`) or `http://` instead of `https://` | Remove the trailing slash in Railway `CLIENT_URL`. Remember the browser `Origin` header never has a trailing slash. Multiple URLs can be comma-separated: `https://app.vercel.app,http://localhost:5173`. |
| **2** | **Logs in fine, but refreshing the page logs the user out** | Browser blocked the `refreshToken` cookie across `.vercel.app` ↔ `.up.railway.app` | Ensure `NODE_ENV=production` is set in Railway so [utils/cookies.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/utils/cookies.js) sets `Secure; SameSite=None`, and leave `COOKIE_DOMAIN` empty unless using a shared custom domain. |
| **3** | **Refreshing `/projects` or `/team` on Vercel shows Vercel `404: NOT_FOUND`** | SPA client-side routes aren't rewritten to `index.html` | Ensure [frontend/vercel.json](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/frontend/vercel.json) is committed inside the `frontend` folder. |
| **4** | **Changed `VITE_API_URL` in Vercel, but frontend still calls `localhost:5000`** | Vite injects `import.meta.env.VITE_*` at **build time**, not runtime | After editing environment variables in Vercel, trigger a **Redeploy** from the Vercel Deployments tab. |
| **5** | **`VITE_API_URL` missing `/api/v1` suffix** (all API calls return `404 Route GET /auth/me not found`) | Set `VITE_API_URL=https://api.up.railway.app` instead of `.../api/v1` | `VITE_API_URL` must end with `/api/v1`; `VITE_SOCKET_URL` must **not** include `/api/v1`. |
| **6** | **Socket.IO fails to connect (`websocket error`)** | `VITE_SOCKET_URL` has `/api/v1` at the end, or Cloudflare proxy has WebSockets turned off | Set `VITE_SOCKET_URL` to the root Railway URL (`https://api.up.railway.app`) and keep DNS CNAME on **DNS Only**. |
| **7** | **File upload fails at `PUT` step with CORS error** | Cloudflare R2 bucket CORS only allows `http://localhost:5173` | Add your production Vercel URL to your R2 bucket's **CORS Policy → `AllowedOrigins`**. |
| **8** | **Railway deploy crashes with `MongooseServerSelectionError`** | MongoDB Atlas Network Access blocks Railway's dynamic IP | In MongoDB Atlas → **Network Access**, add `0.0.0.0/0` (or Railway's static egress IP). |
| **9** | **Rate limiter blocks all users simultaneously (`429 Too Many Requests`)** | Express sees the load balancer's IP instead of the client's IP | Keep `app.set('trust proxy', 1)` enabled in [backend/app.js](file:///d:/Web%20Develpoment%20Batch/Mega%20Project/backend/app.js) (already configured). |
| **10** | **Resend refuses to send email to arbitrary student addresses (`403 validation_error`)** | Using Resend's sandbox `onboarding@resend.dev` sender, which only sends to the account owner's email | Either verify your own domain in Resend (`MAIL_FROM=WorkSync <no-reply@yourdomain.com>`) or set `SKIP_EMAIL_VERIFICATION=true` for classroom testing. |
