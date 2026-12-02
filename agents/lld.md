# Low-Level Design (LLD)

## Package structure

```
com.talkin
  TalkinApplication.java          -- Spring Boot entry point

  users/
    User.java                     -- @Entity
    UserRepository.java           -- JpaRepository
    SignupRequest.java             -- record
    SignupResponse.java            -- record
    UserService.java
    UserController.java           -- POST /api/users/signup
    ProfileRequest.java           -- record (PUT /api/users/me)
    ProfileResponse.java          -- record
    DuplicateUsernameException.java

  auth/
    LoginRequest.java             -- record
    LoginResponse.java            -- record (token)
    AuthService.java
    AuthController.java           -- POST /api/auth/login
    JwtUtil.java                  -- sign + verify
    JwtFilter.java                -- OncePerRequestFilter
    InvalidCredentialsException.java

  chat/
    Conversation.java             -- @Entity
    ConversationParticipant.java  -- @Entity (join table)
    Message.java                  -- @Entity
    TranslationCache.java         -- @Entity
    ConversationRepository.java
    MessageRepository.java
    TranslationCacheRepository.java
    ChatService.java
    ChatController.java           -- /api/conversations/**
    TranslationProvider.java      -- interface (stubbed in MVP)
    StubTranslationProvider.java  -- returns "[translated] " + original

  matching/
    PresenceService.java          -- Redis online/offline
    MatchService.java             -- find next candidate
    MatchController.java          -- /api/matching/**

  wallet/
    WalletLedgerEntry.java        -- @Entity
    WalletLedgerRepository.java
    WalletService.java            -- getBalance(), credit(), debit()
    WalletController.java         -- /api/wallet/**

  rooms/
    RoomsModule.java              -- placeholder (V3)
```

---

## Database schema (full, with types and indexes)

### users
```sql
CREATE TABLE users (
  id            BIGSERIAL PRIMARY KEY,
  username      VARCHAR(50)  NOT NULL,
  email         VARCHAR(254) NOT NULL,
  password_hash TEXT         NOT NULL,
  display_name  VARCHAR(100),
  native_lang   VARCHAR(10),   -- BCP-47: "ta", "en", "hi"
  learning_lang VARCHAR(10),
  country       VARCHAR(2),    -- ISO 3166-1 code the user picked (Q4)
  detected_country VARCHAR(2), -- from IP via GeoLocationProvider (Q4); IP itself is never stored
  detected_region  VARCHAR(80),-- state/region from IP e.g. "Tamil Nadu" (Q4)
  location_updated_at TIMESTAMPTZ,
  intro         VARCHAR(300),  -- (Q4)
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT uq_users_username UNIQUE (username),
  CONSTRAINT uq_users_email    UNIQUE (email)
);
CREATE INDEX idx_users_username ON users (username);
```

### follows
```sql
CREATE TABLE follows (
  follower_id BIGINT NOT NULL REFERENCES users(id),
  followed_id BIGINT NOT NULL REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, followed_id),
  CONSTRAINT no_self_follow CHECK (follower_id <> followed_id)
);
CREATE INDEX idx_follows_followed ON follows (followed_id);
```

### blocks
```sql
CREATE TABLE blocks (
  blocker_id BIGINT NOT NULL REFERENCES users(id),
  blocked_id BIGINT NOT NULL REFERENCES users(id),
  PRIMARY KEY (blocker_id, blocked_id)
);
```

