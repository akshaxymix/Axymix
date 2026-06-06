# Axymix — Developer Reference (CLAUDE.md)

> **Keep this file updated before and after every change.**
> This is the single source of truth for navigating, debugging, and extending this codebase.

---

## How to Start Everything

```bash
# 1. Start the gateway API (port 3001)
cd services/gateway && node src/app.js

# 2. Start the frontend dev server (port 5173)
cd Website && npm run dev

# Prerequisites: PostgreSQL running on port 5432, database axymix_platform exists
# Redis on port 6379 — JWT blacklist, rate-limit counters, services cache (degrades gracefully if offline)
```

---

## Project Layout

```
Axymix/
├── CLAUDE.md                          ← you are here
├── database/init/schema.sql           ← canonical DB schema (source of truth)
├── shared/database/                   ← supplemental schema files (leads, etc.)
├── services/
│   ├── gateway/                       ← Node/Express API gateway (port 3001)
│   └── logistics-service/             ← Logistics microservice (port 3002)
└── Website/                           ← React/Vite frontend (port 5173)
```

---

## Backend — Gateway (`services/gateway/`)

### Entry Points
| File | Purpose |
|------|---------|
| `src/app.js` | Express app: registers middleware, mounts routes, starts server |
| `src/config.js` | **All env vars** — single source of truth; throws on missing required vars |
| `src/db.js` | **Shared DB pool** singleton — always `require('../db')`, never `new Pool()` inline |
| `src/utils/redis.js` | **Shared Redis client** singleton — exports `blacklistToken`, `isBlacklisted`, `getCache`, `setCache`, `delCache`, `RedisRateLimitStore`. Degrades gracefully if Redis is offline. |

### API Routes

