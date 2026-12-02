# Project plan

## What this is

A language-exchange chat app modelled on "Talkin: Global Friends & Chat".
Personal project. Owner: Karthick (bkarpand). No Amazon work, no git remote.

Goal: a working, monetized app that Karthick can ship to real users.

---

## Stack

| Layer | Technology | Why |
|-------|-----------|-----|
| Backend | Spring Boot 3.5, Java 21 | Single deployable, clear modules |
| Database | Postgres 16 (prod), H2 in-mem (tests) | Relational, strong constraints |
| Cache / presence | Redis 7 | Online status, match queue |
| Media storage | S3 + CDN | Voice messages, images, avatars |
| Auth | JWT (jjwt 0.12), BCrypt | Stateless tokens, no session state |
| Voice calls | Agora / LiveKit / Twilio (TBD) | Managed, no self-hosted media |
| Mobile client | React Native | Karthick knows React |
| Admin panel | React web | Moderation, reports |

---

## Module layout (one Spring Boot app for now)

```
com.talkin
  users      sign-up, profile, follow, block, search
  auth       login, JWT issue and validation
  chat       conversations, messages, translation
  matching   Find / Say Hi queue (uses Redis)
  wallet     coins, gifts, ledger (every move is a row)
  rooms      Party voice rooms (Version 3)
```

Split into microservices only when load forces it.

---

## Releases

### MVP (tasks 1–10)
Everything needed to sign up, find someone, chat, and stay safe.

| # | Feature | Status |
|---|---------|--------|
| 1 | Sign-up endpoint | review |
| 2 | Login and token issue | review |
| 3 | Profile read and update | todo |
| 4 | Conversation and message data model | todo |
| 5 | Messages list endpoint | todo |
| 6 | Send and fetch one-to-one text messages | todo |
| 7 | Per-message translation (stubbed provider) | todo |
| 8 | Follow and unfollow | todo |
| 9 | Search by username | todo |
| 10 | Block and report | todo |

### Version 2
Voice calls (WebRTC / managed), voice messages, images, Find/matching,
Moments feed, visitors list, push notifications, wallet ledger, admin panel.

### Version 3
Party voice rooms, gifts, coins, VIP, CP/Bestie slots, chat streaks,
dressing center, leaderboard, Learn tab.

### Not designed yet
Login via OTP, notifications deep-links, group chats, account deletion,
dressing center, leaderboard, Learn.

---

## Safety rules (non-negotiable)

- Wallet, payments, auth, security tasks → always stop at `review`. Never auto-merged.
- Mobile billing (coins, VIP) must use Apple / Google billing APIs.
- Gift cash-out needs KYC / tax / legal — leave out until real users exist.
- Moderation, report handling, age checks, India DPDP compliance → needed before public launch.
- Translation and voice are the main running costs → cache translations, cap daily usage per user.

---

## How tasks are run

1. Kiro Crew nightly cron (12:30 UTC, weekdays) picks the next `[todo]` task.
2. An engineer agent works it on a branch, runs `mvn -B verify`, marks it `[review]`.
3. Karthick reviews the branch and merges when satisfied.
4. Task is marked `[done]` after merge.

---

## Definition of done (any task)

- Branch named `task/<n>-<slug>`. Not merged.
- `mvn -B verify` passes with new tests covering the done-when condition.
- Existing tests still pass (no regressions).
- Task marked `[review]` in tasks.md on the branch.
- Commit message explains what and why.
