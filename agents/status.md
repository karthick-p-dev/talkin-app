# Status

> Overwritten every cron run.

Last updated: 2026-12-03 06:16 UTC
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
| 24 | ✅ done | Discover people endpoint (backend) |  |
| 18 | ✅ done | Sign-in screen (Google, Meta, email) (needs owner review: auth) |  |
| 19 | ✅ done | Profile setup screens |  |
| 20 | ✅ done | Main tabs and chats list |  |
| 25 | ✅ done | Home screen: stories row and people cards |  |
| 21 | ✅ done | Chat screen with send and per-message translate |  |
| 22 | ✅ done | Search, other profile, follow, block and report |  |
| 26 | ✅ done | Me and settings screens |  |
| 27 | ✅ done | Start a chat and list who I follow (backend) |  |
| 28 | ✅ done | Full user profile, counts, interests, blocked list (backend) |  |
| 29 | ✅ done | Chat screen redo (screen 5) |  |
| 30 | ✅ done | Home redo (screen 3): open profile, Say Hi opens chat drawer |  |
| 31 | ✅ done | Other user profile redo (screen 6), follower lists, reviews, tap-any-user |  |
| 32 | ✅ done | Restyle Chats, Search, Me, Settings, Sign in and setup to the template |  |
| 33 | ✅ done | Reviews and follower lists (backend) |  |
| 35 | ✅ done | Appearance setting and smarter profile banner (app) |  |
| 36 | ✅ done | Web build ready for everyone (app tooling) |  |
| 37 | ✅ done | Age, gender and chat-list facts (backend) |  |
| 38 | ✅ done | Translate intro and daily translation limit (backend) |  |
| 39 | ✅ done | Report reasons and flags (app) |  |
| 40 | ✅ done | Setup, Basic information, gender and age badge (app) |  |
| 41 | 🔍 review | Chats list: unread badge, flags, read on open (app) | task-41-chats-list-unread-badge |
| 42 | ⏳ todo | Chat polish: date lines, new messages arrive, reactions (app + small backend) |  |
| 43 | 🔄 running | Settings: Account, Languages, Notifications, Feedback (app) | task-43-settings-account-languages-notifications |
| 44 | ⏳ todo | Translate button on About (app) |  |
| 46 | ✅ done | Likes, visitors, hide review (backend) |  |
| 47 | ✅ done | Likes, visitors and review control (app) |  |
| 48 | ✅ done | Edit-once fields, hibernate, delete, language settings (backend) |  |

## Last run

Started task 43 (Settings: Account, Languages, Notifications, Feedback (app)) on `task-43-settings-account-languages-notifications` in /home/bkarpand/talkin-worktrees/task-43.

## Last 7 runs

  2026-12-03  ✅ success     task-41  tests: 0✅ 0❌
  2026-12-03  ✅ success     task-40  tests: 0✅ 0❌
  2026-12-03  ⛔ blocked     —  tests: 0✅ 0❌
  2026-12-03  ✅ success     task-39  tests: 0✅ 0❌
  2026-12-03  ✅ success     task-38  tests: 0✅ 0❌
  2026-12-03  ✅ success     task-48  tests: 0✅ 0❌
  2026-12-03  ✅ success     task-47  tests: 0✅ 0❌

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