| Method | Path | Auth | Controller fn | Purpose |
|--------|------|------|---------------|---------|
| POST | `/api/auth/register` | Public | `registerCustomer` | Create customer + subscriptions |
| POST | `/api/auth/login` | Public | `loginCustomer` | Returns `accessToken` + `refreshToken` |
| POST | `/api/auth/refresh` | Public | `refreshToken` | Rotates tokens |
| POST | `/api/auth/logout` | JWT | `logout` | Invalidates session |
| GET | `/api/auth/verify` | JWT | inline | Returns decoded customer object |
| GET | `/api/customers/profile` | JWT | `getCustomerProfile` | Current customer details |
| GET | `/api/customers/subscriptions` | JWT | `getCustomerSubscriptions` | Customer's active subscriptions |
| GET | `/api/services` | Public | `getServices` | All active services **with plans** embedded |
| GET | `/api/services/:serviceId` | Public | `getServiceById` | Single service + plans |
| GET | `/api/services/:serviceId/plans` | Public | `getServicePlans` | Plans only |
| POST | `/api/leads` | Public | `createLead` | Contact/enquiry form submission |
| GET | `/api/leads` | JWT + Admin | `getLeads` | List all leads |
| GET | `/api/leads/:leadId` | JWT + Admin | `getLead` | Single lead |
| PUT | `/api/leads/:leadId` | JWT + Admin | `updateLead` | Update lead status/notes |
| POST | `/api/leads/:leadId/assign` | JWT + Admin | `assignLead` | Assign to staff |
| POST | `/api/leads/:leadId/propose` | JWT + Admin | `proposePlan` | Send plan proposal |
| POST | `/api/leads/:leadId/activate` | JWT + Admin | `activateCustomer` | Convert lead to customer |
| ANY | `/api/proxy/*` | JWT + ServiceAccess | proxy handler | Forwards to microservices |
| POST | `/api/chat/request-otp` | Public | `requestOtp` | Send 6-digit OTP to visitor email (rate-limited: 3/10min) |
| POST | `/api/chat/verify-otp` | Public | `verifyOtp` | Verify OTP → returns `chatToken` (2h TTL) |
| GET | `/api/chat/conversations` | JWT + Admin | `listConversations` | List all chat conversations |
| GET | `/api/chat/conversations/:id/messages` | JWT + Admin | `getConversationMessages` | Get messages for a conversation |
| GET | `/api/tasks` | JWT + Staff | `listTasks` | List tasks (filters: status, task_type, priority, mine, search) |
| POST | `/api/tasks` | JWT + Staff | `createTask` | Create task |
| GET | `/api/tasks/:taskId` | JWT + Staff | `getTask` | Task + comments + files + activity + assignees + watchers |
| PATCH | `/api/tasks/:taskId` | JWT + Staff | `updateTask` | Update any task fields |
| DELETE | `/api/tasks/:taskId` | JWT + Staff | `deleteTask` | Delete task |
| PUT | `/api/tasks/:taskId/assignees` | JWT + Staff | `updateAssignees` | Set assignee list |
| POST | `/api/tasks/:taskId/comments` | JWT + Staff | `addComment` | Add comment |
| PATCH | `/api/tasks/:taskId/comments/:id` | JWT + Staff | `editComment` | Edit own comment |
| DELETE | `/api/tasks/:taskId/comments/:id` | JWT + Staff | `deleteComment` | Soft-delete own comment |
| POST | `/api/tasks/:taskId/files` | JWT + Staff | `uploadFile` | Upload file attachment (multipart) |
| DELETE | `/api/tasks/:taskId/files/:fileId` | JWT + Staff | `deleteFile` | Delete file + disk copy |
| GET | `/api/tasks/:taskId/files/:fileId/download` | JWT + Staff | `downloadFile` | Download file |
| POST | `/api/tasks/:taskId/watch` | JWT + Staff | `toggleWatch` | Watch/unwatch task |
| GET | `/api/tasks/staff-members` | JWT + Staff | `listStaffMembers` | All active staff (for assignee dropdown) |
| GET | `/api/staff-chat/channels` | JWT + Staff | `listChannels` | My channels + available public channels |
| POST | `/api/staff-chat/channels` | JWT + Staff | `createChannel` | Create public or private channel |
| GET | `/api/staff-chat/channels/:id` | JWT + Staff | `getChannel` | Channel info + member list |
| POST | `/api/staff-chat/channels/:id/join` | JWT + Staff | `joinChannel` | Join public channel |
| POST | `/api/staff-chat/channels/:id/leave` | JWT + Staff | `leaveChannel` | Leave channel |
| POST | `/api/staff-chat/channels/:id/invite` | JWT + Staff | `inviteToChannel` | Invite staff to private channel |
| GET | `/api/staff-chat/channels/:id/messages` | JWT + Staff | `getMessages` | Paginated messages (newest-first, reversed) |
| POST | `/api/staff-chat/channels/:id/read` | JWT + Staff | `markRead` | Mark channel as read (updates unread count) |
| POST | `/api/staff-chat/dm` | JWT + Staff | `getOrCreateDm` | Get or create DM channel with another staff member |
| GET | `/api/admin/security/events` | JWT + `manage_security` | `getEvents` | List security events (filter: type, ip, limit) |
| GET | `/api/admin/security/stats` | JWT + `manage_security` | `getStats` | Security stat counts (24h) |
| GET | `/api/admin/security/blocked-ips` | JWT + `manage_security` | `getBlockedIps` | List active IP blocks |
| POST | `/api/admin/security/blocked-ips` | JWT + `manage_security` | `blockIp` | Block an IP (body: ip, reason, expires_at) |
| DELETE | `/api/admin/security/blocked-ips/:ip` | JWT + `manage_security` | `unblockIp` | Remove IP block |
| GET | `/api/admin/security/sessions` | JWT + `manage_security` | `getSessions` | All active sessions (filter: userId) |
| DELETE | `/api/admin/security/sessions/:sessionId` | JWT + `manage_security` | `revokeSession` | Blacklist tokens + delete session |
| DELETE | `/api/admin/security/sessions/user/:userId` | JWT + `manage_security` | `revokeAllUserSessions` | Kill all sessions for a user |

### Socket.io (ws://gateway/socket.io)
Auth via `socket.handshake.auth`:
- Visitors: `{ chatToken }` (from `/api/chat/verify-otp`)
- Logged-in customers/staff: `{ jwt }` (access token)

| Event (client→server) | Who | Description |
|------------------------|-----|-------------|
| `start_chat` | visitor/customer | Creates conversation, joins room, notifies `admin_room` |
| `send_message({ content })` | visitor/customer | Send message in own conversation |
| `typing({ isTyping })` | visitor/customer | Typing indicator |
| `join_conversation({ conversationId })` | staff | Join conversation room + assign self |
| `staff_send_message({ conversationId, content })` | staff | Reply to visitor |
| `staff_typing({ conversationId, isTyping })` | staff | Staff typing indicator |
| `close_conversation({ conversationId })` | staff | Mark conversation closed |

