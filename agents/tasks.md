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

5. [review] Messages list endpoint
   Done when: GET /api/conversations returns the caller's conversations with the last message, newest first (integration test).
   Depends: 4, 6

6. [done] Send and fetch one-to-one text messages
   Done when: POST then GET /api/conversations/{id}/messages returns the sent message, and a non-participant gets 403 (integration test).
   Depends: 4

7. [review] Per-message translation
   Done when: GET /api/messages/{id}/translation?lang=xx returns text from a stubbed translation provider interface, and the result is cached (unit test).
   Depends: 6

8. [done] Follow and unfollow
   Done when: POST and DELETE /api/users/{id}/follow change the follower count, and following yourself returns 400 (integration test).
   Depends: 1

9. [done] Search by username
   Done when: GET /api/users/search?q=ab returns users whose username starts with "ab", case-insensitive, max 20 results (integration test).
   Depends: 1

10. [in-progress] Block and report
    Done when: a blocked user's messages are rejected with 403, and POST /api/users/{id}/report stores a report row (integration test).
   Depends: 6

11. [done] Google and Meta auth providers (needs owner review: auth)
    Done when: POST /api/auth/login with provider=google or provider=meta and a valid token returns a JWT and creates the user once; an invalid token returns 401 (integration test).

12. [done] Shared JWT login filter (needs owner review: auth)
    Done when: one Spring filter checks `Authorization: Bearer <token>` for every /api/** route except /api/users/signup and /api/auth/**; a missing or bad token returns 401 with code UNAUTHORIZED; controllers read the user id from the request instead of checking the token themselves; the per-controller checks from tasks 3 and 8 are removed; all old tests still pass (integration test).
    Depends: 3, 8

13. [review] Refresh tokens (needs owner review: auth)
    Done when: login returns an access token (24h) and a refresh token (30 days); POST /api/auth/refresh with a valid refresh token returns a new pair and the old refresh token stops working; refresh tokens are stored only as a hash; POST /api/auth/logout revokes the refresh token (integration test).
    Depends: 12

14. [todo] Azure Translator provider (free tier)
    Done when: AzureTranslationProvider implements TranslationProvider and is chosen by `talkin.translation.provider=azure`; key and region come from env vars TALKIN_AZURE_TRANSLATOR_KEY and TALKIN_AZURE_TRANSLATOR_REGION; with no key set the app uses the stub; when Azure returns quota-exceeded (HTTP 403/429) the API returns the original text with `translated: false` instead of an error; unit tests use a mocked HTTP server, never the real Azure.
    Depends: 7