### reports
```sql
CREATE TABLE reports (
  id          BIGSERIAL PRIMARY KEY,
  reporter_id BIGINT NOT NULL REFERENCES users(id),
  reported_id BIGINT NOT NULL REFERENCES users(id),
  reason      TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### conversations
```sql
CREATE TABLE conversations (
  id         BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### conversation_participants
```sql
CREATE TABLE conversation_participants (
  conversation_id BIGINT NOT NULL REFERENCES conversations(id),
  user_id         BIGINT NOT NULL REFERENCES users(id),
  PRIMARY KEY (conversation_id, user_id)
);
CREATE INDEX idx_cp_user ON conversation_participants (user_id);
```

### messages
```sql
CREATE TABLE messages (
  id              BIGSERIAL PRIMARY KEY,
  conversation_id BIGINT NOT NULL REFERENCES conversations(id),
  sender_id       BIGINT NOT NULL REFERENCES users(id),
  body            TEXT   NOT NULL,
  sent_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_messages_conversation ON messages (conversation_id, sent_at DESC);
```

### translation_cache
```sql
CREATE TABLE translation_cache (
  message_id BIGINT      NOT NULL REFERENCES messages(id),
  lang       VARCHAR(10) NOT NULL,
  translated TEXT        NOT NULL,
  PRIMARY KEY (message_id, lang)
);
```

### wallet_ledger
```sql
CREATE TABLE wallet_ledger (
  id         BIGSERIAL    PRIMARY KEY,
  user_id    BIGINT       NOT NULL REFERENCES users(id),
  amount     INTEGER      NOT NULL,  -- positive = credit, negative = debit
  reason     VARCHAR(50)  NOT NULL,  -- 'purchase','gift_sent','gift_received','daily_bonus'
  ref_id     VARCHAR(100),           -- Apple/Google tx id; UNIQUE per reason for idempotency
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_wallet_user ON wallet_ledger (user_id, created_at DESC);
```

---

## API surface (MVP)

| Method | Path | Auth | Returns | Error codes |
|---|---|---|---|---|
| POST | /api/users/signup | none | 201 {id,username,email} | 409 duplicate username |
| POST | /api/auth/login | none | 200 {token} | 401 wrong credentials |
| GET  | /api/users/me | JWT | 200 profile | 401 |
| PUT  | /api/users/me | JWT | 200 profile | 401 |
| GET  | /api/users/search?q= | JWT | 200 [{id,username,display_name}] | 401 |
| POST | /api/users/{id}/follow | JWT | 200 | 400 self-follow, 401 |
| DELETE | /api/users/{id}/follow | JWT | 200 | 401 |
| POST | /api/users/{id}/block | JWT | 200 | 401 |
| POST | /api/users/{id}/report | JWT | 201 | 401 |
| GET  | /api/conversations | JWT | 200 [{id,other_user,last_message}] | 401 |
| POST | /api/conversations | JWT | 201 {id} | 401 |
| GET  | /api/conversations/{id}/messages | JWT | 200 [{id,body,sender_id,sent_at}] | 401, 403 |
| POST | /api/conversations/{id}/messages | JWT | 201 {id,body,sent_at} | 401, 403 |
| GET  | /api/messages/{id}/translation?lang= | JWT | 200 {translated} | 401, 403, 429 over cap |

---

## Key class designs

### JwtFilter (auth)
```
OncePerRequestFilter
  doFilterInternal(request, response, chain)
    header = request.getHeader("Authorization")
    if header starts with "Bearer ":
      token = header.substring(7)
      userId = jwtUtil.verify(token)   -- throws if invalid/expired
      auth = UsernamePasswordAuthToken(userId, null, [])
      SecurityContextHolder.set(auth)
    chain.doFilter(...)
```

### ChatService.sendMessage
```
sendMessage(conversationId, senderId, body)
  1. load conversation — 404 if missing
  2. check senderId in participants — throw AccessDeniedException if not
  3. check senderId not blocked by any participant
  4. save new Message
  5. return MessageResponse
```

### WalletService.debit (atomic)
```
@Transactional
debit(userId, amount, reason, refId)
  if refId not null and already exists in ledger → return existing entry (idempotent)
  balance = SUM(amount) FROM wallet_ledger WHERE user_id = userId
  if balance < amount → throw InsufficientCoinsException
  save WalletLedgerEntry(userId, -amount, reason, refId)
```

### TranslationProvider interface
```java
public interface TranslationProvider {
    String translate(String text, String targetLang);
}
// MVP: StubTranslationProvider returns "[" + targetLang + "] " + text
// V2:  GoogleTranslationProvider, DeepLTranslationProvider, etc.
```

---

## Error response shape (all endpoints)

```json
{
  "error": "human-readable message",
  "code":  "MACHINE_CODE"
}
```

Codes used:

| Code | HTTP | Meaning |
|---|---|---|
| DUPLICATE_USERNAME | 409 | username already taken |
| INVALID_CREDENTIALS | 401 | wrong username or password |
| ACCESS_DENIED | 403 | not a conversation participant |
| SELF_FOLLOW | 400 | cannot follow yourself |
| TRANSLATION_CAP | 429 | daily translation limit reached |
| INSUFFICIENT_COINS | 402 | wallet balance too low |

---

## Security decisions

- Passwords: BCrypt, cost factor 12 (not default 10).
- JWT: HS256, secret from `TALKIN_JWT_SECRET` env var, 24h expiry.
- No password stored in logs, responses, or commit messages.
- Blocked user's messages → 403 before saving.
- Translation cap enforced server-side, not client-side.

---

## What is deferred to V2

- Flyway migrations (H2 auto DDL is fine for MVP; real migrations before RDS)
- WebSocket / real-time push
- S3 avatar upload
- Push notifications
- Voice calls
- Admin panel
- Pagination (all list endpoints return max 20 results for now)
