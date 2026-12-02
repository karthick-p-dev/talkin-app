# Status

> Overwritten every cron run.

Last updated: 2026-12-02 10:48 UTC
Health: ✅

| # | Status | Task | Branch |
|---|---|---|---|
| 1 | ✅ done | Sign-up endpoint |  |
| 2 | ✅ done | Login and token issue (needs owner review: auth) |  |
| 3 | ✅ done | Profile read and update |  |
| 4 | ✅ done | Conversation and message data model |  |
| 5 | ⏳ todo | Messages list endpoint |  |
| 6 | ⏳ todo | Send and fetch one-to-one text messages |  |
| 7 | ⏳ todo | Per-message translation |  |
| 8 | ✅ done | Follow and unfollow |  |
| 9 | ⏳ todo | Search by username |  |
| 10 | ⏳ todo | Block and report |  |
| 11 | ✅ done | Google and Meta auth providers (needs owner review: auth) |  |
| 12 | 🔄 running | Shared JWT login filter (needs owner review: auth) | task-12-shared-jwt-login-filter |
| 13 | ⏳ todo | Refresh tokens (needs owner review: auth) |  |
| 14 | ⏳ todo | Azure Translator provider (free tier) |  |

## Last run

Started task 12 (Shared JWT login filter (needs owner review: auth)) on `task-12-shared-jwt-login-filter` in /home/bkarpand/talkin-worktrees/task-12.

## Last 7 runs

  2026-12-02  ✅ success     task-8  tests: 0✅ 0❌
  2026-12-02  ✅ success     task-4  tests: 0✅ 0❌
  2026-12-02  ✅ success     task-3  tests: 0✅ 0❌
  2026-12-02  ❌ health      —  tests: 0✅ 0❌
  2026-12-02  ✅ success     task-1  tests: 0✅ 0❌
  2026-12-02  ✅ success     task-1  tests: 0✅ 0❌
  2026-12-02  ✅ success     task-1  tests: 0✅ 0❌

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
