# Entity Design — All releases

Every entity, every field, every provider interface.
Covers all 20 wireframe screens across MVP, V2, V3.

---

## Core principle: pluggable providers

Every external service is an interface. The app never talks to Google, Agora,
or Apple directly — it talks to a provider. You swap the provider without
touching the rest of the code.

```
AuthProvider          → GoogleAuthProvider, MetaAuthProvider, EmailPasswordAuthProvider
TranslationProvider   → StubTranslationProvider, GoogleTranslationProvider, DeepLTranslationProvider
VoiceProvider         → AgoraVoiceProvider, LiveKitVoiceProvider, TwilioVoiceProvider
StorageProvider       → S3StorageProvider, LocalStorageProvider (dev)
NotificationProvider  → FirebaseNotificationProvider, ApnsNotificationProvider
PaymentProvider       → AppleBillingProvider, GoogleBillingProvider
ModerationProvider    → StubModerationProvider, OpenAIModerationProvider
GeoLocationProvider   → StubGeoLocationProvider, MaxMindGeoLocationProvider (offline DB), IpInfoGeoLocationProvider
AvatarProvider        → InitialsAvatarProvider (MVP), UploadedAvatarProvider (V2, uses StorageProvider)
```

---

## Module → Entity map

| Module | Entities |
|---|---|
| users | User, UserAuth, Follow, Block, Report, Visitor |
| chat | Conversation, ConversationParticipant, Message, TranslationCache |
| matching | (Redis-only in MVP; MatchRequest entity in V2) |
| moments | Moment, MomentLike, MomentComment |
| wallet | WalletLedger, Gift, GiftItem |
| rooms | Room, RoomParticipant, RoomMessage |
| vip | VipSubscription |
| social | CpSlot, BestieSlot |
| notifications | Notification |

---

## Entity: User

The central entity. Everything else hangs off it.

```
users
  id               BIGSERIAL PK
  username         VARCHAR(50)   UNIQUE NOT NULL
  email            VARCHAR(254)  UNIQUE           -- nullable: OAuth users may not have email
  password_hash    TEXT                           -- nullable: OAuth users have no password
  display_name     VARCHAR(100)
  gender           VARCHAR(20)                    -- from wireframe screen 1
  birth_year       SMALLINT
  country          VARCHAR(2)                     -- ISO 3166-1 code the user picked (wireframe screen 1)
  detected_country VARCHAR(2)                     -- from IP, via GeoLocationProvider; never the IP itself
  detected_region  VARCHAR(80)                    -- state/region from IP e.g. "Tamil Nadu"
  location_updated_at TIMESTAMPTZ
  native_lang      VARCHAR(10)                    -- BCP-47 e.g. "ta"
  learning_langs   VARCHAR(100)                   -- comma-separated BCP-47 codes
  interests        VARCHAR(300)                   -- comma-separated tags
  intro            VARCHAR(300)                   -- short bio (wireframe screen 2)
  avatar_url       TEXT                           -- S3 key / CDN URL
  is_vip           BOOLEAN       DEFAULT false
  profile_complete SMALLINT      DEFAULT 0        -- 0–100, shown as "60% complete"
  created_at       TIMESTAMPTZ   DEFAULT now()
  updated_at       TIMESTAMPTZ   DEFAULT now()
```

---

## Entity: UserAuth

Stores one row per auth method per user. This is what makes auth pluggable —
the User table has no password_hash itself; auth lives here.

```
user_auth
  id           BIGSERIAL PK
  user_id      BIGINT  NOT NULL  FK → users.id
  provider     VARCHAR(30) NOT NULL   -- 'google', 'meta', 'email'
  provider_id  VARCHAR(255) NOT NULL  -- Google sub, Meta id, or email address
  secret_hash  TEXT                   -- BCrypt hash for 'email' provider only; null for OAuth
  created_at   TIMESTAMPTZ DEFAULT now()
  UNIQUE (provider, provider_id)
```

Flow:
```
Google login
  → verify Google ID token → get sub + email
  → find UserAuth WHERE provider='google' AND provider_id=sub
      found  → load user → issue JWT
      not found → create User + UserAuth → issue JWT

Email login
  → find UserAuth WHERE provider='email' AND provider_id=email
  → BCrypt.verify(password, secret_hash)
  → issue JWT
```

---

## Entity: Follow

```
follows
  follower_id  BIGINT FK → users.id
  followed_id  BIGINT FK → users.id
  created_at   TIMESTAMPTZ DEFAULT now()
  PK (follower_id, followed_id)
  CHECK follower_id <> followed_id
```

---

## Entity: Block

```
blocks
  blocker_id  BIGINT FK → users.id
  blocked_id  BIGINT FK → users.id
  created_at  TIMESTAMPTZ DEFAULT now()
  PK (blocker_id, blocked_id)
```

---

## Entity: Report

