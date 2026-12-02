# Answers

Answers to questions in questions.md. Add date and answer when Karthick decides.
Format: Q<number> | date | answer

---

Q4 | 2026-12-02 | Yes. Profile stores country and intro text. The user picks their country. The app also detects country and state from the IP and shows them on the profile (e.g. "Tamil Nadu, India").
Q5 | 2026-12-02 | No photo upload in MVP. Every profile shows an initials avatar like WhatsApp (e.g. "KP" on a coloured circle). Photo upload comes in V2.
Q7 | 2026-12-02 | Daily translation cap: 10,000 characters per user. Cached translations do not count.
Q2 | 2026-12-02 | Add refresh tokens: access token 24h, refresh token 30 days, rotated on use, stored hashed. Task 13.
Login check | 2026-12-02 | Add one shared JWT filter for every endpoint, as the next priority task. Task 12.
Q6 | 2026-12-02 | Start free: Microsoft Azure Translator free tier (F0, 2M chars/month) behind TranslationProvider. Switch to a paid service later by adding a new provider and changing config only. Task 14.
