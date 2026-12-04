# Open questions

Questions that need Karthick's answer before the relevant task can start or complete.
The cron picks the highest-priority open question each day and asks only that one.

Format: Q<number> | blocks: <task> | priority: high/medium/low | status: open/answered

---

## Auth and security

Q1 | blocks: task-2 merge | priority: medium | status: answered (see answers.md)
Where will TALKIN_JWT_SECRET be set in production — a secrets manager, an env file, or something else?

Q2 | blocks: task-2 merge | priority: medium | status: answered (see answers.md)
Token expiry is 24 hours. Is that right for mobile users, or do you want refresh tokens too?

Q3 | blocks: future login | priority: low | status: answered (see answers.md)
Do you want login via OTP / phone number (like the real Talkin app), or email+password only for MVP?

---

## Profile

Q4 | blocks: task-3 start | priority: HIGH | status: answered (see answers.md)
Profile today has: display name, native language, learning language.
Should we also store country and a short intro text in MVP, or just those three fields?
(One word answer works: yes / no)

Q5 | blocks: task-3 start | priority: high | status: answered (see answers.md)
Should profile pictures be supported in MVP, or only in Version 2 (needs S3)?

---

## Translation

Q6 | blocks: task-7 | priority: medium | status: answered (see answers.md)
The provider interface is stubbed. Which real provider do you want to wire up first?
Options: Google Translate, DeepL, AWS Translate. Each has different cost and API shape.

Q7 | blocks: task-7 | priority: medium | status: answered (see answers.md)
What is the daily translation cap per user? This directly controls running cost.

---

## Matching / Find

Q8 | blocks: version-2 | priority: low | status: answered (see answers.md)
"Say Hi" and Find — how does matching work? Random from online users who share a language pair, or something more complex?

---

## Wallet

Q9 | blocks: version-2 | priority: low | status: answered (see answers.md)
Coin purchase: Apple/Google billing agreed. Who gives out coins for free (daily bonus, referral)?
Should those be in the ledger too?

---

## Infrastructure

Q10 | blocks: pre-launch | priority: medium | status: answered (see answers.md)
Production database: will you run Postgres on a VM, use RDS, or something else?
This affects how migrations are managed.

Q11 | blocks: nightly-cron | priority: HIGH | status: answered (service installed 2026-12-02, linger on)
Is `loginctl enable-linger bkarpand` and `kirocrew service install` confirmed working?
If the gateway stops on logout, nightly cron jobs won't run.

---

## Legal / compliance

Q12 | blocks: pre-launch | priority: HIGH before launch | status: open (deferred by Karthick 2026-12-02)
India DPDP (data protection law) requires a privacy policy, consent at sign-up, and data deletion on request.
When do you want to plan this?

---

## Scaling and launch (see agents/scaling-plan.md)

Q13 | blocks: task-94 deploy kit | priority: medium | status: open
How many servers will you run at launch, and how big (CPU, RAM, disk)? One box can hold Postgres, Redis, coturn and 2 app copies at the start.

Q14 | blocks: task-93 load test targets | priority: medium | status: open
How many people do you expect in the first month, and how many online at the same time at the busiest hour? A guess is fine.

Q15 | blocks: task-96 LiveKit | priority: low | status: open
Voice rooms: how many people may sit and talk at once, and how many may only listen? Do you want to use LiveKit Cloud (paid by use) or run LiveKit on your own server?

Q16 | blocks: task-94 deploy kit | priority: medium | status: open
Do you have a domain name for the app and API? Caddy needs it to make the HTTPS certificate.

Q17 | blocks: task-80 backups | priority: medium | status: open
Where should daily backups go that is not the same disk? Examples: a second server, R2, or S3.
