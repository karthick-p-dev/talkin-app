# Scaling and launch plan

Written 2026-12-04. Status: PROPOSED. Nothing here is in tasks.md yet, so the cron will not start it.

Decision: stay ONE Spring Boot app (a modular monolith). Run 2 copies behind a proxy before launch. No microservices and no Kafka until a trigger in section 8 fires.

---

## 1. What the code does today (read from the code on 2026-12-04)

| Part | Today | Problem for 2 copies or a restart |
|---|---|---|
| Database | `jdbc:h2:mem`, `ddl-auto=create-drop` | All data is lost on restart. Blocks launch. |
| Chat events | `InProcessChatEvents` (a list in memory) | A copy only tells its own sockets. |
| Live socket broker | STOMP `enableSimpleBroker("/queue")` | Same: in memory, one copy only. |
| Online status | `PresenceService`, a `ConcurrentHashMap` | Each copy sees only its own users. |
| Typing | timers in `ChatSocketBridge` | One copy only. |
| Media | `MediaStore` plug: `LocalDiskMediaStore` (default) and `R2MediaStore` | R2 is built. Only config is missing. |
| Calls | STUN is Google's. TURN is empty. | Calls fail on many mobile networks without TURN. |
| Voice rooms | One audio mesh per room: each seated person links to every other seated person | Load grows with seats squared. Breaks at a handful of speakers. |
| Wallet, matching | Empty placeholders (1 file each) | Not built. Not part of this plan. |
| Modules | 9 packages. Cross imports: users to chat 6, chat to users 21, users to moments 2, moments to users 1, rooms to calls 1 | users, chat and moments form a cycle. Splitting later is hard until it is cut. |
| Deploy | No Dockerfile, no compose, no deploy folder | Nothing to run on a server yet. |

Not checked: real load. Every number about "how many users" is unknown until task 93.

---

## 2. Target shape

```
LAUNCH
 phone app --HTTPS/WSS--> Caddy (TLS, proxy)
                            |-> Talkin app copy A --\
                            |-> Talkin app copy B ---+--> Postgres 16  (own server, daily backup off-box)
                                                     +--> Redis 7      (presence, typing, event fan-out, rate limits)
                                                     +--> R2 + CDN     (voice notes, images)
                                                     +--> Azure/Google translate (plug)
 phone app --media--> coturn (TURN)         calls and rooms, behind the Calls plug
 later: LiveKit (SFU) behind a VoiceProvider plug for big rooms
```

Rule that stays: every outside service is a plug (interface plus config), so a swap is a new class and one setting.

---

## 3. Phases and tasks

Task numbers continue after 78. Each task is one branch, tests first, `mvn -B verify` and `npx jest` green, no push by the engineer. Tasks marked AUTH, DATA or OPS stop at `review` for Karthick.

### Phase 1. Make ONE copy safe to run (about 5 tasks)

| # | Task | Done when | Flag |
|---|---|---|---|
| 79 | Postgres profile and Flyway | `prod` profile uses Postgres. Flyway V1 holds the schema from the current entities. `ddl-auto=validate` in prod. Tests stay on H2 in PostgreSQL mode. One script runs the migration on an empty Postgres and starts the app against it. | DATA |
| 80 | Backup and restore scripts | Daily `pg_dump` script, restore script, and a documented restore test that brings a copy back and passes a smoke check. Backups go to a place that is not the same disk. | OPS |
| 81 | Production config check | App refuses to start in `prod` if the JWT secret is under 32 bytes, the DB URL is H2, or the media store is local. Secrets only from the env file (Q1). | AUTH |
| 82 | Health and logs | Actuator `/health` and `/metrics` (health open, metrics on a private port). Every request gets an id in the log. No tokens or passwords in logs (test). | |
| 83 | TURN | `TALKIN_CALLS_TURN*` settings are read and sent to the app. A doc and compose service for coturn with time-limited credentials per call. Test: ICE list contains the TURN entry with a short-lived credential. | OPS |

### Phase 2. Make TWO copies behave as one (about 5 tasks)

| # | Task | Done when |
|---|---|---|
| 84 | Audit of in-memory state | A written list of every field that holds shared state in memory (sockets, presence, typing, call and room signalling, caches, counters), with the plan for each. No code change. |
| 85 | `RedisChatEvents` plug | `ChatEvents` gets a Redis pub/sub implementation chosen by `talkin.events=redis`. Copy A publishes. Copy B delivers to its own sockets. Test with two app contexts and an embedded or container Redis. In-process stays the default. |
| 86 | Presence in Redis | `PresenceService` uses a `PresenceStore` plug: in-memory (default) and Redis (keys with a short expiry, refreshed by heartbeat). Online dot is right when the user is on the other copy. |
| 87 | Typing and signalling across copies | Typing, call signal and room signal reach a user whose socket is on the other copy. Two-context test. |
| 88 | Rate limits | A `RateLimiter` plug (memory, Redis) on login, refresh, search, send message, report, voice note upload. 429 with `Retry-After`. |

