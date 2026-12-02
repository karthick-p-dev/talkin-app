# High-Level Design (HLD)

## What we are building

A language-exchange chat app. Two people who speak different languages find each other,
chat, and each message is translated into the other person's language automatically.
Monetised with coins, gifts, and VIP subscriptions.

---

## System context

```
┌─────────────────────────────────────────────────────────┐
│                      Users                              │
│          (iOS / Android / React Native)                 │
└───────────────────────┬─────────────────────────────────┘
                        │ HTTPS + JWT
                        ▼
┌─────────────────────────────────────────────────────────┐
│               Talkin Backend (Spring Boot)              │
│   users │ auth │ chat │ matching │ wallet │ rooms       │
└──┬──────┬───────────────────────────────────────────────┘
   │      │
   │      ├──► Postgres 16     (all core data)
   │      ├──► Redis 7         (online status, match queue)
   │      ├──► S3 + CDN        (avatars, voice msgs, images)
   │      ├──► Translation API (Google / DeepL / AWS — V2)
   │      └──► Voice service   (Agora / LiveKit — V2)
   │
   └──► Admin Panel (React web — V2)
```

---

## Modules and what they own

| Module | Job | Key data |
|---|---|---|
| **users** | Sign-up, profile, follow, block, search, report | users, follows, blocks, reports |
| **auth** | Login, JWT issue and verify | reads users table |
| **chat** | 1-to-1 messages, conversations, translation | conversations, messages, translation_cache |
| **matching** | Find / Say Hi queue, online presence | Redis keys |
| **wallet** | Coin ledger, gifts, VIP | wallet_ledger, gifts |
| **rooms** | Party voice rooms (V3 only) | rooms, room_participants |

Each module owns its own Java package. No module reads another module's repository directly — only through its public service interface.

---

## Data flow: sending a message

```
User A types a message
  │
  ▼
POST /api/conversations/{id}/messages
  │
  ├── auth filter: verify JWT → extract userId
  ├── check: is userId a participant?  → 403 if not
  ├── save Message row (body, sender_id, sent_at)
  ├── async: request translation for User B's language
  │     └── check translation_cache first
  │           hit  → return cached text
  │           miss → call provider → save to cache → return
  └── return 201 {messageId, body, sent_at}
```

---

## Data flow: matching (V2)

```
User opens Find tab
  │
  ▼
PUT /api/presence/online   → Redis: set user:{id}:online = 1, TTL 60s
  │
  ▼
GET /api/matching/next
  │
  ├── read Redis match queue
  ├── filter: native_lang = other's learning_lang (and vice versa)
  ├── filter: not blocked by or blocking this user
  └── return candidate profile or 204 (no match yet)
```

---

## Auth design

```
Sign-up  →  BCrypt(password, cost=12)  →  store hash
Login    →  BCrypt.verify  →  sign JWT (HS256, 24h)
Request  →  Bearer token  →  JwtFilter  →  SecurityContext
```

JWT carries: `sub` (userId), `iat`, `exp`. Nothing else. No roles in MVP.

---

## Wallet design (ledger-first)

Every coin movement is one row. No balance column — balance is always computed as `SUM(amount)` over the ledger for that user.

```
wallet_ledger
  id          bigserial PK
  user_id     bigint FK
  amount      integer        -- positive = credit, negative = debit
  reason      varchar(50)    -- 'purchase', 'gift_sent', 'gift_received', 'daily_bonus'
  ref_id      varchar(100)   -- Apple/Google transaction id or gift id
  created_at  timestamptz
```

This means: no double-spend bugs, full audit trail, easy refund, Apple/Google webhook idempotency by `ref_id`.

---

## Translation cost control

```
GET /api/messages/{id}/translation?lang=xx
  │
  ├── check translation_cache  → return if hit (free)
  ├── check daily_usage[userId] in Redis  → 403 if over cap
  ├── call translation provider  → $0.00002 / char approx
  ├── save to translation_cache
  └── increment daily_usage[userId]
```

Cap = decided by Karthick (Q7, open). Default: 10,000 chars/day per user.

---

## Deployment (target)

```
Dev now:    Cloud Desktop, H2 in tests, Postgres+Redis in Docker
MVP launch: single VM or small EC2, real Postgres RDS, Redis ElastiCache
V2+:        split services only when one module's traffic demands it
```

---

## What HLD does NOT decide

LLD decides: exact class names, method signatures, error codes, DB column types,
index definitions, Spring annotation choices, test structure.
