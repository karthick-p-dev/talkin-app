# Interface language review (first drafts)

Spanish, Hindi and Tamil are first drafts written without a native speaker. Each list names the wording that most needs a check.

Note: the delete-account confirmation word stays DELETE in every language, because AccountScreen compares the typed text to DELETE.

## Spanish (es.json)

- `rooms.*` ("party"): translated as "fiesta" (tabs.rooms "Fiesta", rooms.rules.title "Reglas de la fiesta"). Check it feels like a voice room, not a literal party; alternative "sala".
- `rooms.action.cohost` / `uncohost`: "Hacer coanfitrión" / "Quitar coanfitrión".
- `rooms.hand.raise`: "Levantar la mano" (raise hand for a seat).
- `me.account.hibernate`: "Hibernar cuenta" (hide until next sign-in). Alternative "Desactivar cuenta".
- `me.account.deleteInfoStep`: 30-day deletion text, "se borra para siempre a los 30 días".
- `rooms.rules.r1`..`r5`, `rules.outro`: safety rules, informal "tú" with "esperad vuestro turno" (r5, mixed plural).
- `rooms.new.openNote` and `voiceNote`: network address ("dirección de red") privacy disclosure.
- `rooms.preview.networkNote`: same disclosure, "dirección de red".
- `errors.BLOCKED` / `BLOCKED_PAIR`: "uno de los dos bloqueó al otro".
- `errors.SELF_LIKE`: "No puedes darte me gusta a ti mismo." Check gender-neutral phrasing of "a ti mismo".
- `other.reason.underage`: "Usuario menor de edad".
- `calls.followToCall` / `chat.followToCall`: "Seguíos para poder llamaros" (plural informal, vosotros).
- `chat.lastSeen.*`: shortened to "últ. vez hace N h" for space; check it fits.
- `moments.sheets.blockBody`: long block explanation, check naturalness.
- `_many` plural keys added with the same text as `_other`; `pins.limitNote_many` uses "de personas".

## Hindi (hi.json)

- rooms.* / tabs.rooms: "Party" -> "पार्टी" (feature name, kept as loanword; check it reads as a voice room, not a celebration).
- rooms.rules.r1-r5, rooms.rules.intro/outro: rules text; "No sexual talk" -> "अश्लील बातें नहीं", "bullying" kept as "बुलिंग".
- errors.BLOCKED / BLOCKED_PAIR: "आप में से एक ने दूसरे को ब्लॉक किया है, इसलिए यह नहीं हो सकता।"
- other.reason.underage: "नाबालिग यूज़र" (safety report reason).
- moments.menu.reason.sexual / sheets.reason.sexual: "अश्लील कंटेंट".
- me.account.hibernate*: "हाइबरनेट करें" kept as loanword; may want "अकाउंट अस्थायी रूप से बंद करें".
- me.account.deleteInfoStep: 30-day deletion text, check clarity and tone.
- gender.none: "बताना नहीं चाहता/चाहती" (slash form used to avoid gendered verb; check).
- language.learning / language.speak / profile.iSpeak / profile.iLearn: "मैं सीख रहा/रही हूँ", "बोलता/बोलती हूँ" (gender-neutral slash forms; check fit on buttons).
- moments.* "Moments" -> "मोमेंट्स" (feature name, transliterated; tabs.moments).
- calls.accept / calls.decline: "उठाएँ" / "काटें" (everyday phone wording); calls.minimise "कॉल छोटी करें".
- rooms.hand.raise / lower: "हाथ उठाएँ" / "हाथ नीचे करें" (raise-hand feature).
- me.privacy.readReceipts / readReceiptsInfo: "रीड रिसीट", "ब्लू टिक".
- nav.talking_*: "{{names}} बोल रहे हैं" (same form for one and many; verify agreement with a single name).
- rooms.new.openNote / voiceNote: network-address privacy wording ("नेटवर्क पता").

## Tamil (ta.json)

- `rooms.rules.*` (r1-r5, outro): safety and rules text. Used formal "-வேண்டாம்" imperatives; check the tone and the word for bullying/hate (மிரட்டல், வெறுப்பு).
- `errors.BLOCKED` / `errors.BLOCKED_PAIR`: "தடுத்ததால் இதைச் செய்ய முடியாது" for block. Check "தடு" is the natural word for Block.
- `me.account.deleteInfoStep` / `me.account.hibernateInfo*`: "Hibernate" became "உறக்கத்தில் வை" (put to sleep). Check this is understood as hide-account.
- `me.privacy.readReceiptsInfo` and `me.privacy.readReceipts`: "படித்த அறிகுறி" and "நீல டிக்". Check wording.
- `home.gender.other`: "பைனரி அல்லாதவர்" for Non-binary. Check this term.
- `rooms.action.cohost` / `rooms.action.uncohost`: "cohost" kept as a loanword. Check if a Tamil word is preferred.
- `rooms.hand.raise` / `rooms.hand.lower`: "கையை உயர்த்து / இறக்கு". Check it reads as raise-a-hand to speak.
- `rooms.action.muteLock` and `rooms.action.unlockUnmute`: "ஒலியடக்கி பூட்டு" and "பூட்டை நீக்கி ஒலியிடு". "ஒலியிடு" for unmute may sound odd.
- `rooms.new.openNote` and `rooms.new.voiceNote`: network address (IP) privacy text, "நெட்வொர்க் முகவரி". Check clarity.
- `moments.sheets.blockBody`: long block explanation. Check it reads naturally.
- `moments.ago.*`: abbreviations "நா / ம / நிமி / வா" (day/hour/min/week). Check they are common and short.
- `chat.reaction.thumbs_up`: "சூப்பர்" instead of a literal thumbs up. `chat.lastSeen.*`: "கடைசியாக பார்த்தது".
- `pins.limitNote_one/_other`: "நபர்" / "பேர்" for person/people.
- `nav.talking_one/_other`: "பேசுகிறார் / பேசுகிறார்கள்". Check agreement with {{names}}.
- Kept in English letters on purpose: Talkin, Google, Meta, About, Settings, Home, Chats, Moments, Party, Follow/Following, Followers, Reviews, Privacy, Filters, DELETE, LIVE.