| Event (server→client) | Description |
|------------------------|-------------|
| `chat_ready({ conversation })` | Conversation created, visitor can chat |
| `message(msg)` | New message |
| `typing_status({ senderName, isTyping, conversationId? })` | Typing indicator |
| `new_conversation(conv)` | Staff: new visitor started chat |
| `conversation_updated(conv)` | Status change (assigned/closed) |
| `conversation_history({ conversationId, messages })` | Staff: message history on join |

### Socket.io — Staff Chat namespace (`/staff-chat`)
Auth via `socket.handshake.auth.jwt` (access token). Staff only — non-staff are rejected.

| Event (client→server) | Description |
|------------------------|-------------|
| `staff_send_message({ channelId, content })` | Send message to channel |
| `staff_typing({ channelId, isTyping })` | Typing indicator |
| `staff_edit_message({ messageId, content })` | Edit own message |
| `staff_delete_message({ messageId })` | Soft-delete own message |
| `staff_join_channel({ channelId })` | Join channel room after HTTP join |
| `staff_leave_channel({ channelId })` | Leave channel room |

| Event (server→client) | Description |
|------------------------|-------------|
| `staff_message(msg)` | New message (includes `files: []`) |
| `staff_message_edited(msg)` | Message was edited |
| `staff_message_deleted({ messageId, channelId })` | Message was deleted |
| `staff_typing_status({ channelId, staffId, staffName, isTyping })` | Typing indicator |

### Controllers
| File | Exported Functions |
|------|--------------------|
| `src/controllers/authController.js` | `registerCustomer`, `loginCustomer`, `refreshToken`, `logout` |
| `src/controllers/customerController.js` | `getCustomerProfile`, `getCustomerSubscriptions` |
| `src/controllers/servicesController.js` | `getServices`, `getServiceById`, `getServicePlans` |
| `src/controllers/leadController.js` | `createLead`, `getLeads`, `getLead`, `updateLead`, `assignLead`, `proposePlan`, `activateCustomer` |
| `src/controllers/chatController.js` | `requestOtp`, `verifyOtp`, `listConversations`, `getConversationMessages` |
| `src/controllers/taskController.js` | `listTasks`, `createTask`, `getTask`, `updateTask`, `deleteTask`, `updateAssignees`, `addComment`, `editComment`, `deleteComment`, `uploadFile`, `deleteFile`, `downloadFile`, `toggleWatch`, `listStaffMembers` |
| `src/controllers/staffChatController.js` | `listChannels`, `createChannel`, `getChannel`, `joinChannel`, `leaveChannel`, `getOrCreateDm`, `getMessages`, `markRead`, `inviteToChannel` |

### Middleware
| File | Exported Functions | Purpose |
|------|--------------------|---------|
| `src/middleware/auth.js` | `authenticateToken`, `requireAdmin`, `requireServiceAccess` | JWT verification; attaches `req.customer` |
| `src/middleware/errorHandler.js` | `errorHandler` | Global Express error handler |
| `src/middleware/rateLimiter.js` | `rateLimiter` | Rate limiting (express-rate-limit) |

### Environment Variables (`services/gateway/.env`)
| Key | Required | Default | Purpose |
|-----|----------|---------|---------|
| `DATABASE_URL` | ✅ | — | PostgreSQL connection string |
| `JWT_SECRET` | ✅ | — | Access token signing key |
| `REFRESH_TOKEN_SECRET` | ✅ | — | Refresh token signing key |
| `JWT_EXPIRES_IN` | No | `1h` | Access token TTL |
| `REFRESH_TOKEN_EXPIRES_IN` | No | `7d` | Refresh token TTL |
| `SERVICE_PORT` | No | `3001` | Gateway listen port |
| `FRONTEND_URL` | No | `http://localhost:5173` | CORS allowed origin |
| `BCRYPT_ROUNDS` | No | `12` | Password hash cost |
| `ADMIN_EMAIL_DOMAIN` | No | `@axymix.com` | Domain that grants admin role |

---

## Database Schema (`database/init/schema.sql`)