### Phase 3. Storage and edge (about 2 tasks)

| # | Task | Done when |
|---|---|---|
| 89 | Turn on R2 and a CDN path | `talkin.media.store=r2` works end to end against a test bucket (see `agents/r2-setup.md`). A script copies existing local files to R2 and rewrites nothing in the database. Public URLs go through the CDN host. |
| 94 | Deploy kit | `Dockerfile` for the app, a compose file for app (2 copies), Postgres, Redis, coturn and Caddy with automatic TLS. One doc: "from empty server to running". Secrets from an env file with mode 0600. OPS |

### Phase 4. Voice that scales (about 2 tasks)

| # | Task | Done when |
|---|---|---|
| 90 | Seat cap for the mesh | Until a media server exists, a voice room allows at most N seated speakers (default 4) and says so on the screen. Tests on the API and the screen. |
| 96 | `VoiceProvider` plug and LiveKit | Room voice goes through a `VoiceProvider`. `MeshVoiceProvider` is today's behaviour. `LiveKitVoiceProvider` hands out room tokens. Config chooses. Needs a LiveKit account or server (Q15). |

### Phase 5. Clean module walls (about 2 tasks)

| # | Task | Done when |
|---|---|---|
| 91 | Break the cycles | users, chat and moments talk only through small public interfaces (for example `UserDirectory`, `ChatFacade`). No module imports another module's repository or entity. |
| 97 | Wall test | An ArchUnit test fails the build if a module imports another module's repository, entity or package-private class. Cycles between modules fail too. |

### Phase 6. Events without Kafka (about 2 tasks)

| # | Task | Done when |
|---|---|---|
| 92 | Outbox | An `outbox` table and an `EventPublisher` plug. Likes, follows, messages and reports write an event row in the same transaction. A worker sends rows to the in-process listeners. |
| 98 | Kafka-ready plug | `KafkaEventPublisher` exists behind `talkin.events.publisher=kafka` with one test against a mocked producer. It is off by default. Do this only after a trigger in section 8 fires. Optional. |

### Phase 7. Prove it (about 2 tasks)

| # | Task | Done when |
|---|---|---|
| 93 | Load test | A script (k6 or similar) with 3 scenarios: 1,000 idle sockets, a chat storm, a feed read. Result file with p95 time, errors and the first thing that broke. Run against the compose stack on the real server. |
| 95 | One release check | One script runs backend tests, app tests, Flyway on an empty DB and a boot smoke. The engineer prompt uses it. |

Order: 79 to 83, then 84 to 88, then 89 and 94, then 90 and 91 and 97, then 92, then 93 and 95. Task 96 can start any time after Q15 is answered.

Pace: the cron does about 5 tasks a day, 2 at once. That is about 4 working days of runs plus your reviews. Unverified guess.

---

## 4. How a like (or any event) flows

Today: save a row, return the count.
After 92: save the row and an outbox row in one transaction, then tell the listeners (notifications, counters).
Kafka only if a trigger in section 8 fires. The `EventPublisher` plug means callers do not change.

---

## 5. Test rules for every task here

- All old tests must still pass.
- Each plug gets a test for each implementation and one test that switches by config.
- Two-copy tasks (85, 86, 87) get a test with two app contexts, not a mock.
- No test calls a real outside service.
- App tasks that change a screen: walk it in the browser and attach screenshots (standing rule).

---

## 6. Risks

| Risk | What to do |
|---|---|
| Data loss on your own server | Task 80, and a restore test every month. Keep the DB port closed to the internet. |
| Redis down | Chat must still work on one copy. Plugs fall back to in-memory with a warning, and the health check goes red. |
| TURN costs bandwidth | Cap per call. Watch the bill or the box's traffic. |
| Mesh voice quality | Task 90 caps seats. Task 96 fixes it for real. |
| Auth and data tasks | They stop at review. You read them. |
| Privacy law (Q12) | Still open. Needed before public launch. Not in this plan. |

---

## 7. Costs

- Own server: Postgres, Redis, coturn and the 2 app copies can share one box at the start (your call, Q13).
- R2, LiveKit, Azure or Google translate and any SMS are paid by use. Check each price page before signing up.
- Cron engineers use agent credits. The 20 tasks are about 4 working days of runs (unverified).

---

## 8. When to split a piece out (triggers)

| Piece | Split when |
|---|---|
| Voice and media | Day one for LiveKit, since it is a separate service anyway |
| Notifications worker | Push sending slows the request path |
| Moments feed | Feed reads are the top cost in the load test |
| Translation worker | Translation calls slow chat sends |
| Kafka | Three or more parts need the same events, or you need replay, or events pass about a thousand a second |
| Wallet and users | Last, if ever |

---

## 9. What is NOT in this plan

Wallet, gifts, VIP, matching, privacy law work, the real-sound voice check, admin panel.
