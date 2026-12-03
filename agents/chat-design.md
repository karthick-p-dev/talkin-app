# Chat v2: HLD and LLD (draft for discussion, 2026-12-03)

Status: APPROVED 2026-12-03 (feature list 2a). Open questions settled with Kiro's picks, see section 7.

## 1. Where chat is today

| Part | Today |
|---|---|
| Message | id, conversationId, senderId, type (`text`), body, mediaUrl (unused), sentAt |
| Delivery | app polls `GET /messages?after=<lastId>` every 3 s |
| Read | `ConversationParticipant.lastReadAt`, set by `POST /conversations/{id}/read`; used only for the unread badge |
| Reactions | one per person per message, 5 kinds, `PUT/DELETE /messages/{id}/reaction` |
| Translation | per message, cached, daily limit |
| Screen | date lines, bubbles, long-press reaction bar, composer |

Gaps: no reply, edit, delete, ticks, typing, online status, retry, or older-message paging.

## 2. Feature list

### 2a. In this big task (Chat v2)
| # | Feature | Rule |
|---|---|---|
| 1 | Reply | Quote one earlier message in the same chat. Tap the quote to jump to it. |
| 2 | Reactions | Keep what exists; show who reacted on long-press of the pill. |
| 3 | Edit | Only my own text messages, only within 3 minutes of sending. Shows "edited". |
| 4 | Delete for everyone | Only my own messages, only within 3 minutes. Becomes "This message was deleted" for both. |
| 5 | Delete for me | Any message, any time. Hidden only on my side. |
| 6 | Ticks | Sent (1 grey tick), Delivered (2 grey), Read (2 blue). Only on my messages. |
| 7 | Typing | "Maria is typing..." under the header while she types. |
| 8 | Online / last seen | Header shows "online" or "last seen 5m ago". |
| 9 | Send states | Sending (clock), Failed (red, tap to retry). A message never silently disappears. |
| 10 | Copy | Long-press menu: Copy text. |
| 11 | Older messages | Scroll up loads 30 more at a time. |
| 12 | Long-press menu | One menu: reactions row on top, then Reply, Copy, Edit, Delete (Edit/Delete only when allowed). |
| 13 | Swipe to reply | Swipe a bubble right to reply (phones). |

### 2b. Later (not in this task)
| Feature | Why later |
|---|---|
| Photos, voice notes, files | needs file storage (V2 storage plug) |
| Push notifications | needs Apple and Google push keys |
| Forward, pin, star, search in chat | nice to have |
| Mute chat, report a message | small, can follow |
| Stickers, GIFs, link previews | V2 |
| Disappearing messages | V3 |
| Group chats | V3 (rooms) |

## 3. HLD

```
App (React Native)                     Backend (Spring Boot)
 ChatScreen ── ChatStore ──┬── REST ──► ChatController / MessageService ──► DB
                           └── WS ────► ChatSocket (STOMP over WebSocket) ─┘
                                            │
                                      EventBus (in-process; Redis later)
```

### Real-time: how new things reach the other phone **[decide]**
| Option | Good | Bad |
|---|---|---|
| A. Keep 3 s polling | already works, simple | up to 3 s late, typing and online feel slow, more battery and requests |
| B. WebSocket (STOMP) | instant messages, ticks, typing, online | new server part; needs reconnect logic |
| C. Server-Sent Events | simpler than WS, one-way | typing still needs REST calls; weaker on React Native |

**Recommendation: B, with polling kept as the fallback** when the socket is down. REST stays the way to send, edit and delete (simple to test and retry); the socket only pushes events to the other side. One server for now, so the event bus is in-process; Redis pub/sub plugs in when there are two servers.

### Event types pushed over the socket
`message.new`, `message.edited`, `message.deleted`, `reaction.changed`, `receipt.delivered`, `receipt.read`, `typing`, `presence`.

### Ticks: how each state is reached
| State | When |
|---|---|
| Sending | app shows it before the server answers |
| Sent | server saved it (POST returned) |
| Delivered | the other person's app received it (socket or poll) and called `delivered` |
| Read | the other person had that chat open and on screen (`read`) |

Delivered and read are stored per conversation as "up to message id N", not per message. That is one row update per chat, not one per message.

## 4. LLD

### 4a. Data model changes
**Message** (add):
| Column | Type | Note |
|---|---|---|
| reply_to_id | bigint null | message in the same conversation |
| edited_at | timestamp null | set on edit |
| deleted_at | timestamp null | delete for everyone; body cleared to null |
| client_id | varchar(36) | id made by the app, for safe retry (no double send) |

**MessageHidden** (new, delete for me): message_id, user_id, hidden_at. Primary key (message_id, user_id).

**ConversationParticipant** (add): `delivered_up_to` bigint, `read_up_to` bigint (replace lastReadAt with read_up_to; keep lastReadAt until the app moves over).

**User** (add): `last_seen_at` timestamp; `show_read_receipts` boolean default true **[decide]**.

Indexes: (conversation_id, id) on Message already serves paging and `after`.