### Tables
| Table | Primary Key | Key Columns | Notes |
|-------|-------------|-------------|-------|
| `customers` | `id` (UUID) | `customer_account_number`, `email`, `status` | Account numbers auto-generated as `AXYnnnnnnnn` via DB trigger |
| `services` | `id` (UUID) | `name`, `display_name`, `type`, `status` | `type` ∈ `software\|hardware\|combo` |
| `service_plans` | `id` (UUID) | `service_id`, `price`, `billing_cycle`, `features` (JSONB), `is_popular` | `features` is a JSONB object — parsed by `formatFeatures()` util |
| `customer_subscriptions` | `id` (UUID) | `customer_id`, `service_id`, `plan_id`, `service_account_id`, `status` | `service_account_id` auto-generated via DB trigger; unique per customer+service |
| `service_users` | `id` (UUID) | `customer_id`, `service_id`, `role`, `permissions` (JSONB) | Invited sub-users per service |
| `service_sessions` | `id` (UUID) | `session_token`, `refresh_token`, `expires_at` | JWT session tracking |
| `email_verifications` | `id` (UUID) | `email`, `name`, `code` (6-digit OTP), `chat_token` (128-char hex), `expires_at`, `verified_at` | Pre-chat email verification. Migration: `database/chat-schema.sql` |
| `chat_conversations` | `id` (UUID) | `visitor_name`, `visitor_email`, `customer_id`, `status` ('waiting'/'active'/'closed'), `assigned_to` | One per visitor support session |
| `chat_messages` | `id` (UUID) | `conversation_id`, `sender_type` ('visitor'/'customer'/'staff'), `sender_id`, `sender_name`, `content` | Individual chat messages |
| `staff_channels` | `id` (UUID) | `name`, `channel_type` ('public'/'private'/'direct'), `is_default`, `created_by` | Staff chat channels. Default seeded: #general, #announcements, #bugs, #features |
| `staff_channel_members` | `id` (UUID) | `channel_id`, `staff_id`, `role` ('owner'/'member'), `last_read_at` | Channel membership; drives unread counts |
| `staff_messages` | `id` (UUID) | `channel_id`, `sender_id`, `sender_name`, `content`, `message_type`, `edited_at`, `deleted_at` | Staff chat messages (soft-deleted) |
| `staff_message_files` | `id` (UUID) | `message_id`, `original_name`, `stored_name`, `file_path`, `file_size`, `mime_type` | File attachments on staff messages |
| `staff_tasks` | `id` (UUID) | `task_number` (serial), `title`, `task_type`, `priority`, `status`, `reporter_id`, `due_date`, `tags`, `estimated_hours`, `actual_hours` | Task tracking. `task_type` ∈ bug/feature/task/enhancement/question/documentation |
| `task_assignees` | PK (task_id, staff_id) | `assigned_by`, `assigned_at` | Multiple assignees per task |
| `task_comments` | `id` (UUID) | `task_id`, `author_id`, `author_name`, `content`, `edited_at`, `deleted_at` | Threaded comments (soft-deleted) |
| `task_files` | `id` (UUID) | `task_id`, `comment_id`, `original_name`, `stored_name`, `file_path`, `file_size`, `mime_type` | File attachments. Stored under `services/gateway/uploads/tasks/` |
| `task_activity` | `id` (UUID) | `task_id`, `actor_id`, `actor_name`, `action`, `old_value`, `new_value`, `details` | Full audit trail of every task change |
| `task_watchers` | PK (task_id, staff_id) | `created_at` | Staff watching a task for notifications |
| `audit_log` | `id` (UUID) | `actor_id`, `actor_email`, `action`, `resource`, `resource_id`, `details` (JSONB), `ip_address` | Admin action audit log |

### DB Triggers
- `generate_customer_account_number_trigger` — inserts `AXY` + sequence on `customers`
- `generate_service_account_id_trigger` — inserts service prefix + sequence on `customer_subscriptions`
- `update_*_updated_at` — auto-updates `updated_at` on all main tables

### `service_plans.features` JSONB Shape
```json
{
  "max_vehicles": 50,
  "max_drivers": 100,
  "tracking": "real_time",
  "reports": "advanced",
  "api_access": true,
  "support": "priority",
  "dedicated_account_manager": true
}
```
**Always use `formatFeatures()` (`Website/src/utils/formatFeatures.js`) to display these — never render raw keys.**

---

## Frontend — Website (`Website/`)

### Tech Stack
- React 18, Vite 6, React Router v6
- No state management library — React Context only
- CSS modules (per-component `.css` files)
- Lucide React for icons
- Fonts: Plus Jakarta Sans (hero title), DM Sans, Outfit (body)

