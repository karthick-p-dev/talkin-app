# MVP backlog

Each task: one branch, small diff. Status: todo | in-progress | review | done.
Priority flag: add [priority] after the status to jump the queue (cron picks it over earlier todo tasks).
Example: `3. [priority] Profile read and update`

1. [done] Sign-up endpoint
   Done when: POST /api/users/signup with a valid username, email and password returns 201, and a duplicate username returns 409 (integration test).

2. [done] Login and token issue (needs owner review: auth)
   Done when: POST /api/auth/login with correct credentials returns a token, and wrong credentials return 401 (integration test).

3. [done] Profile read and update
   Done when: GET and PUT /api/users/me return and persist display name, native language, learning languages, country (ISO code, user-picked) and intro; GET also returns an avatar {initials, color} from a pluggable AvatarProvider (initials from display name, else username; color fixed per user id), and detected country and state, filled from the caller's IP through a pluggable GeoLocationProvider (stub in tests); the IP itself is never stored (integration test).
   Depends: 1

4. [done] Conversation and message data model
   Done when: a repository test saves a conversation between two users with two messages and loads them in order.
   Depends: 1

5. [done] Messages list endpoint
   Done when: GET /api/conversations returns the caller's conversations with the last message, newest first (integration test).
   Depends: 4, 6

6. [done] Send and fetch one-to-one text messages
   Done when: POST then GET /api/conversations/{id}/messages returns the sent message, and a non-participant gets 403 (integration test).
   Depends: 4

7. [done] Per-message translation
   Done when: GET /api/messages/{id}/translation?lang=xx returns text from a stubbed translation provider interface, and the result is cached (unit test).
   Depends: 6

8. [done] Follow and unfollow
   Done when: POST and DELETE /api/users/{id}/follow change the follower count, and following yourself returns 400 (integration test).
   Depends: 1

9. [done] Search by username
   Done when: GET /api/users/search?q=ab returns users whose username starts with "ab", case-insensitive, max 20 results (integration test).
   Depends: 1

10. [done] Block and report
    Done when: a blocked user's messages are rejected with 403, and POST /api/users/{id}/report stores a report row (integration test).
   Depends: 6

11. [done] Google and Meta auth providers (needs owner review: auth)
    Done when: POST /api/auth/login with provider=google or provider=meta and a valid token returns a JWT and creates the user once; an invalid token returns 401 (integration test).

