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

16. [in-progress] App skeleton (Expo, TypeScript, Jest)
    Done when: `app/` holds an Expo TypeScript project with React Navigation, a `src/config.ts` (API base URL from `EXPO_PUBLIC_API_URL`), and one passing Jest test that renders the root screen.

17. [todo] API client with token storage and auto refresh (needs owner review: auth)
    Done when: `src/api/client.ts` sends `Authorization: Bearer`, stores access and refresh tokens through a pluggable `TokenStore` (secure store in the app, in-memory in tests), and on a 401 calls POST /api/auth/refresh once and retries; a failed refresh clears tokens (Jest tests with a mocked fetch).
    Depends: 16

18. [todo] Sign-in screen (Google, Meta, email) (needs owner review: auth)
    Done when: a sign-in screen has Google, Meta and email/password buttons, each behind an `AuthProvider` interface in the app; success stores tokens and opens the main tabs; a 401 shows an error message (Jest tests with fake providers; real Google and Meta SDK wiring comes later).
    Depends: 17

19. [todo] Sign-up and profile setup screens
    Done when: after first sign-in a form collects display name, native language, learning languages, country (picker) and intro, then calls PUT /api/users/me; the profile screen shows the initials avatar from the API (Jest tests).
    Depends: 18

20. [todo] Main tabs and conversations list
    Done when: bottom tabs (Messages, Search, Profile) exist; Messages calls GET /api/conversations and shows the other user and last message, newest first, with an empty state (Jest tests).
    Depends: 18

21. [todo] Chat screen with send and per-message translate
    Done when: opening a conversation loads GET /api/conversations/{id}/messages, the send box posts a message and shows it, and a long-press shows the translation from GET /api/messages/{id}/translation, or the original text when `isTranslated` is false (Jest tests).
    Depends: 20

22. [todo] User search, follow, block and report
    Done when: the Search tab calls GET /api/users/search with a debounce; a user screen has Follow/Unfollow, Block and Report actions calling the matching endpoints and showing errors (Jest tests).
    Depends: 20