### Vite Proxy
All `/api/*` and `/socket.io` requests from the browser are proxied to `http://localhost:3001` by Vite (`vite.config.js`). **The browser never calls port 3001 directly.** CORS is irrelevant in development. The `/socket.io` proxy has `ws: true` for WebSocket support.

### Pages (`src/pages/`)
| File | Route | Auth | Purpose |
|------|-------|------|---------|
| `Home.jsx` | `/` | Public | Landing page — Hero + Services + Features sections |
| `Services.jsx` | `/services` | Public | Services catalogue page |
| `About.jsx` | `/about` | Public | About page |
| `Contact.jsx` | `/contact` | Public | Contact form page |
| `Login.jsx` | `/login` | Public | Login with password strength indicator |
| `Register.jsx` | `/register` | Public | 3-step registration: Account → Personal → Services |
| `admin/AdminChat.jsx` | `/admin/chat` | JWT + Staff | Real-time live chat panel — conversation list + message pane |

### Components (`src/components/`)
| File | Props | Purpose |
|------|-------|---------|
| `Navbar.jsx` | — | Fixed top nav; guest vs auth state; mobile hamburger |
| `Hero.jsx` | — | Landing hero section with floating icons |
| `Services.jsx` | — | Services grid on home page |
| `Features.jsx` | — | Animated stats + feature highlights |
| `Footer.jsx` | — | Site footer |
| `Contact.jsx` | — | Contact form |
| `ServiceCard.jsx` | `service`, `plans[]`, `isSelected`, `selectedPlanId`, `onSelect(planId\|null)` | Plan selection card used in Register step 3 |
| `BrandLogo.jsx` | `className` | SVG brand logo |
| `ProtectedRoute.jsx` | `children` | Wraps routes requiring auth; redirects to `/login` |
| `ChatWidget.jsx` | — | Floating support chat button (bottom-right). States: email_form → otp_verify → chatting. Hidden for staff. |

### Utilities (`src/utils/`)
| File | Exports | Purpose |
|------|---------|---------|
| `passwordStrength.js` | `checkPasswordStrength(password)` → `{score, feedback}`, `STRENGTH_LABELS[]` | Shared by Login + Register. Score 0–5; feedback = missing rules |
| `tokenStorage.js` | `tokenStorage.{getAccessToken, getRefreshToken, setTokens, clearTokens}` | Single abstraction over localStorage. **Never use localStorage directly.** |
| `formatFeatures.js` | `formatFeatures(featuresObject)` → `string[]` | Converts DB JSONB features to human-readable strings for ServiceCard |

### Services (`src/services/`)
| File | Class/Instance | Purpose |
|------|---------------|---------|
| `apiService.js` | `apiService` (singleton) | All HTTP calls to the gateway. Uses `tokenStorage` for auth headers. Base URL from `VITE_API_URL` env or `''` (proxied) |

#### `apiService` Methods
| Method | HTTP | Endpoint | Purpose |
|--------|------|----------|---------|
| `login(email, password)` | POST | `/api/auth/login` | Sets tokens on success |
| `register(userData)` | POST | `/api/auth/register` | Sets tokens on success |
| `logout()` | POST | `/api/auth/logout` | Clears tokens |
| `refreshToken()` | POST | `/api/auth/refresh` | Rotates tokens |
| `verifyToken()` | GET | `/api/auth/verify` | Returns customer object |
| `getCustomerProfile()` | GET | `/api/customers/profile` | — |
| `getCustomerSubscriptions()` | GET | `/api/customers/subscriptions` | — |
| `getServices()` | GET | `/api/services` | Returns services with plans embedded |
| `getServiceDetails(id)` | GET | `/api/services/:id` | — |
| `getServicePlans(id)` | GET | `/api/services/:id/plans` | — |
| `submitLead(data)` | POST | `/api/leads` | Contact form |
| `requestChatOtp(email, name)` | POST | `/api/chat/request-otp` | Send OTP for visitor email verification |
| `verifyChatOtp(email, code)` | POST | `/api/chat/verify-otp` | Verify OTP → returns `{ chatToken }` |
| `getChatConversations(params)` | GET | `/api/chat/conversations` | Admin: list conversations |
| `getChatConversationMessages(id)` | GET | `/api/chat/conversations/:id/messages` | Admin: message history |