```
reports
  id           BIGSERIAL PK
  reporter_id  BIGINT FK → users.id
  reported_id  BIGINT FK → users.id
  reason       VARCHAR(50)   -- 'spam','harassment','inappropriate','underage','other'
  detail       TEXT          -- optional free text
  status       VARCHAR(20)   DEFAULT 'open'   -- 'open','reviewed','dismissed'
  created_at   TIMESTAMPTZ DEFAULT now()
```

---

## Entity: Visitor

Who viewed your profile. Shown on the visitors list (wireframe screen 14).
VIP feature: free users see count only; VIP users see names.

```
visitors
  id          BIGSERIAL PK
  profile_id  BIGINT FK → users.id  -- whose profile was viewed
  visitor_id  BIGINT FK → users.id  -- who viewed it
  visited_at  TIMESTAMPTZ DEFAULT now()
  INDEX (profile_id, visited_at DESC)
```

---

## Entity: Conversation

One-to-one chat between two users.

```
conversations
  id          BIGSERIAL PK
  created_at  TIMESTAMPTZ DEFAULT now()
```

---

## Entity: ConversationParticipant

```
conversation_participants
  conversation_id  BIGINT FK → conversations.id
  user_id          BIGINT FK → users.id
  PK (conversation_id, user_id)
  INDEX (user_id)
```

---

## Entity: Message

```
messages
  id               BIGSERIAL PK
  conversation_id  BIGINT FK → conversations.id
  sender_id        BIGINT FK → users.id
  type             VARCHAR(20) DEFAULT 'text'  -- 'text','image','voice','gift'
  body             TEXT        -- text content; null for image/voice
  media_url        TEXT        -- S3 key for image/voice messages (V2)
  sent_at          TIMESTAMPTZ DEFAULT now()
  INDEX (conversation_id, sent_at DESC)
```

---

## Entity: TranslationCache

```
translation_cache
  message_id  BIGINT FK → messages.id
  lang        VARCHAR(10)
  translated  TEXT NOT NULL
  PK (message_id, lang)
```

---

## Entity: Moment

Post on the Moments feed (wireframe screen 13).

```
moments
  id          BIGSERIAL PK
  user_id     BIGINT FK → users.id
  type        VARCHAR(20) DEFAULT 'text'   -- 'text','image','video'
  body        TEXT
  media_url   TEXT
  like_count  INTEGER DEFAULT 0
  created_at  TIMESTAMPTZ DEFAULT now()
  INDEX (user_id, created_at DESC)
  INDEX (created_at DESC)   -- global feed
```

---

## Entity: MomentLike

```
moment_likes
  moment_id  BIGINT FK → moments.id
  user_id    BIGINT FK → users.id
  created_at TIMESTAMPTZ DEFAULT now()
  PK (moment_id, user_id)
```

---

## Entity: MomentComment

```
moment_comments
  id          BIGSERIAL PK
  moment_id   BIGINT FK → moments.id
  user_id     BIGINT FK → users.id
  body        TEXT NOT NULL
  created_at  TIMESTAMPTZ DEFAULT now()
```

---

## Entity: WalletLedger

Every coin movement. Balance = SUM(amount) for user. Never a balance column.

```
wallet_ledger
  id          BIGSERIAL PK
  user_id     BIGINT FK → users.id
  amount      INTEGER NOT NULL   -- positive = credit, negative = debit
  reason      VARCHAR(50)        -- 'purchase','gift_sent','gift_received','daily_bonus','refund'
  ref_id      VARCHAR(100)       -- Apple/Google tx id for idempotency; null for free credits
  created_at  TIMESTAMPTZ DEFAULT now()
  UNIQUE (reason, ref_id) WHERE ref_id IS NOT NULL
  INDEX (user_id, created_at DESC)
```

---

## Entity: GiftItem

Catalogue of available gifts (rose, cake, diamond from wireframe screen 17).

```
gift_items
  id          BIGSERIAL PK
  name        VARCHAR(50) NOT NULL
  emoji       VARCHAR(10)
  coin_cost   INTEGER     NOT NULL
  is_active   BOOLEAN     DEFAULT true
```

---

## Entity: Gift

A gift sent from one user to another.

```
gifts
  id            BIGSERIAL PK
  gift_item_id  BIGINT FK → gift_items.id
  sender_id     BIGINT FK → users.id
  receiver_id   BIGINT FK → users.id
  context       VARCHAR(20)   -- 'chat','room','profile'
  context_id    BIGINT        -- conversation_id or room_id
  sent_at       TIMESTAMPTZ DEFAULT now()
```

---

## Entity: Room

Party voice room (wireframe screens 15 and 16).

```
rooms
  id           BIGSERIAL PK
  owner_id     BIGINT FK → users.id
  title        VARCHAR(100) NOT NULL
  language     VARCHAR(10)
  topic_tag    VARCHAR(50)         -- 'Music','Make Friends','Games' etc.
  max_seats    SMALLINT DEFAULT 6
  status       VARCHAR(20) DEFAULT 'open'   -- 'open','closed'
  created_at   TIMESTAMPTZ DEFAULT now()
```