12. [done] Shared JWT login filter (needs owner review: auth)
    Done when: one Spring filter checks `Authorization: Bearer <token>` for every /api/** route except /api/users/signup and /api/auth/**; a missing or bad token returns 401 with code UNAUTHORIZED; controllers read the user id from the request instead of checking the token themselves; the per-controller checks from tasks 3 and 8 are removed; all old tests still pass (integration test).
    Depends: 3, 8

13. [done] Refresh tokens (needs owner review: auth)
    Done when: login returns an access token (24h) and a refresh token (30 days); POST /api/auth/refresh with a valid refresh token returns a new pair and the old refresh token stops working; refresh tokens are stored only as a hash; POST /api/auth/logout revokes the refresh token (integration test).
    Depends: 12

14. [done] Azure Translator provider (free tier)
    Done when: AzureTranslationProvider implements TranslationProvider and is chosen by `talkin.translation.provider=azure`; key and region come from env vars TALKIN_AZURE_TRANSLATOR_KEY and TALKIN_AZURE_TRANSLATOR_REGION; with no key set the app uses the stub; when Azure returns quota-exceeded (HTTP 403/429) the API returns the original text with `translated: false` instead of an error; unit tests use a mocked HTTP server, never the real Azure.
    Depends: 7

## Mobile app (React Native, folder app/)

Tests for app tasks: `. ~/tools/env.sh && cd app && npm ci && npm test` (Jest). Backend `mvn verify` must still pass if backend files change (they should not).
The app talks to the backend only through `app/src/api/` and reads the base URL from `app/src/config.ts`. No secrets in the app.

16. [done] App skeleton (Expo, TypeScript, Jest)
    Done when: `app/` holds an Expo TypeScript project with React Navigation, a `src/config.ts` (API base URL from `EXPO_PUBLIC_API_URL`), and one passing Jest test that renders the root screen.

Every app screen follows `agents/app-design.md` (look, parts, folders). Visual reference (never commit): `~/talkin-app/design/apple.html` and `apple-dark.html`.

23. [done] Theme and UI kit (app framework base)
    Done when: `src/theme/` holds the tokens from app-design.md (light and dark, mono accent, spacing, radius, type) behind a `ThemeProvider` and `useTheme()`; `src/ui/` holds GlassCard (expo-blur), Button (primary, glass, danger), Avatar (initials, optional story ring, online dot), Chip (speak, learning, plain), TextField, MessageBubble (mine, theirs, translation line), TabBar; no screen code; Jest render tests for each part in light and dark.
    Depends: 16

17. [done] API client with token storage and auto refresh (needs owner review: auth)
    Done when: `src/api/client.ts` sends `Authorization: Bearer`, stores access and refresh tokens through a pluggable `TokenStore` (secure store in the app, in-memory in tests), and on a 401 calls POST /api/auth/refresh once and retries; a failed refresh clears tokens (Jest tests with a mocked fetch).
    Depends: 16

24. [done] Discover people endpoint (backend)
    Done when: GET /api/users/discover returns up to 20 users who speak a language the caller is learning, excluding the caller, users the caller blocked or was blocked by, newest first, each with id, displayName, username, avatar, country, nativeLang, learningLangs, intro; behind the JWT filter (integration test).

18. [done] Sign-in screen (Google, Meta, email) (needs owner review: auth)
    Done when: `src/features/auth/` has the sign-in screen from glass.html screen 0, built only from `src/ui/` parts; Google, Meta and email buttons each go through an app `AuthProvider` interface; success stores tokens and opens the main tabs; a 401 shows an error (Jest tests with fake providers; real Google and Meta SDK wiring comes later).
    Depends: 17, 23

19. [done] Profile setup screens
    Done when: `src/features/profile/` has screens 1 and 2 (basics, then languages, interests and intro); Finish calls PUT /api/users/me; shown after first sign-in when the profile has no native language (Jest tests).
    Depends: 18

20. [done] Main tabs and chats list
    Done when: bottom TabBar has Home, Search, Chats, Me; Chats (screen 4) calls GET /api/conversations and shows avatar, name, last message, time and unread badge, newest first, with an empty state (Jest tests).
    Depends: 18

25. [in-progress] Home screen: stories row and people cards
    Done when: Home (screen 3) shows a stories row of people the caller follows (avatar with ring) and people cards from GET /api/users/discover with Say Hi (opens or creates the chat) and Follow; empty and error states (Jest tests). Real stories come in V2.
    Depends: 20, 24

21. [in-progress] Chat screen with send and per-message translate
    Done when: screen 5 loads GET /api/conversations/{id}/messages, the send box posts a message and shows it at once, and each message from the other person shows its translation line from GET /api/messages/{id}/translation, or the original text when `isTranslated` is false (Jest tests).
    Depends: 20

22. [todo] Search, other profile, follow, block and report
    Done when: Search (screen 8) calls GET /api/users/search with a 300 ms debounce; the other-user profile (screen 6) has Say Hi, Follow/Unfollow, and a menu with Report (screen 10) and Block calling the matching endpoints and showing errors (Jest tests).
    Depends: 20

26. [todo] Me and settings screens
    Done when: Me (screen 7) shows own profile, counts, language chips and a profile-progress bar; Settings (screen 9) has the listed rows, a Block list, and Log out that calls POST /api/auth/logout and clears tokens (Jest tests).
    Depends: 19, 20

27. [priority] Start a chat and list who I follow (backend)
    Done when: POST /api/conversations with {"userId": N} returns the existing one-to-one conversation with that user or creates it (201 new, 200 existing), returns 403 BLOCKED if either side blocked the other and 400 for yourself; GET /api/users/me/following returns the users the caller follows (id, username, displayName, avatar, online=false for now), newest follow first; both behind the JWT filter (integration test).