### Context (`src/contexts/`)
| File | Exports | State |
|------|---------|-------|
| `AuthContext.jsx` | `AuthProvider`, `useAuth()` | `user`, `isAuthenticated`, `isLoading`, `error`, `subscriptions` + `login`, `register`, `logout`, `loadUser`, `hasServiceAccess(name)`, `getServiceAccountId(name)` |
| `ChatContext.jsx` | `ChatProvider`, `useChat()` | Widget open state, visitor identity, socket connection, messages, typing, admin conversation list. See source for full API. |

---

## Code Quality Standards (Mandatory)

1. **Single Responsibility** — one function, one job. Split if it does more than one thing.
2. **No inline dependencies** — always `require('../db')`, never `new Pool()`. Always `tokenStorage.*`, never `localStorage.*` directly.
3. **DRY** — before writing logic, check `src/utils/`. Constants used twice become named exports.
4. **Self-documenting names** — if you need a comment to explain a variable, rename it.
5. **Defensive** — every API response may be `null`. Every `req.customer` access needs a null check. Every `try/catch` must log and return a structured error.
6. **No hardcoded strings** — ports, URLs, keys, domains all live in `config.js` (backend) or `import.meta.env` (frontend).

---

## Debugging Checklist

### Blank page / app not loading
1. Check browser console for red errors
2. `process.env.*` in frontend → should be `import.meta.env.VITE_*`
3. Missing lucide-react icon import → check component imports
4. `apiService` constructor crashes → `tokenStorage` import path correct?

### "Failed to load services" on Register step 3
1. Is gateway running? `curl http://localhost:5173/api/services`
2. Is Vite dev server running with proxy? Check `vite.config.js` has `proxy: { '/api': ... }`
3. DB connected? Run `curl http://localhost:3001/health`

### Auth not working / always redirected to login
1. Check `localStorage` in DevTools → `accessToken` present?
2. Token expired? `tokenStorage.getAccessToken()` → paste into jwt.io
3. `REFRESH_TOKEN_SECRET` missing from `.env`? Gateway throws at startup.

### Registration fails validation
1. `selectedServices.*.planId` must be a real UUID from DB (not `'starter'` string)
2. All `selectedServices` must have both `serviceId` and `planId`

### Gateway won't start
1. Run `cd services/gateway && node -e "require('./src/config')"` — will show which env var is missing
2. Check `services/gateway/.env` exists and has `JWT_SECRET` + `REFRESH_TOKEN_SECRET` + `DATABASE_URL`

---

## Adding New Features

### Add a new API endpoint
1. Add route in `services/gateway/src/routes/<domain>.js`
2. Add controller function in `services/gateway/src/controllers/<domain>Controller.js` — use `db.query()` from `../db`
3. Add `apiService` method in `Website/src/services/apiService.js`
4. **Update this file** — add row to the API Routes table and apiService Methods table

### Add a new service to the catalogue
1. Insert into `services` table in DB
2. Insert plans into `service_plans` table with JSONB `features`
3. Add any new feature keys to `FEATURE_FORMATTERS` in `Website/src/utils/formatFeatures.js`
4. No frontend code changes needed — `getServices` fetches dynamically

### Add a new frontend page
1. Create `Website/src/pages/NewPage.jsx` + `NewPage.css`
2. Add route in `Website/src/App.jsx`
3. Add nav link in `Website/src/components/Navbar.jsx` (`guestLinks` or `userLinks`)
4. If protected, wrap with `<ProtectedRoute>`
5. **Update this file** — add row to the Pages table

### Add a new shared utility
1. Create `Website/src/utils/<utilName>.js` with named exports
2. **Update this file** — add row to the Utilities table

---

## Known Gotchas

- `Footer.???` — empty file with wrong extension in `src/components/`. Ignore it; `Footer.jsx` is the real file.
- `src/Services.jsx` and `src/Features.jsx` at the root of `src/` are stale duplicates — the canonical versions are in `src/components/`.
- `services/gateway/src/controllers/authController-mock.js` and `auth-mock.js` — legacy mock files, not used in production routes.
- Password strength is checked on `Login.jsx` but does NOT block login (only Register blocks weak passwords). This is intentional.
- `customer_subscriptions` has a `UNIQUE(customer_id, service_id)` constraint — a customer can only subscribe to each service once.
