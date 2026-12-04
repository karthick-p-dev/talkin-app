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

25. [done] Home screen: stories row and people cards
    Done when: Home (screen 3) shows a stories row of people the caller follows (avatar with ring) and people cards from GET /api/users/discover with Say Hi (opens or creates the chat) and Follow; empty and error states (Jest tests). Real stories come in V2.
    Depends: 20, 24

21. [done] Chat screen with send and per-message translate
    Done when: screen 5 loads GET /api/conversations/{id}/messages, the send box posts a message and shows it at once, and each message from the other person shows its translation line from GET /api/messages/{id}/translation, or the original text when `isTranslated` is false (Jest tests).
    Depends: 20

22. [done] Search, other profile, follow, block and report
    Done when: Search (screen 8) calls GET /api/users/search with a 300 ms debounce; the other-user profile (screen 6) has Say Hi, Follow/Unfollow, and a menu with Report (screen 10) and Block calling the matching endpoints and showing errors (Jest tests).
    Depends: 20

26. [done] Me and settings screens
    Done when: Me (screen 7) shows own profile, counts, language chips and a profile-progress bar; Settings (screen 9) has the listed rows, a Block list, and Log out that calls POST /api/auth/logout and clears tokens (Jest tests).
    Depends: 19, 20

27. [done] Start a chat and list who I follow (backend)
    Done when: POST /api/conversations with {"userId": N} returns the existing one-to-one conversation with that user or creates it (201 new, 200 existing), returns 403 BLOCKED if either side blocked the other and 400 for yourself; GET /api/users/me/following returns the users the caller follows (id, username, displayName, avatar, online=false for now), newest follow first; both behind the JWT filter (integration test).

## App polish round (match design/apple.html, walk every flow)

Every app task below: walk each listed flow on the web build with the seeded demo data, light and dark, no console errors, screens match `design/apple.html`. Any gap = BLOCKER in the result note.

28. [done] Full user profile, counts, interests, blocked list (backend)
    Done when: GET /api/users/{id} returns displayName, username, avatar, country, nativeLang, learningLangs, interests, intro, followersCount, followingCount, isFollowing, isBlockedByMe (404 USER_NOT_FOUND, 403 BLOCKED if they blocked the caller); GET /api/users/me adds interests, followersCount, followingCount; PUT /api/users/me saves interests (list, max 10); GET /api/users/me/blocked lists blocked users; GET /api/messages/{id}/translation with no lang uses the caller's nativeLang; all behind the JWT filter (integration tests).

29. [done] Chat screen redo (screen 5)
    Done when: chat opens as a full-screen sheet with the tab bar hidden; glass header with back arrow icon, avatar, real name and "Spanish ⇄ English" line, phone icon; bubbles as in the template with the translation line (globe icon) under each message from the other person, using GET /api/messages/{id}/translation?lang=<my nativeLang>; composer pinned at the bottom with plus icon, rounded field and round send-arrow button, never under the tab bar; empty chat shows "Say hi to <name>"; new message scrolls to the bottom.
    Flows: Chats -> tap Maria -> header says Maria García, 5 messages, translation lines -> type "Hola" -> send -> bubble appears at bottom -> back arrow -> Chats list. Home -> Say Hi on Sofía -> header says Sofía Ruiz -> empty state -> send works.
    Depends: 28

30. [done] Home redo (screen 3): open profile, Say Hi opens chat drawer
    Done when: Home matches screen 3: large "Home" title, bell icon, stories row (rings), segmented control (Language swap / Interests / Random, only Language swap active in MVP), glass people cards with country, age if known, speak/learning chips and intro; tapping a card or a story opens that person's profile (task 31 screen); Say Hi opens the chat sheet from task 29 over Home and closing it returns to Home; Follow toggles to Following.
    Flows: Home -> tap Luna card -> Luna profile -> back -> Home. Home -> tap Maria story -> Maria profile. Home -> Say Hi on Kenji -> chat sheet with Kenji -> close -> Home. Home -> Follow on Sofía -> button shows Following.
    Depends: 29

