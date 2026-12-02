# Architecture

## Request flow (MVP)

```
Mobile app (React Native)
        │  HTTPS + JWT
        ▼
Spring Boot backend  ──► Postgres 16   (users, messages, follows, reports)
        │
        ├──► Redis 7       (online status, match queue)
        │
        └──► Translation   (stubbed in MVP, real provider in V2)
```

---

## Auth flow

```
POST /api/users/signup
  → BCrypt hash password
  → save User row
  → return 201 {id, username, email}

POST /api/auth/login
  → look up User by username
  → BCrypt verify password
  → sign JWT (HS256, secret from TALKIN_JWT_SECRET env var)
  → return 200 {token}

Every protected endpoint
  → read Authorization: Bearer <token>
  → verify JWT signature + expiry
  → put userId in request context
```

---

## Database tables (MVP target)

```
users
  id            bigserial PK
  username      varchar(50)   UNIQUE NOT NULL
  email         varchar(254)  UNIQUE NOT NULL
  password_hash text          NOT NULL
  display_name  varchar(100)
  native_lang   varchar(10)   -- BCP-47 code e.g. "ta", "en"
  learning_lang varchar(10)
  created_at    timestamptz   DEFAULT now()

follows
  follower_id   bigint FK → users.id
  followed_id   bigint FK → users.id
  created_at    timestamptz
  PRIMARY KEY (follower_id, followed_id)

blocks
  blocker_id    bigint FK → users.id
  blocked_id    bigint FK → users.id
  PRIMARY KEY (blocker_id, blocked_id)

reports
  id            bigserial PK
  reporter_id   bigint FK → users.id
  reported_id   bigint FK → users.id
  reason        text
  created_at    timestamptz

conversations
  id            bigserial PK
  created_at    timestamptz

conversation_participants
  conversation_id  bigint FK → conversations.id
  user_id          bigint FK → users.id
  PRIMARY KEY (conversation_id, user_id)

messages
  id              bigserial PK
  conversation_id bigint FK → conversations.id
  sender_id       bigint FK → users.id
  body            text NOT NULL
  sent_at         timestamptz DEFAULT now()

translation_cache
  message_id  bigint FK → messages.id
  lang        varchar(10)
  translated  text NOT NULL
  PRIMARY KEY (message_id, lang)
```

---

## Module responsibilities

| Module | Owns | Does NOT own |
|--------|------|-------------|
| users | User entity, signup, profile, follow, block, search, report | auth tokens |
| auth | JWT issue and validation, login | user storage |
| chat | Conversation, Message entities, send/fetch, translation | user identity |
| matching | Redis match queue, Say Hi | chat |
| wallet | Coin ledger, every coin movement as a row | billing |
| rooms | Party voice rooms (V3) | everything else |

---

## Test strategy

Every task ships with tests. No task is done without them.

| Test type | When | Tool |
|-----------|------|------|
| Integration test | endpoint behaviour, 2xx / 4xx, DB side effects | Spring MockMvc + H2 |
| Repository test | data model saves and loads correctly | Spring DataJpaTest + H2 |
| Unit test | pure logic (e.g. translation cache) | JUnit 5 |

Rule: `mvn -B verify` must pass on every branch before it goes to review.
New tests must not break existing ones. `@DirtiesContext` isolates state between tests.

---

## What is NOT in MVP

- Real Postgres in tests (H2 in-mem is enough for now)
- WebSocket / real-time push (polling or long-poll first)
- S3 / media uploads
- Push notifications
- Admin panel
- Any Version 2 or 3 feature

---

## Open decisions

See questions.md for items that need Karthick's answer.
