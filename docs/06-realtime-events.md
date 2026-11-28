# 06 – Realtime Events (Socket.IO)

## 1. Connection
```js
io(SOCKET_URL, { auth: { token: accessToken }, transports: ['websocket'] })
```
Server middleware: verify JWT → load user → ensure `isActive`, company active → attach `socket.data = { userId, companyId, role }` → auto-join `user:{userId}` and `company:{companyId}`. Invalid ⇒ `connect_error` (`UNAUTHENTICATED`).
Token refresh: client emits `auth:refresh { token }`; server re-validates, otherwise disconnects.

## 2. Rooms
| Room | Members | Used for |
|---|---|---|
| `user:{userId}` | that user's sockets | notifications, direct signals |
| `company:{companyId}` | all online users in tenant | presence |
| `project:{projectId}` | members viewing project | board events |
| `conversation:{id}` | participants | chat |

Joins are authorized server-side; clients cannot join arbitrary rooms.

## 3. Ack Format
All client→server events use acks: `{ ok: true, data }` or `{ ok: false, error: { code, message } }`.

## 4. Chat Events
| Direction | Event | Payload | Notes |
|---|---|---|---|
| C→S | `conversation:join` | `{conversationId}` | auth check on participation |
| C→S | `conversation:leave` | `{conversationId}` | |
| C→S | `message:send` | `{conversationId, body?, attachmentIds?, clientMessageId, replyTo?}` | persists then emits; idempotent via `clientMessageId` |
| S→C | `message:new` | message object | to `conversation:{id}`; offline participants get notification |
| C→S | `message:edit` / `message:delete` | `{messageId, body?}` | author only |
| S→C | `message:updated` / `message:deleted` | `{messageId, …}` | |
| C→S | `typing:start` / `typing:stop` | `{conversationId}` | throttled; server auto-expires after 5 s |
| S→C | `typing` | `{conversationId, userId, isTyping}` | excludes sender |
| C→S | `message:delivered` | `{conversationId, messageId}` | |
| C→S | `message:read` | `{conversationId, lastReadMessageId}` | updates participant read pointer |
| S→C | `message:receipt` | `{conversationId, userId, lastReadMessageId, at}` | |
| S→C | `conversation:updated` | conversation summary | rename, members, last message |
| S→C | `unread:update` | `{conversationId, count}` | to `user:{id}` |

## 5. Presence
| Direction | Event | Payload |
|---|---|---|
| S→C | `presence:snapshot` | `{onlineUserIds: []}` on connect |
| S→C | `presence:update` | `{userId, status: 'online'|'offline', lastSeenAt}` (to `company:`) |
| C→S | `presence:heartbeat` | every 25 s (idle detection optional `away`) |

User is offline when last socket disconnects (grace 10 s for reloads); `users.lastSeenAt` persisted.

## 6. Notifications
| Direction | Event | Payload |
|---|---|---|
| S→C | `notification:new` | notification object (to `user:{id}`) |
| S→C | `notification:count` | `{unread}` |

## 7. Board / Project Events
| Direction | Event | Payload |
|---|---|---|
| C→S | `project:join` / `project:leave` | `{projectId}` (membership checked) |
| S→C | `task:created` | task |
| S→C | `task:updated` | `{taskId, changes, updatedBy}` |
| S→C | `task:moved` | `{taskId, status, position, updatedBy}` |
| S→C | `task:deleted` | `{taskId}` |
| S→C | `comment:new` | comment |
| S→C | `project:updated` | `{projectId, changes}` incl. progress |
| S→C | `member:added` / `member:removed` | `{projectId, userId}` |

Board events originate from REST mutations (single write path); services publish through an event emitter → socket layer so REST remains the source of truth.

## 8. Reliability & Limits
- Persist then emit; clients de-duplicate by `_id`/`clientMessageId`.
- On reconnect: client re-joins rooms, fetches `GET /conversations/:id/messages?after=<lastId>` and refetches board queries.
- Rate limit: 20 `message:send` / 10 s per socket; typing events 2/s; payload ≤ 64 KB.
- Server disconnects users upon deactivation, role change, company suspension, or logout-all (via `tokenVersion` check / `user:{id}` kill signal).
- Multi-instance: Redis adapter; presence in Redis sets with TTL.
