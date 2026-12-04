# Decisions

Every real choice — made by Karthick or Kiro — gets one line here.
Format: Date | What | Why | Decided by

---

## 2026-12-02 | Auth: Google + Meta OAuth first, email/password later
Why: Karthick wants social login for MVP. Email/password is a second provider, not the foundation.
Decided by: Karthick

## 2026-12-02 | Everything pluggable — provider pattern for all external integrations
Why: new features (auth providers, translation providers, voice providers, payment providers) must slot in without changing core code.
Decided by: Karthick
Why: no Docker needed in test runner, keeps mvn -B verify fast and self-contained.
Revisit when: Postgres-specific queries appear (e.g. full-text search, JSON columns).
Decided by: Kiro (default)

## 2026-12-02 | No refresh tokens in MVP
Why: simpler; mobile users re-login after 24h token expiry. Refresh tokens add complexity.
Revisit when: Karthick confirms via Q2.
Decided by: Kiro (default, pending Karthick answer on Q2)

## 2026-12-02 | JWT secret from env var TALKIN_JWT_SECRET
Why: no secrets in code per directives. Env var is the simplest safe option for now.
Revisit when: Karthick answers Q1 (production secret management).
Decided by: Kiro (default, pending Karthick answer on Q1)

## 2026-12-02 | One Spring Boot app, not microservices
Why: fastest path to working product. Split only when load forces it.
Revisit when: a module's traffic or team size justifies it.
Decided by: Karthick (stated in project context)

## 2026-12-02 | Managed voice service (Agora/LiveKit/Twilio), not self-hosted
Why: self-hosted WebRTC media servers are hard to operate; managed = less running cost risk.
Revisit when: choosing the specific provider for Version 2.
Decided by: Karthick (stated in project context)

## 2026-12-02 | Wallet is a ledger from day one
Why: every coin move needs an audit trail; retrofitting a ledger is painful.
Decided by: Karthick (stated in project context)

## 2026-12-02 | Mobile billing via Apple/Google only (no direct payment for coins)
Why: app store requirement; direct payment bypasses it and risks removal.
Decided by: Karthick (stated in project context)

## 2026-12-02 | design/ folder never committed
Why: wireframes and screenshots are reference only; not source code.
Decided by: Karthick (stated in project context)

## 2026-12-02 | All tasks stop at [review], never auto-merged
Why: Karthick is the reviewer and must approve every branch before it lands on main.
Decided by: Karthick (stated in directives)

## 2026-12-02 | Profile has picked country + detected country/state
What: user picks a country; the server also detects country and state from the request IP through a pluggable GeoLocationProvider and shows them on the profile.
Rules: never store the raw IP; store only ISO country code + state name; read the client IP only from the trusted proxy header, never a header the client can set.
Decided by: Karthick (Q4)

## 2026-12-02 | Initials avatar in MVP, photo upload in V2
What: the server returns avatar {initials, color} through a pluggable AvatarProvider. Initials = first letters of display name (max 2), else of username. Color = fixed palette picked by user id, so it never changes.
Why: no S3 needed for MVP; V2 adds UploadedAvatarProvider without changing callers.
Decided by: Karthick (Q5)

## 2026-12-02 App look and feel: social and rich (like Instagram)
- Karthick chose "social and rich". Profiles, avatars and photos-style cards matter more than plain lists.
- App is its own framework: thin screens, parts with one job each (theme, UI kit, navigation, API layer, auth plug, feature modules, providers).
- App tasks 17-22 are on hold until the screen design is agreed.

## 2026-12-02 | App look: Apple-style white, black and glass
What: light background, near-black text and buttons, frosted glass cards, grey initials avatars, colour only for meaning. Dark mode and other accents are theme settings.
Spec: agents/app-design.md. Reference: design/glass.html (Light, Black and white).
Decided by: Karthick

## 2026-12-04 | Stay one modular app for launch; Redis before Kafka
What: keep one Spring Boot app, run 2 copies behind Caddy, add Postgres, Redis, R2 and coturn. Events go through an outbox and an EventPublisher plug. Kafka and microservices wait for the triggers in agents/scaling-plan.md section 8.
Why: 0 users, 1 developer, the wallet needs one database, and a like does not need Kafka.
Decided by: Kiro (proposed). Karthick to confirm.
