# Open questions

Questions that need Karthick's answer before the relevant task can start or complete.
Format: Q<number> | task it blocks | question | status

---

## Auth and security

Q1 | task 2 (login) | The JWT secret is read from env var TALKIN_JWT_SECRET. Where will this be set in production — a secrets manager, an env file, or something else? | open

Q2 | task 2 (login) | Token expiry is currently 24 hours. Is that right for mobile users, or do you want refresh tokens too? | open

Q3 | future | Do you want login via OTP / phone number (like the real Talkin app), or email+password only for MVP? | open

---

## Profile

Q4 | task 3 (profile) | The profile has display name, native language, learning language. Should we also store country and a short intro text in MVP, or just those three fields? | open

Q5 | task 3 (profile) | Should profile pictures be supported in MVP, or only in Version 2 (needs S3)? | open

---

## Translation

Q6 | task 7 (translation) | The provider interface is stubbed. Which real provider do you want to wire up first — Google Translate, DeepL, or AWS Translate? Each has a different cost and API shape. | open

Q7 | task 7 (translation) | What is the daily translation cap per user? This directly controls running cost. | open

---

## Matching / Find

Q8 | version 2 | "Say Hi" and Find — how does matching work? Random from online users who share a learning/native language pair, or something more complex? | open

---

## Wallet

Q9 | version 2 | Coin purchase: Apple/Google billing agreed. Who gives out coins for free (e.g. daily bonus, referral)? Should those be in the ledger too? | open

---

## Infrastructure

Q10 | all | Production database: will you run Postgres on a VM, use RDS, or something else? This affects how migrations are managed. | open

Q11 | all | Is `loginctl enable-linger bkarpand` and `kirocrew service install` confirmed working? If the gateway stops on logout, nightly cron jobs won't run. | open

---

## Legal / compliance

Q12 | pre-launch | India DPDP (data protection law) requires a privacy policy, consent at sign-up, and data deletion on request. When do you want to plan this? | open
