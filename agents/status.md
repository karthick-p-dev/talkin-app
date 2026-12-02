# Status

> Overwritten every cron run.

Last updated: 2026-12-02 14:40 UTC
Health: ✅

| # | Status | Task | Branch |
|---|---|---|---|
| 1 | ✅ done | Sign-up endpoint |  |
| 2 | ✅ done | Login and token issue (needs owner review: auth) |  |
| 3 | ✅ done | Profile read and update |  |
| 4 | ✅ done | Conversation and message data model |  |
| 5 | ✅ done | Messages list endpoint |  |
| 6 | ✅ done | Send and fetch one-to-one text messages |  |
| 7 | ✅ done | Per-message translation |  |
| 8 | ✅ done | Follow and unfollow |  |
| 9 | ✅ done | Search by username |  |
| 10 | ✅ done | Block and report |  |
| 11 | ✅ done | Google and Meta auth providers (needs owner review: auth) |  |
| 12 | ✅ done | Shared JWT login filter (needs owner review: auth) |  |
| 13 | ✅ done | Refresh tokens (needs owner review: auth) |  |
| 14 | ✅ done | Azure Translator provider (free tier) |  |
| 16 | ✅ done | App skeleton (Expo, TypeScript, Jest) |  |
| 23 | ✅ done | Theme and UI kit (app framework base) |  |
| 17 | ✅ done | API client with token storage and auto refresh (needs owner review: auth) |  |
| 24 | 🔍 review | Discover people endpoint (backend) | task-24-discover-people-endpoint |
| 18 | 🔄 running | Sign-in screen (Google, Meta, email) (needs owner review: auth) | task-18-sign-in-screen |
| 19 | ⏳ todo | Profile setup screens |  |
| 20 | ⏳ todo | Main tabs and chats list |  |
| 25 | ⏳ todo | Home screen: stories row and people cards |  |
| 21 | ⏳ todo | Chat screen with send and per-message translate |  |
| 22 | ⏳ todo | Search, other profile, follow, block and report |  |
| 26 | ⏳ todo | Me and settings screens |  |

## Last run

Started task 18 (Sign-in screen (Google, Meta, email) (needs owner review: auth)) on `task-18-sign-in-screen` in /home/bkarpand/talkin-worktrees/task-18.

## Last 7 runs

  2026-12-02  ✅ success     task-24  tests: 0✅ 0❌
  2026-12-02  ✅ success     task-17  tests: 0✅ 0❌
  2026-12-02  ✅ success     task-23  tests: 0✅ 0❌
  2026-12-02  ✅ success     task-16  tests: 0✅ 0❌
  2026-12-02  ✅ success     task-14  tests: 0✅ 0❌
  2026-12-02  ✅ success     task-10  tests: 0✅ 0❌
  2026-12-02  ✅ success     task-7  tests: 0✅ 0❌

## Health check

✅ Java: found under ~/tools/java
✅ Maven: found under ~/tools/maven
✅ Postgres: container talkin-pg running
✅ Redis: container talkin-redis running
✅ TALKIN_JWT_SECRET: set, 32+ bytes
✅ mvn -B verify: passes on main (baseline clean)

## Question for Karthick

Format: Q<number> | blocks: <task> | priority: high/medium/low | status: open/answered

## Next action for Karthick

1. Push every 🔍 review branch, review the PR, merge it.
2. Pull main on the desk after merging, so later tasks can build on it.
