# Status

> Overwritten every cron run.

Last updated: 2026-12-02 13:26 UTC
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
| 10 | 🔍 review | Block and report | task-10-block-and-report |
| 11 | ✅ done | Google and Meta auth providers (needs owner review: auth) |  |
| 12 | ✅ done | Shared JWT login filter (needs owner review: auth) |  |
| 13 | ✅ done | Refresh tokens (needs owner review: auth) |  |
| 14 | 🔄 running | Azure Translator provider (free tier) | task-14-azure-translator-provider |

## Last run

Started task 14 (Azure Translator provider (free tier)) on `task-14-azure-translator-provider` in /home/bkarpand/talkin-worktrees/task-14.

## Last 7 runs

  2026-12-02  ✅ success     task-10  tests: 0✅ 0❌
  2026-12-02  ✅ success     task-7  tests: 0✅ 0❌
  2026-12-02  ✅ success     task-5  tests: 0✅ 0❌
  2026-12-02  ✅ success     task-13  tests: 0✅ 0❌
  2026-12-02  ✅ success     task-9  tests: 0✅ 0❌
  2026-12-02  ✅ success     task-6  tests: 0✅ 0❌
  2026-12-02  ✅ success     task-12  tests: 0✅ 0❌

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