### 4b. Rules (server enforces, app only mirrors)
| Rule | Detail | Error |
|---|---|---|
| Edit window | sender only, `now - sentAt <= 3 min`, text only, not deleted | 403 EDIT_WINDOW_CLOSED |
| Delete for everyone | sender only, `<= 3 min` | 403 DELETE_WINDOW_CLOSED |
| Delete for me | any participant, any time | - |
| Edit length | 1..4000 chars, same as send | 400 |
| Reply target | same conversation, not hidden for me | 400 INVALID_REPLY |
| Reply to deleted | allowed; quote shows "This message was deleted" | - |
| Blocked | no send, edit, react, typing | 403 BLOCKED |
| Duplicate send | same client_id in the same chat returns the first message | 200 |
| Translation cache | edit clears that message's cached translations | - |

The 3 minutes are counted on the server clock from `sentAt`. The app hides Edit/Delete-for-everyone after 3 minutes and the server double-checks.

### 4c. REST API
| Method | Path | Body / query | Returns |
|---|---|---|---|
| POST | /api/conversations/{id}/messages | {body, replyToId?, clientId} | message |
| GET | /api/conversations/{id}/messages | ?after=, ?before=, ?limit=30 | messages (newest last), each with replyTo summary, editedAt, deleted, reactions, my status |
| PATCH | /api/messages/{id} | {body} | message |
| DELETE | /api/messages/{id}?for=everyone | - | 204 |
| DELETE | /api/messages/{id}?for=me | - | 204 |
| POST | /api/conversations/{id}/delivered | {upToId} | 204 |
| POST | /api/conversations/{id}/read | {upToId} | 204 (replaces today's read call) |
| POST | /api/conversations/{id}/typing | {typing: true/false} | 204 (fallback when no socket) |
| GET | /api/users/{id}/presence | - | {online, lastSeenAt} |

Message JSON adds: `replyTo: {id, senderId, senderName, body (first 100 chars) or deleted:true}`, `editedAt`, `deleted`, `status` (`sent|delivered|read`, only on my own messages), `canEdit`, `canDelete` (server says if the 3 minutes are still open).

### 4d. WebSocket
- Endpoint `/ws`, STOMP. Auth: the same JWT, sent in the CONNECT frame header. Invalid token closes the socket.
- Each user subscribes to `/user/queue/events`. The server sends only events for chats that user is in.
- Presence: online while at least one socket is open; `last_seen_at` set when the last one closes. Typing events expire after 5 s if no update.
- Heartbeat 20 s. App reconnects with back-off (1, 2, 4, 8, max 30 s) and, after reconnect, fetches `?after=<lastId>` to catch up.

### 4e. App side
| Part | Job |
|---|---|
| `api/chats.ts` | the REST calls above |
| `realtime/socket.ts` | connect, reconnect, route events; a plug so polling can stand in |
| `features/chat/chatStore.ts` | one store per open chat: messages, pending sends, ticks, typing; applies events in order |
| `ChatScreen` | list (inverted, paged), composer with reply bar, edit mode |
| `MessageBubble` | quote block, "edited", deleted text, tick icons, reaction pills |
| `MessageMenu` | long-press menu: reactions row, Reply, Copy, Edit, Delete |
| `DeleteSheet` | "Delete for everyone" (only within 3 min) and "Delete for me" |

Edit mode: the composer fills with the text, shows "Editing" with a cancel X, and Send saves. A small countdown is not shown; Edit just disappears from the menu after 3 minutes.

## 5. Tests and walk-through (done-when for the big task)
- Backend integration tests for every rule in 4b, including the 3-minute window with a fixed clock, and socket auth.
- App unit tests for the store (pending, failed, retry, edit, delete, events out of order).
- Browser walk with two tabs (Karthick and Maria): reply, react, edit within 3 min, Edit gone after 3 min, delete for everyone, delete for me, ticks go sent -> delivered -> read, typing shows, online and last seen, offline send fails then retries.

## 6. Open questions **[decide]**
1. Real-time: WebSocket now (recommended) or keep polling?
2. Read receipts: can a user turn them off (then they also cannot see others' read ticks, like WhatsApp)?
3. Last seen: show to everyone, only to people I follow, or nobody? Or a setting?
4. Delete for everyone after 3 minutes: blocked, or should "Delete for me" still be offered (recommended: yes)?
5. One big task, or split backend and app so they can run in parallel (recommended: 3 tasks: backend REST and rules, backend socket, app)?

## 7. Decisions (2026-12-03)
1. Real-time: WebSocket (STOMP) now, 3 s polling kept as fallback.
2. Read receipts: a setting, on by default. Off means others do not get blue ticks from me, and I do not see blue ticks from others (WhatsApp rule). Delivered ticks always work.
3. Last seen: a setting "Everyone / People I follow / Nobody", default Everyone. Nobody also hides mine from me seeing theirs? No: only hides mine. Online dot follows the same setting.
4. After 3 minutes: Edit and Delete for everyone disappear; Delete for me always stays.
5. Split into 3 tasks: 49 backend REST and rules, then 50 backend WebSocket and 51 app in parallel.