---

## Entity: RoomParticipant

```
room_participants
  room_id     BIGINT FK → rooms.id
  user_id     BIGINT FK → users.id
  role        VARCHAR(20) DEFAULT 'audience'  -- 'host','speaker','audience'
  seat_number SMALLINT                        -- null for audience
  joined_at   TIMESTAMPTZ DEFAULT now()
  PK (room_id, user_id)
```

---

## Entity: RoomMessage

Chat inside a room (shown at bottom of wireframe screen 16).

```
room_messages
  id       BIGSERIAL PK
  room_id  BIGINT FK → rooms.id
  user_id  BIGINT FK → users.id
  body     TEXT NOT NULL
  sent_at  TIMESTAMPTZ DEFAULT now()
  INDEX (room_id, sent_at DESC)
```

---

## Entity: VipSubscription

(Wireframe screen 19)

```
vip_subscriptions
  id          BIGSERIAL PK
  user_id     BIGINT FK → users.id  UNIQUE
  plan        VARCHAR(20)   -- '1month','12months'
  starts_at   TIMESTAMPTZ
  ends_at     TIMESTAMPTZ
  ref_id      VARCHAR(100)  -- Apple/Google subscription id
  status      VARCHAR(20)   DEFAULT 'active'  -- 'active','expired','cancelled'
```

---

## Entity: CpSlot

CP (close partner) — one slot per user (wireframe screen 20).

```
cp_slots
  user_id    BIGINT FK → users.id  PK
  partner_id BIGINT FK → users.id  UNIQUE
  accepted   BOOLEAN DEFAULT false
  created_at TIMESTAMPTZ DEFAULT now()
```

---

## Entity: BestieSlot

Up to 4 bestie slots per user (wireframe screen 20).

```
bestie_slots
  id         BIGSERIAL PK
  user_id    BIGINT FK → users.id
  bestie_id  BIGINT FK → users.id
  accepted   BOOLEAN DEFAULT false
  created_at TIMESTAMPTZ DEFAULT now()
  UNIQUE (user_id, bestie_id)
```

---

## Entity: Notification

```
notifications
  id          BIGSERIAL PK
  user_id     BIGINT FK → users.id
  type        VARCHAR(50)    -- 'new_message','follow','gift','say_hi','room_invite'
  ref_id      BIGINT         -- message_id, follower_id, gift_id etc.
  body        TEXT
  is_read     BOOLEAN DEFAULT false
  created_at  TIMESTAMPTZ DEFAULT now()
  INDEX (user_id, created_at DESC)
```

---

## Redis keys (non-relational, ephemeral)

| Key | TTL | Value | Purpose |
|---|---|---|---|
| `user:{id}:online` | 60s | 1 | Online presence dot |
| `user:{id}:translate_usage` | resets midnight | integer | Daily translation cap |
| `match_queue:{lang}` | — | sorted set of user ids | Find / matching queue |
| `room:{id}:speakers` | — | set of user ids | Live speaker list |

---

## Pluggable provider interfaces (Java)

```java
// Auth — one per OAuth provider
public interface AuthProvider {
    String providerName();                      // "google", "meta", "email"
    AuthResult verify(String credential);       // credential = ID token or password
}

// Translation
public interface TranslationProvider {
    String translate(String text, String targetLang);
    boolean supports(String langCode);
}

// Voice call
public interface VoiceProvider {
    VoiceToken issueToken(Long userId, String roomId);
    void endCall(String roomId);
}

// File storage
public interface StorageProvider {
    String upload(byte[] data, String contentType, String folder);
    String publicUrl(String key);
}

// Push notification
public interface NotificationProvider {
    void send(String deviceToken, String title, String body);
}

// Payment / billing
public interface PaymentProvider {
    PaymentResult verifyPurchase(String receipt, String productId);
}

// Moderation (V2)
public interface ModerationProvider {
    ModerationResult check(String text);
}
```

Each provider is a Spring `@Component`. Spring injects the right one at startup
via `@Primary` or by name. Adding a new provider = new class, no changes to callers.

---

## Summary counts

| Release | Entities | Providers |
|---|---|---|
| MVP | User, UserAuth, Follow, Block, Report, Conversation, ConversationParticipant, Message, TranslationCache | AuthProvider (Google, Meta), TranslationProvider (stub) |
| V2 | + Visitor, Moment, MomentLike, MomentComment, Notification | + VoiceProvider, StorageProvider, NotificationProvider, real TranslationProvider |
| V3 | + WalletLedger, GiftItem, Gift, Room, RoomParticipant, RoomMessage, VipSubscription, CpSlot, BestieSlot | + PaymentProvider, ModerationProvider |
