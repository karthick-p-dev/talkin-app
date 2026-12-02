# Status

> Overwritten every cron run.

Last updated: 2026-12-02 05:31 UTC
Health: ❌

| # | Status | Task | Branch |
|---|---|---|---|
| 1 | ✅ done | Sign-up endpoint |  |
| 2 | ✅ done | Login and token issue (needs owner review: auth) |  |
| 3 | ⏳ todo | Profile read and update |  |
| 4 | ⏳ todo | Conversation and message data model |  |
| 5 | ⏳ todo | Messages list endpoint |  |
| 6 | ⏳ todo | Send and fetch one-to-one text messages |  |
| 7 | ⏳ todo | Per-message translation |  |
| 8 | ⏳ todo | Follow and unfollow |  |
| 9 | ⏳ todo | Search by username |  |
| 10 | ⏳ todo | Block and report |  |
| 11 | ✅ done | Google and Meta auth providers (needs owner review: auth) |  |

## Last run

Health check failed, no task started.

## Last 7 runs

  2026-12-02  ✅ success     task-1  tests: 0✅ 0❌
  2026-12-02  ✅ success     task-1  tests: 0✅ 0❌
  2026-12-02  ✅ success     task-1  tests: 0✅ 0❌
  2026-12-02  ✅ success     task-1  tests: 0✅ 0❌

## Health check

✅ Java: found under ~/tools/java
✅ Maven: found under ~/tools/maven
✅ Postgres: container talkin-pg running
✅ Redis: container talkin-redis running
✅ TALKIN_JWT_SECRET: set
❌ mvn -B verify: FAILED on main — fix main before starting task
   n Maven with the -e switch.
[ERROR] Re-run Maven using the -X switch to enable full debug logging.
[ERROR] 
[ERROR] For more information about the errors and possible solutions, please read the following articles:
[ERROR] [Help 1] http://cwiki.apache.org/confluence/display/MAVEN/MojoFailureException

## Question for Karthick

Format: Q<number> | blocks: <task> | priority: high/medium/low | status: open/answered

## Next action for Karthick

1. Push every 🔍 review branch, review the PR, merge it.
2. Pull main on the desk after merging, so later tasks can build on it.
