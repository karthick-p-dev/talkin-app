# Status

> This file is overwritten by the nightly cron every run. Read it for the current snapshot.

Last updated: 2026-12-02 02:10 UTC
Health: ✅ all checks passed

---

## Tasks

| # | Status | Task |
|---|--------|------|
| 1 | ⏳ todo | Sign-up endpoint |
| 2 | ⏳ todo | Login and token issue (needs owner review: auth) |
| 3 | ⏳ todo | Profile read and update |
| 4 | ⏳ todo | Conversation and message data model |
| 5 | ⏳ todo | Messages list endpoint |
| 6 | ⏳ todo | Send and fetch one-to-one text messages |
| 7 | ⏳ todo | Per-message translation |
| 8 | ⏳ todo | Follow and unfollow |
| 9 | ⏳ todo | Search by username |
| 10 | ⏳ todo | Block and report |

---

## Health check

✅ Java: found under ~/tools/java
✅ Maven: found under ~/tools/maven
✅ Postgres: container talkin-pg running
✅ Redis: container talkin-redis running
⚠️  TALKIN_JWT_SECRET: not set in cron env — task-2 (login) tests will fail if they read it
✅ mvn -B verify: passes on main (baseline clean)

---

## Last run

🚀 Task 1 started at 2026-12-02 02:10 UTC in session 'talkin-task-1'.

---

## Today's question for Karthick

Q4 | blocks: task-3 start | priority: HIGH | status: open
Profile today has: display name, native language, learning language.

---

## Next action for Karthick

1. Review any [review] branches above and decide: merge or fix?
2. Answer today's question above to unblock the next task.
3. Run `loginctl enable-linger bkarpand && kirocrew service install` if not done yet (Q11).