31. [done] Other user profile redo (screen 6), follower lists, reviews, tap-any-user
    Done when: profile matches screen 6: grey hero header with glass back and more icons, big avatar, name, @username, country flag and age; Following / Followers counts are buttons that open a list sheet (tabs "Followers" and "Following", each row opens that user's profile); intro shown inside a rounded About card with a Translate link; speak, learning and interests chips; a Reviews section: average stars, count, newest 3 reviews (avatar, name, stars, text, date), "See all" opens the full list, and "Write a review" (only when the API allows it) opens a sheet with 1-5 stars and text up to 300 chars, editable if I already reviewed; Say Hi (opens chat sheet) and Follow / Following buttons from real isFollowing; more icon opens Report and Block; data from GET /api/users/{id}. The same lists and reviews show on my own Me screen. Everywhere a user's avatar or name appears (Home cards and stories, Chats rows, Search rows, chat header, follower lists, review rows) tapping it opens that user's profile as a sheet; tapping my own opens Me.
    Flows: Search "lu" -> tap Luna -> full profile with flag, languages, interests, intro card, counts, reviews -> Follow -> Followers +1 -> tap Followers -> list shows Karthick -> tap Karthick -> Me. Maria profile -> Write a review -> 5 stars "Great teacher" -> Submit -> review shows at top, average updates. Chats -> tap Kenji avatar -> Kenji profile sheet. Chat with Maria -> tap header name -> Maria profile. Profile -> more -> Report -> reason -> Submit -> "Reported". Profile -> more -> Block -> confirm -> Say Hi hidden.
    Depends: 30, 33

32. [done] Restyle Chats, Search, Me, Settings, Sign in and setup to the template
    Done when: Chats (screen 4: large title, search field, rows with avatar, flag, last message, time, unread badge), Search (screen 8: recent chips, rows with inline Follow), Me (screen 7: avatar, profile progress bar, real counts, chips), Settings (screen 9: inset grouped rows with icons, Blocked list from GET /api/users/me/blocked, red Log Out), Sign in (screen 0) and setup (screens 1, 2 with interests saved) all match the template in light and dark; all icons through ui/Icon.
    Flows: Sign in with email -> Home. Me -> real counts -> gear -> Settings -> Blocked -> list -> back -> Log Out -> Sign in screen. New user signup -> setup step 1 -> step 2 with interests -> Done -> Home; Me shows the interests.
    Depends: 28

33. [done] Reviews and follower lists (backend)
    Done when: Review entity (reviewer, reviewee, stars 1-5, text max 300, createdAt, updatedAt; one per reviewer and reviewee); PUT /api/users/{id}/review creates or updates my review (400 for myself, 403 BLOCKED either way, 403 NOT_ALLOWED unless the two users have exchanged at least one message in a conversation); DELETE /api/users/{id}/review removes mine; GET /api/users/{id}/reviews?page=0&size=20 returns newest first with reviewer id, name, avatar; GET /api/users/{id} adds reviewCount, averageStars (one decimal, null when none), canReview, myReview; GET /api/users/{id}/followers and /following return users (id, username, displayName, avatar, country), newest first, paged; /api/users/me/... the same for me; all behind the JWT filter (integration tests).

35. [done] Appearance setting and smarter profile banner (app)
    Done when: Settings has an "Appearance" row opening a choice of System, Light, Dark with a check on the current one; the choice changes the whole app at once and is saved on the device (secure store on phones, localStorage on web) and restored on start; System follows the phone. The Me "Profile N% complete" card is hidden at 100% and shows what is missing (photo-free: name, country, languages, interests, intro) with a Finish button below 100%.
    Flows: Me -> gear -> Appearance -> Dark -> whole app dark -> reload -> still dark -> System -> follows the browser. Me with a full profile -> no progress card. New user with no interests -> card says "Add interests" -> Finish -> setup step 2.

## Gap round (found in the browser walks, 2026-12-03)

Same rule as the polish round: every app task walks its flows on the web build, light and dark, no console errors, screens match `design/apple.html`.

36. [done] Web build ready for everyone (app tooling)
    Done when: react-native-web, react-dom and @expo/metro-runtime are in app/package.json at Expo-matched versions; `npm run web:build` runs `expo export --platform web`; `npm run web:serve` serves dist on 127.0.0.1 with /api proxied to EXPO_PUBLIC_API_URL or http://127.0.0.1:8080 (small Node script in app/scripts/, no new server dependency); README in app/ explains the three commands. Tests still pass.

37. [done] Age, gender and chat-list facts (backend)
    Done when: PUT /api/users/me accepts gender (male, female, other, or null) and birthYear (1900 to this year minus 13); GET /api/users/me and GET /api/users/{id} return gender and age (computed from birthYear, null when unknown; birthYear itself only on /me); discover cards include age and country; GET /api/conversations otherUser includes country and avatar, and each row has unreadCount = messages from the other person newer than my lastReadAt; POST /api/conversations/{id}/read sets my lastReadAt to now (participant only, 403 otherwise); GET messages does not change lastReadAt (integration tests).

38. [done] Translate intro and daily translation limit (backend)
    Done when: POST /api/translate {text (max 1000), lang} returns {translated, isTranslated} through the same TranslationProvider and cache, caller must be signed in; every translation (message or intro) counts its source characters against a per-user daily limit of 10000 (setting talkin.translation.daily-chars, reset at midnight UTC, cached results do not count); over the limit returns the original text with isTranslated false and reason "DAILY_LIMIT" instead of an error; GET /api/users/me/translation-usage returns {usedToday, limit} (integration tests).

39. [done] Report reasons and flags (app)
    Done when: Report opens screen 10 from the template: reasons Spam or scam, Harassment or abuse, Inappropriate content, Underage user, Something else (one tick), optional details box, red "Submit Report" and "Block <name>" below; reason is sent as the report text prefix; a `ui/Flag` part shows the flag emoji next to the country code everywhere a country appears (profile, cards, Chats rows once 37 lands, Me).
    Flows: Maria profile -> more -> Report -> tick Harassment -> details "test" -> Submit -> "Reported". Same sheet -> Block Maria -> confirm -> Say Hi hidden.

40. [done] Setup, Basic information, gender and age badge (app)
    Done when: setup step 1 matches screen 1: grouped list with display name, username read-only, Gender (sheet: Male, Female, Other, Prefer not to say), Birth year (list sheet), Country (searchable sheet of all countries with flags, sends ISO code) and the "Detected: <state>, <country>" line when the API has it. Settings -> Basic information edits the same fields: display name any time; gender, birth year and country show "You can change this once" and, after the one change, are read-only with "Already changed" (from task 48 flags). A `ui/GenderAgeBadge` part shows a small pill with a gender icon (male-outline, female-outline, or none for other/unknown) and the age, e.g. "♀ 28", tinted pink for female, blue for male, grey otherwise; it shows on Home people cards next to the name, on profile headers, in Search rows and in follower/visitor lists, and is hidden when both are unknown.
    Flows: new user -> step 1 -> Gender Female -> Birth year 1998 -> Country search "ind" -> India -> Continue -> step 2 -> Done -> Home cards show badges -> Me shows "♀ 28" and the flag. Settings -> Basic information -> change birth year to 1997 -> Save -> Me shows the new age -> Basic information -> birth year now read-only "Already changed". Display name can still change.
    Depends: 37, 48

41. [done] Chats list: unread badge, flags, read on open (app)
    Done when: Chats rows show avatar, name with flag, last message, time and a black unread badge from unreadCount; opening a chat calls POST /api/conversations/{id}/read and the badge clears on return; the Chats tab icon shows a dot when any unread exists.
    Flows: as Maria send Karthick a message -> as Karthick Chats shows badge 1 on Maria and a dot on the tab -> open Maria -> back -> badge gone.
    Depends: 37, 39

42. [done] Chat polish: date lines, new messages arrive, reactions (app + small backend)
    Done when: messages are grouped under "Today", "Yesterday" or a date line; an open chat fetches new messages every 3 s (GET messages?after=<lastId>, backend adds the after param) and scrolls to them, so two people chatting see each other without reloading; long-press a message opens a reaction bar (heart, laugh, wow, sad, thumbs up), one reaction per person per message, shown as a small pill under the bubble (backend: PUT/DELETE /api/messages/{id}/reaction, reactions included in GET messages).
    Flows: two browser tabs, Karthick and Maria -> Maria sends "hola" -> appears in Karthick's chat within 3 s under "Today" -> Karthick long-presses it -> heart -> Maria sees the heart.
    Depends: 41

43. [done] Settings: Account, Languages, Notifications, Feedback (app)
    Done when: Account shows email and sign-in method, then "Hibernate account" (explains: profile hidden, nobody can find or message you, sign in to wake it; confirm, calls POST /api/users/me/hibernate, signs out) and "Delete account" (explains: hidden now, gone for good after 30 days, sign in within 30 days to cancel; confirm with typing DELETE, calls DELETE /api/users/me, signs out); signing in to a hibernated or pending-delete account shows a sheet "Welcome back, your account is active again" (or "Deletion cancelled"). Languages screen: App language (English, Tamil, Hindi, Spanish shown; only English strings exist for now, choice saved), I speak and I'm learning (edit chips, PUT /api/users/me), Translate messages into (defaults to my native language), Auto-translate switch; chat uses these two. Notifications: switches for new messages and new followers saved on the device. Feedback: text to POST /api/feedback, shows "Thanks".
    Flows: Settings -> Languages -> add French to learning -> back -> Me shows French. Languages -> Translate into English -> open chat with Maria -> translation lines say [en]. Auto-translate off -> chat shows no translation lines. Settings -> Account -> Hibernate -> confirm -> sign-in screen -> sign in -> "Welcome back" -> Home. As Maria search "kar" while Karthick is hibernated -> no result. Account -> Delete -> Cancel -> still signed in. Feedback -> "Love it" -> Send -> "Thanks".
    Depends: 40, 48

44. [done] Translate button on About (app)
    Done when: Translate under an About box calls POST /api/translate with my native language and shows the result under the original with a globe icon and "Show original"; DAILY_LIMIT shows "Daily translation limit reached"; Me -> Settings -> Languages shows "Translated today: N of 10000".
    Flows: Maria profile -> Translate -> translation line appears -> Show original -> hidden.
    Depends: 38, 43

## Likes, visitors and review control (Karthick, 2026-12-03)

46. [done] Likes, visitors, hide review (backend)
    Done when: ProfileLike (liker, liked, createdAt; one per pair): PUT /api/users/{id}/like and DELETE /api/users/{id}/like (idempotent, 400 for myself, 403 BLOCKED either way); GET /api/users/{id} adds likesCount and isLikedByMe; GET /api/users/me adds likesCount; GET /api/users/me/likes lists who liked me, newest first, paged (only the owner can see who liked them). ProfileVisit (visitor, visited, visitedAt): opening GET /api/users/{id} of someone else records a visit, at most one row per pair per UTC day (later opens that day only bump visitedAt), never for myself or between blocked users; GET /api/users/me/visitors lists who visited me and GET /api/users/me/visited lists whom I visited, newest first, paged, each row with user summary and visitedAt; GET /api/users/me adds visitorsCount (distinct visitors in the last 30 days). Review hide: PUT and DELETE /api/users/me/reviews/{reviewId}/hidden let the reviewed person hide or unhide a review about them (404 if the review is not about me); hidden reviews are left out of GET /api/users/{id}/reviews and reviewCount for everyone except the reviewed person, who sees them with hidden=true; the reviewer still sees their own review (hidden flag not shown to them) and can DELETE /api/users/{id}/review as today. All behind the JWT filter (integration tests). Branch from main; task-45 (text-only reviews) may merge first, so merge main again before finishing.

47. [done] Likes, visitors and review control (app)
    Done when: other profile shows a heart Like button (filled when liked) beside Say Hi and Follow, and a Likes count next to Following and Followers; my Me screen shows Likes and Visitors counts; tapping Likes on Me opens "People who liked you"; tapping Visitors on Me opens a sheet with tabs "Visitors" (who viewed me, with time like "2h ago") and "Visited" (whom I viewed); every row opens that profile; Likes on someone else's profile shows the count only. On my Me screen each review has a menu with Hide / Unhide (hidden ones show a "Hidden" tag and are greyed); on a profile I reviewed, my review row has a menu with Edit and Delete (Delete asks to confirm). Counts update at once after each action.
    Flows: Luna profile -> heart -> Likes 1 -> as Luna, Me -> Likes 1 -> list shows Karthick -> tap -> Karthick profile. As Karthick open Maria profile -> as Maria, Me -> Visitors -> Visitors tab shows Karthick "just now"; as Karthick, Me -> Visitors -> Visited tab shows Maria. As Karthick, Me -> review from Kenji -> menu -> Hide -> shows Hidden -> as Maria open Karthick profile -> Kenji's review not shown, count drops. As Karthick on Maria profile -> my review menu -> Delete -> confirm -> review gone, Write a review shows again.
    Depends: 46

48. [done] Edit-once fields, hibernate, delete, language settings (backend)
    Done when: User gets genderChangedAt, birthYearChangedAt, countryChangedAt: setup (first time the field goes from null to a value) is free; after that PUT /api/users/me may change each of gender, birthYear, country once, a second change returns 409 FIELD_LOCKED with the field name; GET /api/users/me returns canChangeGender, canChangeBirthYear, canChangeCountry; displayName stays free. POST /api/users/me/hibernate sets hibernatedAt; DELETE /api/users/me sets deleteRequestedAt; a hibernated or pending-delete user is left out of search, discover, stories, follower, like and visitor lists, their profile returns 404 to others, and new messages to them return 404; login clears hibernatedAt and deleteRequestedAt and returns reactivated: "hibernate" or "delete" once; a daily job deletes users whose deleteRequestedAt is older than 30 days (user, auth rows, refresh tokens, follows, likes, visits, reviews written; their messages stay with sender shown as "Deleted user"). Settings: appLanguage, translateTo (defaults to nativeLang), autoTranslate (default true) saved on PUT /api/users/me and returned on GET; GET /api/messages/{id}/translation with no lang uses translateTo. POST /api/feedback {text max 1000} stores user id, text, time. All behind the JWT filter (integration tests, including the 30-day job with a fixed clock).

## Chat v2 (design: agents/chat-design.md, approved 2026-12-03)

49. [done] Chat v2 backend: reply, edit, delete, ticks, typing, presence (REST and rules)
    Done when: everything in chat-design.md 4a, 4b and 4c is built: Message gets reply_to_id, edited_at, deleted_at, client_id; MessageHidden table; ConversationParticipant gets delivered_up_to and read_up_to (read call now takes {upToId}; keep lastReadAt in step so the unread badge still works); User gets last_seen_at, show_read_receipts (default true) and last_seen_visibility (everyone, following, nobody; default everyone), editable via PUT /api/users/me. Endpoints: POST messages with {body, replyToId?, clientId} (same clientId returns the first message); GET messages with ?after, ?before and ?limit (default 30, max 100), hidden-for-me left out; PATCH /api/messages/{id} (sender, text, within 3 min of sentAt by server clock, else 403 EDIT_WINDOW_CLOSED; clears cached translations); DELETE /api/messages/{id}?for=everyone (sender, within 3 min, else 403 DELETE_WINDOW_CLOSED; body cleared, deleted=true) and ?for=me (any participant, any time); POST /delivered and /read with {upToId}; POST /typing {typing}; GET /api/users/{id}/presence {online, lastSeenAt} honouring last_seen_visibility. Message JSON adds replyTo summary (or deleted), editedAt, deleted, status (sent, delivered, read; only on my messages; read only when both sides have read receipts on), canEdit, canDelete. A `ChatEvents` publisher interface with an in-process implementation emits message.new, message.edited, message.deleted, reaction.changed, receipt.delivered, receipt.read, typing, presence (task 50 sends them over the socket). Blocked users cannot send, edit, react or type. Integration tests for every rule, the 3-minute window with a fixed Clock, paging, duplicate clientId, read-receipt privacy and last-seen visibility.

50. [done] Chat v2 backend: WebSocket (STOMP) push
    Done when: /ws STOMP endpoint with the same JWT in the CONNECT header (bad token closes the socket); each user gets ChatEvents for their own chats on /user/queue/events as {type, conversationId, payload}; presence: online while at least one socket is open, last_seen_at written when the last one closes, presence events honour last_seen_visibility; typing events expire after 5 s without an update; heartbeat 20 s; works with the existing JWT filter and does not open other routes; Spring integration tests with a STOMP test client: two users, a message from A reaches B's socket, an edit and a delete reach B, a typing event reaches B and stops after 5 s, a stranger receives nothing, bad token is refused.
    Depends: 49

51. [done] Chat v2 app: reply, edit, delete, ticks, typing, presence
    Done when: everything in chat-design.md 4e: chatStore per open chat (pending send with clientId, failed with tap to retry, events applied in order, older pages on scroll up, 30 at a time); realtime plug `realtime/socket.ts` (STOMP over WebSocket with reconnect back-off 1-30 s and catch-up with ?after) and a polling plug used when the socket is down; long-press menu with reactions row on top, then Reply, Copy, Edit (only when canEdit), Delete; DeleteSheet with "Delete for everyone" (only when canDelete) and "Delete for me"; reply bar above the composer, quote block in bubbles, tap the quote to scroll to the message (or "Message not loaded" if older than loaded pages); swipe right to reply on phones; edit mode in the composer with "Editing" and cancel; "edited" label; "This message was deleted" bubble; ticks on my messages (clock while sending, one grey, two grey, two blue, red failed); "Maria is typing…" in the header; header shows online or "last seen 5m ago"; app calls delivered when messages arrive and read when they are on screen; Settings -> Privacy with Read receipts switch and Last seen choice (Everyone, People I follow, Nobody). Icons only, matches design/apple.html chat screen, light and dark.
    Flows: two tabs (Karthick, Maria). Maria sends -> Karthick sees it at once, Maria sees two grey ticks, Karthick opens the chat -> Maria sees blue ticks. Karthick long-presses -> Reply -> sends -> Maria sees the quote, taps it -> scrolls to the original. Karthick edits within 3 min -> Maria sees the new text and "edited". After 3 min the menu has no Edit and the sheet has no Delete for everyone. Karthick deletes for everyone -> both see "This message was deleted". Maria deletes for me -> gone only for her. Karthick types -> Maria sees "Karthick is typing…". Karthick closes the tab -> Maria sees "last seen just now". Turn off read receipts -> no blue ticks either way. Stop the backend, send -> red failed, start it, tap -> sent.
    Depends: 49

## Chat list and presence polish (Karthick, 2026-12-03)

53. [done] Backend: bulk presence, hide chats, paged chat list
    Done when: GET /api/users/presence?ids=1,2,3 (max 100 ids) returns {"1": true, "2": false, ...} using the same visibility rules as /api/users/{id}/presence (hidden or blocked users read false); ConversationParticipant gets hidden_at: POST /api/conversations/{id}/hide and /unhide (participant only, else 403); GET /api/conversations leaves out hidden chats unless ?hidden=true (then only hidden ones) and supports ?limit (default 20, max 50) and ?before=<updatedAt ISO>&beforeId=<id> for the next page, newest first, with a nextCursor field in a {items, nextCursor} response only when ?paged=true (old callers still get a plain list); a new message from the other person clears hidden_at so the chat comes back; unreadCount and the Chats tab dot ignore hidden chats; each conversation's otherUser gains `online` (same rules). Integration tests for each rule.

54. [done] App: online dot everywhere, flag on avatar, hide chats, paged Chats list
    Done when: every avatar of another person shows the green online dot while they are online: Home people cards and stories row, Chats rows, Search rows, follower/following/likes/visitors lists, review rows (one bulk GET /api/users/presence?ids= per screen, refreshed every 30 s, and live presence events while the app socket is open); Avatar gets a `flag` prop that shows the country flag as a small round badge at the bottom-left of the picture (online dot stays bottom-right), used in Chats rows instead of the flag after the name, and on Home cards; Chats list loads 20 at a time with ?paged=true and loads more on scroll; long-press (or swipe left on phones) a chat row offers Hide chat; a "Hidden chats (N)" row at the top of Chats opens the hidden list where each row can be unhidden; unread badge shows at most "99+". Matches design/apple.html, light and dark, no console errors.
    Flows: Maria online -> Karthick's Home card, story and Chats row for Maria all show the green dot; Maria closes the app -> dots go away within 30 s. Chats rows show the flag badge on the picture's left. Long-press Kenji -> Hide chat -> Kenji gone, "Hidden chats (1)" appears -> open it -> Unhide -> Kenji back. Hide Kenji, then Kenji sends a message -> Kenji's chat is back in the list. With 25 chats, the list shows 20 and loads the rest on scroll.
    Depends: 53

## Stranger message limit (Karthick, 2026-12-03: "if both users don't know each other we can restrict up to 5 messages only, if both started conversation we should not restrict, to avoid spam")

55. [done] Backend: 5-message limit until the other person replies
    Done when: in a chat, a sender may send at most 5 messages while the other person has never sent a message in that chat; the 6th POST /api/conversations/{id}/messages returns 403 {code: "WAITING_FOR_REPLY", limit: 5}. The limit is gone for both people, for good, once the other person sends any message in the chat, or if the other person follows the sender (they chose to know them). Deleted-for-everyone messages still count. Duplicate clientId retries do not count twice. Conversation JSON (list and single) gains `sendLimit`: {remaining: 0-5} for me when I am limited, else null. The limit number is one config value (talkin.chat.stranger-limit, default 5). Integration tests: 5 pass and the 6th fails; a reply from B lifts it for A and B; B following A lifts it; A following B does not; retry with the same clientId does not use a slot; B is never limited when A started the chat (B's first message is a reply).

56. [done] App: show the stranger limit in the chat
    Done when: when sendLimit is set, a small note above the composer says "You can send 3 more messages until Maria replies" (count from remaining, updated after each send); at 0 the composer is replaced by a grey note "Wait for Maria to reply" and the send button is off; a WAITING_FOR_REPLY error from the server shows the same state (no red failed bubble); when Maria replies (socket message.new) or follows back, the note goes away at once. Matches design/apple.html, light and dark, no console errors.
    Flows: two tabs, Karthick and a new user who do not follow each other. Karthick sends 5 messages -> the note counts down 4, 3, 2, 1, then "Wait for … to reply" and send is off. The other user replies -> Karthick's note is gone and he can send again. Second pair: B follows A, A sends 6 messages with no limit.
    Depends: 55

## Pin people in Chats (Karthick, 2026-12-03: "pin chats upto 10", then "pin chat users not chat")

57. [done] Backend: pin up to 10 people
    Done when: new PinnedUser table (owner_id, user_id, pinned_at, position); GET /api/users/me/pins returns my pinned people in order, each {id, displayName, avatar, country, online, conversationId or null, unreadCount}; POST /api/users/me/pins {userId} and DELETE /api/users/me/pins/{userId}; an 11th pin returns 409 {code: "PIN_LIMIT", limit: 10} (config talkin.chat.pin-limit, default 10); pinning twice is a no-op; cannot pin myself or a blocked user (400); blocking someone removes the pin; the pin stays when the chat is hidden or has no messages yet. Integration tests for each rule.
    Depends: 53

58. [done] App: pinned people row on top of Chats
    Done when: a row of up to 10 round avatars sits under the Chats search bar (name below, online dot, unread dot); tap opens the chat with that person (or starts one); long-press a Chats row or tap the pin icon on a profile -> Pin / Unpin; the 11th pin shows a short note "You can pin up to 10 people"; the row hides when nobody is pinned. Icons only, matches design/apple.html, light and dark, no console errors.
    Flows: long-press Maria -> Pin -> Maria in the top row; open Kenji's profile -> pin -> Kenji in the row; pin up to 10, try an 11th -> note; Maria sends a message -> unread dot on her pinned avatar; unpin Maria -> gone from the row; hide Kenji's chat -> Kenji stays pinned.
    Depends: 57, 54

## Chats header icons (Karthick, 2026-12-03: "in chats sections remove the search bar instead we should do two things, search icon and add user icon. search will be search in the chats users, add user will search the user based on the username")

59. [done] App: Chats header with search and add-user icons
    Done when: the always-visible search bar on Chats is removed; the Chats title row gets two round icon buttons on the right, like the bell on Home: a search icon and an add-person icon. Search icon -> a search field slides in under the title with Cancel; typing filters my chats by the other person's name or username (all loaded pages, plus a server call if the list is not fully loaded), the pinned row hides while searching, empty result says "No chats found". Add-person icon -> opens a "New chat" sheet with a username field that calls the existing GET /api/users/search?q=; each result row shows avatar, online dot, flag, name and @username; tap a row -> opens the chat with that person (POST /api/conversations, the same as Say Hi), so the 5-message limit note shows for strangers; "No one found" when empty. Icons only, matches design/apple.html, light and dark, no console errors.
    Flows: Chats shows no search bar, two icons top right. Tap search -> type "fri 1" -> only Friend 1x rows -> Cancel -> full list and pinned row back. Tap add-person -> type "zara" -> Zara Ali row -> tap -> chat opens with "You can send 5 more messages until Zara replies". Type "nobody123" -> "No one found".
    Depends: 58

## Home redesign (Karthick, 2026-12-03; design: design/home-cards-d.html, approved with the "Hi" text button)

60. [done] Backend: discover filters and recent active (built by Kiro directly)
    Done when: GET /api/users/discover takes optional gender (female, male, other), lang (ISO code), country (ISO code), recentActive (true/false), page (0-based) and limit (default 20, max 50); each filter is single-value; lang matches the person's nativeLang or any learningLang; with no lang filter everyone is shown (not only speakers of my learning languages); same exclusions as today (me, blocked either way, hibernated, delete-requested); order: online now first, then lastSeenAt newest, then newest account. Each item adds `online` and `recentActive` (online now, or lastSeenAt within 24 h), both false when the person hides last seen from me (same rules as presence). Old fields stay. Integration tests for each filter, the 24 h rule, hidden last seen, blocked and paging.

61. [done] App: Home redesign (cover cards, filter page, language and country pickers)
    Done when: Home has no stories row and no Language swap / Interests / Random tabs. Title row: "Home" then, on the right, a filter icon (Ionicons filter-outline, round like the bell) and the bell. Under the title, the active filters show as small chips with an x to remove each one (hidden when no filter is set). Feed of cards as in /local/home/bkarpand/talkin-app/design/home-cards-d.html (design/ is gitignored, read it from that path): colour cover (avatar colour gradient with big initials; post photos come later), round avatar overlapping the cover's bottom-left with the flag badge bottom-left and green online dot bottom-right, name + gender/age badge, full country name in English (from a static list, e.g. MX -> Mexico), ONE language tag with all the person's languages as capital codes (native first in green, then learning, e.g. "ES EN TA"), a green "Recent active" tag when recentActive is true, and a black pill "Hi" button on the right (same action as today's Say Hi). No Follow button. Tap the card -> profile (visits still count). Load 20 at a time from GET /api/users/discover with the filters (gender, lang, country, recentActive, page) and load more on scroll. Filter page (opens from the filter icon, full screen, back arrow): Gender segmented control (All, Female, Male, Other); Language row showing the pick or "Any" -> opens the Language page; Country row -> opens the Country page; "Recent active only" switch (online now or seen in the last 24 h); "Show people" button applies; "Reset" clears. Language page: search field and a list; each row shows the language in its own language and in English, e.g. "Español" with "Spanish" under it, plus the code; "Any language" at the top; one pick with a check mark; tap picks and goes back. Country page: same, each row flag + English name (+ native name when different, e.g. "Deutschland"), "Any country" on top. Static lists in app/src/data/languages.ts and countries.ts (at least 60 languages, all ISO countries). Matches design/home-cards-d.html and apple.html, icons only, light and dark, no console errors.
    Flows: Home shows cover cards with "Hi", no Follow, no top faces row. Tap filter icon -> Filter page -> Female -> Language -> search "esp" -> Español / Spanish -> back -> Country -> Spain -> Recent active on -> Show people -> only matching people, chips "Female", "ES", "Spain", "Recent active" under the title; tap x on "Spain" -> list refreshes. Tap a card -> profile. Tap Hi -> chat opens.
    API contract (task 60, built at the same time): GET /api/users/discover?gender=&lang=&country=&recentActive=&page=&limit= returns a list of {id, displayName, username, avatar{initials,color}, country, nativeLang, learningLangs[], intro, age, gender, online, recentActive}.

## Discover ranking (Karthick, 2026-12-03: "the result should be randomized and based on our interest also")

62. [done] Backend: score and shuffle Discover (built by Kiro on top of task 60)
    Done when: GET /api/users/discover takes optional `seed` (long). Each candidate that passes the filters gets a score: +3 per shared interest (case-insensitive, from the comma list), +4 if their native language is one I learn, +2 if they learn my native language, +3 online now, +1 recent active (seen in 24 h, not online), plus a random part 0..4 from a hash of (seed, my id, their id) so the same seed gives the same order. Order: score high to low, then id. No seed -> a seed from my id and today's UTC date, so the order is steady within a day. Same seed across pages -> no repeats, no gaps. Each item adds `sharedInterests` (list). Integration tests: shared interests rank higher, language match ranks higher, same seed = same order across two calls and pages, different seed can change order, filters still apply.
    Depends: 60

63. [done] App: Discover seed and pull to refresh (built by Kiro on top of task 61)
    Done when: Home makes a random seed when it opens and sends it with every page (`&seed=`); changing a filter keeps the seed; pull down on the list makes a new seed and reloads page 0 (RefreshControl, spinner in theme colour); no repeats while scrolling. Tests for seed on every page and new seed on refresh. Light and dark, no console errors.
    Depends: 62, 61

## Moments (Karthick, 2026-12-03: posts anyone can see and comment on; every comment can be liked, reported, author blocked; with photos now. Design: /local/home/bkarpand/talkin-app/design/moments.html, design/ is gitignored, read it from that path)

64. [done] Backend: photo upload and storage
    Done when: POST /api/media (multipart field `file`, auth) accepts JPEG, PNG, WebP or HEIC up to 8 MB, checked by magic bytes not by the file name or Content-Type (else 400 UNSUPPORTED_IMAGE / 413 TOO_LARGE); the image is decoded and re-encoded as JPEG (quality 0.85, longest side at most 2048 px) so all EXIF data, including GPS location, is removed; if the image cannot be decoded -> 400. Returns {id, url, width, height}. Storage is behind a `MediaStore` interface with `LocalDiskMediaStore` (folder from config talkin.media.dir, default ./data/media) used now; leave a clearly named `S3MediaStore` TODO note in the interface javadoc but do not add the AWS SDK. Files are named by a random 128-bit id (no user id or original name in the path). GET /api/media/{id} serves the file with Content-Type image/jpeg, Cache-Control public max-age 1 year, no auth needed (ids are unguessable), 404 for unknown or malformed ids (only [a-f0-9]{32} allowed, no path traversal). Each Media row stores ownerId, createdAt, width, height, and `attachedTo` (null until used by a moment). Rate limit: at most 30 uploads per user per hour (429). Multipart max size set in application.properties. Integration tests: JPEG ok and GPS EXIF gone after upload, PNG ok, text file renamed .jpg -> 400, too big -> 413, traversal id -> 404, serve works without a token, rate limit.

65. [done] Backend: moments, comments, likes, reports
    Done when: Moment {id, authorId, text (1..500 chars after trim, or empty if it has photos), mediaIds (0..4, each must be the caller's own unattached upload, then attached), lang (author's native language), commentsOff, createdAt, deletedAt}. Endpoints: POST /api/moments {text, mediaIds}; DELETE /api/moments/{id} (author only, soft delete); PATCH /api/moments/{id} {commentsOff} (author only); GET /api/moments?tab=for_you|following|lang&cursor= (20 per page, newest first for following and lang, for_you = newest first boosted by shared interests and language match like Discover, steady order with a seed param); GET /api/moments/{id}; GET /api/users/{id}/moments. Moment JSON: id, author {id, displayName, username, avatar, country, gender, age, online}, text, photos [{id,url,width,height}], lang, likeCount, likedByMe, commentCount, commentsOff, mine, createdAt. POST/DELETE /api/moments/{id}/like. Comments: POST /api/moments/{id}/comments {text 1..300, replyToId?} (403 COMMENTS_OFF when off); GET /api/moments/{id}/comments?cursor= (oldest first, 30 per page); DELETE /api/comments/{id} (comment author, or the moment's author); POST/DELETE /api/comments/{id}/like. Comment JSON: id, author summary, text, replyTo {id, authorName} or null, likeCount, likedByMe, mine, canDelete, createdAt. Reports: POST /api/moments/{id}/report and /api/comments/{id}/report {reason: spam|rude|sexual|hate|other}; one report per user per item; a reported item is hidden from the reporter at once. Blocks (existing Block table, both ways): blocked people never see each other's moments or comments, cannot comment or like (403). Hibernated or delete-requested authors are hidden. New events on the chat socket are not needed. Integration tests for every rule above, including photo attach rules, block both ways, report hides for reporter only, owner deletes another person's comment, comments off, paging.
    Depends: 64

66. [done] App: Moments tab, feed and new moment
    Done when: a fifth tab "Moments" sits between Home and Search (icon: Ionicons images-outline / images when active). Feed screen as screen 1 of the design: title "Moments", bell, segmented For you / Following / My languages, cards with avatar (online dot, flag), name, gender/age badge, country, time ago, text (up to 6 lines, tap "more"), photo grid (1 = full width, 2 = side by side, 3 = 1 big + 2 small, 4 = 2x2; tap opens a full-screen viewer with swipe), like heart with count (optimistic), comment count, Translate (existing translate API), "..." menu with Report (others) or Delete and Turn off comments (mine). Infinite scroll and pull to refresh. Round + button bottom-right opens New moment (screen 2): text field with 500 counter, add photos with expo-image-picker (add the package with `npx expo install expo-image-picker`, ask for photo permission with a clear reason, up to 4, remove with x), each photo is converted to JPEG on the phone before upload (the server cannot read HEIC or WebP: use expo-image-manipulator or the picker quality option so iPhone HEIC becomes JPEG) and uploads to POST /api/media with a progress state; Post is on when there is text or a photo and all uploads are done; failed upload shows retry. Empty feed: "No moments yet. Share the first one." Icons only, matches design/moments.html and apple.html, light and dark, no console errors.
    Flows: Karthick taps + -> writes text -> adds 2 photos -> Post -> his moment is at the top of Following and For you; Maria's tab shows it in For you; Maria likes it -> count 1, red heart; Karthick deletes it -> gone for both.
    Depends: 65

67. [done] App: Moment comments, comment menu, report and block
    Done when: tapping a moment (or its comment count) opens the Moment screen (screen 3): the moment on top, comments below oldest first with load more, heart + count on each comment (tap to like, optimistic), Reply sets "Replying to Kenji" above the input, the input at the bottom with send. Long-press a comment opens the menu (screen 4): Like/Unlike, Reply, Copy, Translate, and Report comment + Block <name> for others, Delete for my comments and for any comment on my moment. Report opens the sheet (screen 5) with Spam or scam, Rude or bullying, Sexual content, Hate speech, Something else; after Report the comment disappears for me and a toast says "Thanks, we'll look at it". Block opens the confirm sheet (screen 6); after Block every moment and comment of that person disappears and the existing blocked list in Settings shows them. Comments off shows "Comments are turned off" instead of the input. Delete asks first, for both moments and comments (Karthick, 2026-12-03): Delete in the moment "..." menu and in the comment menu opens a small confirm sheet "Delete this moment?" / "Delete this comment?" with "You can't undo this." and a red Delete button plus Cancel; nothing is deleted until Delete is tapped; Cancel closes the sheet and keeps it. Matches design/moments.html, light and dark, no console errors.
    Flows: Maria comments on Karthick's moment -> Karthick sees it, likes it -> heart red 1; Karthick replies -> "Replying to Maria"; Alex comments spam -> Maria long-presses -> Report -> Spam -> gone for Maria only; Maria blocks Alex -> Alex's comments and moments gone for Maria; Karthick deletes Alex's comment on his own moment -> confirm sheet -> Cancel keeps it -> Delete removes it; Karthick taps Delete on his moment -> confirm sheet -> Delete -> gone for both; Karthick turns comments off -> input replaced by the note.
    Depends: 66

68. [done] Home cards show moment photos
    Done when: GET /api/users/discover items gain `coverPhotos` (up to 3 urls from the person's newest moments with photos, hidden when blocked). The Home card cover uses them as in design/home-cards-d.html (1 big + 2 small, "+N" when more), falling back to the colour cover with initials. Tests on both sides; light and dark.
    Depends: 65, 66

69. [review] Backend: store photos in Cloudflare R2 (Karthick chose R2, 2026-12-03; started 2026-12-04)
    Done when: `R2MediaStore` implements `MediaStore` using the AWS SDK v2 S3 client pointed at the R2 endpoint https://<account-id>.r2.cloudflarestorage.com, region "auto", path-style off; config from env only: TALKIN_R2_ACCOUNT_ID, TALKIN_R2_ACCESS_KEY_ID, TALKIN_R2_SECRET_ACCESS_KEY, TALKIN_R2_BUCKET, optional TALKIN_R2_PUBLIC_BASE_URL (custom domain or r2.dev URL). talkin.media.store=local|r2 picks the store (default local, tests stay local). Objects saved as <id>.jpg with Content-Type image/jpeg and Cache-Control public, max-age=31536000, immutable. When a public base URL is set, upload responses return url = <base>/<id>.jpg and GET /api/media/{id} answers 302 to it; without it the backend streams the object from R2. Keys never logged. Startup fails fast with a clear message when store=r2 and a variable is missing. Tests with a fake S3 server (no real Cloudflare calls in CI). A short runbook in agents/r2-setup.md: make the bucket, make an API token limited to that one bucket with Object Read & Write, put the 4 values in ~/.kiro/crew/.env, optional public domain.
    Note: build and test now with the fake S3 server only; do not call real Cloudflare. The default store stays `local`, so nothing changes until Karthick adds his R2 keys to ~/.kiro/crew/.env and sets talkin.media.store=r2.
    Depends: 64

## Voice notes (Karthick, 2026-12-04: build screens 1-4 and 6 of /local/home/bkarpand/talkin-app/design/voice-notes.html; design/ is gitignored, read it from that path. Screen 5, show text + translate, is later and needs an Azure speech key)

70. [in-progress] Backend: voice note upload and voice messages
    Done when: POST /api/media/audio (multipart field `file`, auth) accepts AAC in MP4/M4A (ftyp box with brand M4A, mp42, isom or 3gp), WebM/Opus (EBML header 1A 45 DF A3) or Ogg/Opus ("OggS"), checked by magic bytes, not by name or Content-Type (else 400 UNSUPPORTED_AUDIO); at most 3 MB (413 TOO_LARGE); the client sends `durationMs` as a form field, accepted only from 1000 to 120000 ms (else 400 BAD_DURATION); the file is stored as-is through the existing MediaStore under a new random 128-bit id with a kind of AUDIO and the matching content type saved on the Media row (add `kind` IMAGE|AUDIO, default IMAGE, and `contentType`); GET /api/media/{id} serves audio with its saved content type, Accept-Ranges bytes and HTTP Range support (206 for partial requests; needed for seeking on iOS and the web), same no-auth unguessable-id rule as photos. The same 30-uploads-per-hour limit is shared with photos. Messages: POST /api/conversations/{id}/messages accepts {voiceId, clientId, replyToId?} instead of body; the voiceId must be the caller's own unattached AUDIO upload, then attached; a message has either text or a voice note, never both. Message JSON gains `voice` {url, durationMs} or null; the chat list preview shows "Voice message (0:12)" for voice messages; the stranger 5-message limit, blocks, delete for me / for everyone (3 minutes) and read ticks work the same as text; editing a voice message is 403. Deleting a voice message for everyone, or purging an account, removes the audio file. Integration tests: m4a ok, webm ok, text file renamed .m4a -> 400, too big -> 413, duration 500 ms and 200000 ms -> 400, Range request returns 206 with the right bytes, voice message with someone else's upload -> 403, text and voice together -> 400, stranger limit counts voice messages, delete for everyone removes the file, edit -> 403.
    Note: if task 69 (R2) is merged first, keep R2MediaStore working for audio too (save the content type on the object).

71. [todo] App: voice notes in chat
    Done when: screens 1-4 and 6 of design/voice-notes.html. Add `expo-audio` with `npx expo install expo-audio`; record AAC (.m4a) mono 44.1 kHz 64 kbps on iOS and Android, and WebM/Opus on the web. Composer: when the text box is empty the send button becomes a mic button (screen 1); typing turns it back into send. Hold the mic to record (screen 2): red pulsing dot, a running timer, "slide to cancel" (drag left past 80 px cancels with no upload), and a lock above (drag up past 60 px locks); let go to send at once. Stop at 2:00 with a short haptic and send. Shorter than 1 second shows a tiny "Hold to record" hint and sends nothing. Locked (screen 3): trash, a preview player with play/pause, waveform and duration, and a send arrow. Sending shows a pending voice bubble with the clock tick, uploads to POST /api/media/audio with durationMs, then posts the message with voiceId and clientId; a failed upload shows the red failed state with tap to retry, like text. Voice bubble (screen 4): play/pause, a waveform made of about 30 bars (from recorded metering levels for my own notes, or from a stable hash of the media id for others), the played part darker, drag on the wave to seek, duration that counts down while playing, and a speed chip 1x -> 1.5x -> 2x; only one voice note plays at a time; playback continues when the screen locks is not needed. First time (screen 6): ask for microphone permission with the reason "So you can send voice notes and practise how words sound."; if refused, tapping the mic shows "Turn on the microphone for Talkin in Settings" with an Open Settings button. Add NSMicrophoneUsageDescription and the Android RECORD_AUDIO permission in app.json. Long-press menu on a voice bubble shows Reply, Delete (no Copy, no Edit). The chat list shows "Voice message (0:12)". Matches design/voice-notes.html and apple.html, icons only, light and dark, no console errors.
    Flows: two tabs, Karthick and Maria. Karthick holds the mic for 3 s and lets go -> the voice bubble shows 0:03 and Maria sees it at once; Maria plays it, the wave fills, she taps 1.5x; Karthick slides left while recording -> nothing is sent; Karthick slides up to lock, records, plays the preview, taps trash -> nothing is sent; he records again, locks, taps send -> sent; a 0.5 s tap sends nothing; Karthick deletes a voice note for everyone within 3 minutes -> "This message was deleted" for both; Chats row shows "Voice message (0:03)". On the web build, recording uses the browser mic (the walk may use a fake microphone in the test browser).
    Depends: 70
